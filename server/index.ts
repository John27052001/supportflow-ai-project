import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { scrypt as scryptCallback, randomBytes, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import {
  countAgents,
  findAgentByEmail,
  findAgentById,
  getAgents,
  getTickets,
  insertAgent,
  insertTicket,
  updateTicket,
  pool,
} from './db';
import type { Agent, Ticket } from './types';

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const scrypt = promisify(scryptCallback);
const sessions = new Map<string, { agentId: string; expiresAt: number }>();
const memoryAgents = new Map<string, Agent & { passwordHash: string }>();

const SESSION_COOKIE = 'supportflow_session';
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

type AuthRequest = express.Request & { agent?: Agent };

function safeAgent(agent: Agent): Agent {
  return {
    id: agent.id,
    name: agent.name,
    email: agent.email,
    role: agent.role,
    createdAt: agent.createdAt,
  };
}

function cookieValue(req: express.Request, name: string) {
  const pair = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));

  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : '';
}

function setSessionCookie(res: express.Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

function clearSessionCookie(res: express.Response) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

async function currentAgent(req: express.Request) {
  const token = cookieValue(req, SESSION_COOKIE);
  const session = sessions.get(token);

  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }

  return pool
    ? await findAgentById(session.agentId)
    : (memoryAgents.get(session.agentId) ?? null);
}

async function requireAgent(
  req: AuthRequest,
  res: express.Response,
  next: express.NextFunction,
) {
  try {
    const agent = await currentAgent(req);

    if (!agent) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }

    req.agent = safeAgent(agent);
    return next();
  } catch (error) {
    console.error('Authentication lookup failed', error);
    return res
      .status(503)
      .json({ error: 'Authentication storage is unavailable.' });
  }
}

function requireAdmin(
  req: AuthRequest,
  res: express.Response,
  next: express.NextFunction,
) {
  if (req.agent?.role !== 'admin') {
    return res
      .status(403)
      .json({ error: 'Only a workspace admin can add agents.' });
  }

  return next();
}

async function passwordHash(password: string) {
  const salt = randomBytes(16);
  const key = (await scrypt(password, salt, 64)) as Buffer;

  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function passwordMatches(password: string, encoded: string) {
  const [algorithm, saltHex, keyHex] = encoded.split('$');

  if (algorithm !== 'scrypt' || !saltHex || !keyHex) {
    return false;
  }

  const expected = Buffer.from(keyHex, 'hex');
  const actual = (await scrypt(
    password,
    Buffer.from(saltHex, 'hex'),
    expected.length,
  )) as Buffer;

  return (
    expected.length === actual.length &&
    timingSafeEqual(expected, actual)
  );
}

async function createAgent(
  name: string,
  email: string,
  password: string,
  role: Agent['role'],
) {
  const agent: Agent = {
    id: randomUUID(),
    name,
    email: email.toLowerCase(),
    role,
    createdAt: new Date().toISOString(),
  };

  const hashed = await passwordHash(password);

  if (pool) {
    await insertAgent(agent, hashed);
  } else {
    memoryAgents.set(agent.id, { ...agent, passwordHash: hashed });
  }

  return agent;
}

async function setupRequired() {
  if (pool) {
    return (await countAgents()) === 0;
  }

  return memoryAgents.size === 0;
}

async function signIn(res: express.Response, agent: Agent) {
  const token = randomBytes(32).toString('base64url');

  sessions.set(token, {
    agentId: agent.id,
    expiresAt: Date.now() + SESSION_MAX_AGE,
  });

  setSessionCookie(res, token);
  return safeAgent(agent);
}

const accountInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(200),
});

app.get('/api/auth/status', async (req, res) => {
  try {
    const agent = await currentAgent(req);

    res.json({
      setupRequired: await setupRequired(),
      user: agent ? safeAgent(agent) : null,
    });
  } catch (error) {
    console.error('Auth status failed', error);
    res.status(503).json({
      error: 'Could not check workspace accounts. Run database migrations and retry.',
    });
  }
});

app.post('/api/auth/setup', async (req, res) => {
  const parsed = accountInput.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Enter a name, a valid email, and a password with at least 10 characters.',
    });
  }

  try {
    if (!(await setupRequired())) {
      return res.status(409).json({
        error: 'The workspace owner is already set up. Sign in instead.',
      });
    }

    const agent = await createAgent(
      parsed.data.name,
      parsed.data.email,
      parsed.data.password,
      'admin',
    );

    res.status(201).json({ user: await signIn(res, agent) });
  } catch (error) {
    console.error('Workspace setup failed', error);
    res.status(503).json({
      error: 'Could not create the owner account. Check database migrations and whether that email already exists.',
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const parsed = z
    .object({
      email: z.string().trim().email(),
      password: z.string().min(1),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Enter your account email and password.',
    });
  }

  try {
    const agent = pool
      ? await findAgentByEmail(parsed.data.email)
      : [...memoryAgents.values()].find(
          (item) => item.email === parsed.data.email.toLowerCase(),
        ) ?? null;

    if (
      !agent ||
      !(await passwordMatches(parsed.data.password, agent.passwordHash))
    ) {
      return res.status(401).json({
        error: 'Email or password is incorrect.',
      });
    }

    return res.json({ user: await signIn(res, agent) });
  } catch (error) {
    console.error('Sign-in failed', error);
    return res.status(503).json({
      error: 'Could not sign in. Check database availability.',
    });
  }
});

app.post('/api/auth/logout', (req, res) => {
  sessions.delete(cookieValue(req, SESSION_COOKIE));
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/agents', requireAgent, async (_req, res) => {
  try {
    const agents = pool
      ? await getAgents()
      : [...memoryAgents.values()]
          .map(safeAgent)
          .sort((a, b) => a.name.localeCompare(b.name));

    res.json(agents);
  } catch (error) {
    console.error('Agent list failed', error);
    res.status(503).json({
      error: 'Could not load workspace agents.',
    });
  }
});

app.post('/api/agents', requireAgent, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = accountInput.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Enter a name, a valid email, and a password with at least 10 characters.',
    });
  }

  try {
    const emailExists = pool
      ? await findAgentByEmail(parsed.data.email)
      : [...memoryAgents.values()].some(
          (item) => item.email === parsed.data.email.toLowerCase(),
        );

    if (emailExists) {
      return res.status(409).json({
        error: 'An agent with that email already exists.',
      });
    }

    const agent = await createAgent(
      parsed.data.name,
      parsed.data.email,
      parsed.data.password,
      'agent',
    );

    return res.status(201).json(safeAgent(agent));
  } catch (error) {
    console.error('Agent creation failed', error);
    return res.status(503).json({
      error: 'Could not add this agent.',
    });
  }
});

const tickets: Ticket[] = [
  {
    id: 'SUP-1048',
    subject: 'Unable to access my account',
    customer: 'Jordan Lee',
    email: 'jordan.lee@example.com',
    message:
      'I reset my password twice but still cannot sign in. I need access before my team meeting this afternoon.',
    category: 'Account access',
    priority: 'High',
    status: 'Needs review',
    assignedTo: 'Megha John',
    createdAt: '2026-12-26T14:20:00.000Z',
    aiDraft:
      'Hi Jordan, I’m sorry you’re having trouble signing in. I can help check your account access. Could you confirm whether you see an error message after entering your new password? We’ll prioritize this so you can get back in before your meeting.',
  },
  {
    id: 'SUP-1047',
    subject: 'Charged twice for this month',
    customer: 'Avery Patel',
    email: 'avery.patel@example.com',
    message:
      'My card shows two charges for the monthly plan. Can someone check whether one can be refunded?',
    category: 'Billing',
    priority: 'Normal',
    status: 'Open',
    assignedTo: 'Megha John',
    createdAt: '2026-12-26T12:05:00.000Z',
    aiDraft:
      'Hi Avery, thanks for flagging this. I’m sorry for the confusion. We’ll review the two transactions and confirm whether a duplicate charge occurred. If it did, we’ll help arrange the appropriate correction.',
  },
  {
    id: 'SUP-1046',
    subject: 'Where can I update notification settings?',
    customer: 'Morgan Chen',
    email: 'morgan.chen@example.com',
    message:
      'I would like to receive fewer email notifications. Where do I change this?',
    category: 'Product question',
    priority: 'Low',
    status: 'Resolved',
    assignedTo: 'Megha John',
    createdAt: '2026-12-25T18:42:00.000Z',
    aiDraft:
      'Hi Morgan, you can update email notifications in Settings under Notifications. Let us know if you need help finding the controls.',
  },
  {
    id: 'SUP-1045',
    subject: 'Export is failing for large reports',
    customer: 'Sam Rivera',
    email: 'sam.rivera@example.com',
    message:
      'The report export fails every time I try a date range longer than three months. Smaller ranges work.',
    category: 'Technical issue',
    priority: 'High',
    status: 'Needs review',
    assignedTo: 'Megha John',
    createdAt: '2026-12-25T16:10:00.000Z',
    aiDraft:
      'Hi Sam, thanks for sharing the details. I’m sorry the export is failing for larger date ranges. We’ll investigate and follow up. For now, could you share the approximate report size and any error text you see?',
  },
  {
    id: 'SUP-1044',
    subject: 'Request to change account email',
    customer: 'Taylor Brooks',
    email: 'taylor.brooks@example.com',
    message:
      'I changed jobs and need to update the email address on my account.',
    category: 'Account access',
    priority: 'Normal',
    status: 'Open',
    assignedTo: 'Megha John',
    createdAt: '2026-12-25T10:28:00.000Z',
    aiDraft:
      'Hi Taylor, we can help update the email on your account. For security, please use the account settings page or complete the verification steps our support team provides.',
  },
];

const createTicketSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  customer: z.string().trim().min(2).max(100),
  email: z.string().email(),
  message: z.string().trim().min(10).max(4000),
});

function triage(message: string) {
  const m = message.toLowerCase();
  const billing = /bill|charg|payment|refund|invoice/.test(m);
  const access = /login|sign in|password|account|access/.test(m);
  const technical = /error|fail|broken|bug|crash|not work/.test(m);
  const urgent = /urgent|asap|immediately|down|cannot access|can't access/.test(m);

  return {
    category: billing
      ? 'Billing'
      : access
        ? 'Account access'
        : technical
          ? 'Technical issue'
          : 'Product question',
    priority: urgent ? 'Urgent' : technical || access ? 'High' : 'Normal',
    draft:
      'Thanks for contacting us. We’re reviewing your request and will follow up with next steps shortly.',
  };
}

async function triageWithModel(subject: string, message: string) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    return triage(message);
  }

  const response = await fetch(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'SupportFlow AI',
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL ?? 'openrouter/free',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You triage customer support tickets. Return one JSON object with exactly these keys: category, priority, draft. category must be one of Billing, Account access, Technical issue, Product question. priority must be one of Urgent, High, Normal, Low. draft must be a concise, empathetic reply that does not claim an action has already happened and does not invent policy. Require a human agent to review the draft before sending.',
          },
          {
            role: 'user',
            content: JSON.stringify({ subject, message }),
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    throw new Error(`LLM provider returned ${response.status}`);
  }

  const result = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = result.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error('LLM provider returned an empty response');
  }

  return z
    .object({
      category: z.enum([
        'Billing',
        'Account access',
        'Technical issue',
        'Product question',
      ]),
      priority: z.enum(['Urgent', 'High', 'Normal', 'Low']),
      draft: z.string().min(1).max(1500),
    })
    .parse(JSON.parse(content));
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/tickets', requireAgent, async (_req, res) => {
  try {
    res.json(await getTickets(tickets));
  } catch (error) {
    console.error('Ticket query failed', error);
    res.status(503).json({
      error: 'Ticket storage is unavailable. Check the database connection and migration.',
    });
  }
});

app.post('/api/tickets', requireAgent, async (req: AuthRequest, res) => {
  const parsed = createTicketSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Please check the ticket fields and try again.',
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const { subject, customer, email, message } = parsed.data;
  let result: ReturnType<typeof triage>;

  try {
    result = await triageWithModel(subject, message);
  } catch (error) {
    console.error('AI triage failed; using rule-based fallback', error);
    result = triage(message);
  }

  const ticket: Ticket = {
    id: `SUP-${randomUUID().slice(0, 8).toUpperCase()}`,
    subject,
    customer,
    email,
    message,
    category: result.category,
    priority: result.priority as Ticket['priority'],
    status: 'Needs review',
    assignedTo: req.agent?.name ?? null,
    createdAt: new Date().toISOString(),
    aiDraft: result.draft,
  };

  try {
    await insertTicket(ticket);
    tickets.unshift(ticket);
    res.status(201).json(ticket);
  } catch (error) {
    console.error('Ticket insert failed', error);
    res.status(503).json({
      error: 'Could not save ticket. Check the database connection and migration.',
    });
  }
});

app.patch('/api/tickets/:id', requireAgent, async (req, res) => {
  const ticketId = Array.isArray(req.params.id)
    ? req.params.id[0]
    : req.params.id;

  const schema = z.object({
    status: z.enum(['Needs review', 'Open', 'Resolved']).optional(),
    aiDraft: z.string().max(5000).optional(),
    assignedTo: z.string().max(100).nullable().optional(),
  });

  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid update.' });
  }

  if (parsed.data.assignedTo && parsed.data.assignedTo !== 'Unassigned') {
    try {
      const availableAgents = pool
        ? await getAgents()
        : [...memoryAgents.values()];

      if (
        !availableAgents.some(
          (agent) => agent.name === parsed.data.assignedTo,
        )
      ) {
        return res.status(400).json({
          error: 'Choose an agent account in this workspace.',
        });
      }
    } catch (error) {
      console.error('Assignment validation failed', error);
      return res.status(503).json({
        error: 'Could not validate this agent assignment.',
      });
    }
  }

  try {
    if (pool) {
      const dbPatch = {
        ...parsed.data,
        assignedTo:
          parsed.data.assignedTo === 'Unassigned'
            ? null
            : parsed.data.assignedTo,
      };

      const updated = await updateTicket(ticketId, dbPatch);

      if (updated === null) {
        return res.status(503).json({ error: 'Database unavailable.' });
      }

      if (!updated) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }

      const rows = await getTickets([]);
      const ticket = rows.find((item) => item.id === ticketId);

      return res.json(ticket);
    }

    const ticket = tickets.find((item) => item.id === ticketId);

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    Object.assign(ticket, {
      ...parsed.data,
      assignedTo:
        parsed.data.assignedTo === 'Unassigned'
          ? null
          : parsed.data.assignedTo,
    });

    return res.json(ticket);
  } catch (error) {
    console.error('Ticket update failed', error);
    res.status(503).json({ error: 'Could not update ticket.' });
  }
});

const port = Number(process.env.PORT ?? 4000);

if (process.env.NODE_ENV === 'production') {
  const webRoot = resolve(process.cwd(), 'dist');

  app.use(express.static(webRoot));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) {
      return next();
    }

    return res.sendFile(resolve(webRoot, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`SupportFlow listening on port ${port}`);
});