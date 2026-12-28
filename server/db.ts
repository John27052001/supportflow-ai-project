import 'dotenv/config';
import pg from 'pg';
import type { Agent, Ticket } from './types';

const { Pool } = pg;
export const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null;

export async function getTickets(fallback: Ticket[]) {
  if (!pool) return fallback;
  let { rows } = await pool.query<Ticket>('SELECT id, subject, customer, email, message, category, priority, status, assigned_to AS "assignedTo", created_at AS "createdAt", ai_draft AS "aiDraft" FROM tickets ORDER BY created_at DESC');
  if (rows.length === 0 && fallback.length) {
    for (const ticket of fallback) await insertTicket(ticket);
    ({ rows } = await pool.query<Ticket>('SELECT id, subject, customer, email, message, category, priority, status, assigned_to AS "assignedTo", created_at AS "createdAt", ai_draft AS "aiDraft" FROM tickets ORDER BY created_at DESC'));
  }
  return rows;
}

export async function insertTicket(ticket: Ticket) {
  if (!pool) return;
  await pool.query(`INSERT INTO tickets (id, subject, customer, email, message, category, priority, status, assigned_to, created_at, ai_draft)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [ticket.id,ticket.subject,ticket.customer,ticket.email,ticket.message,ticket.category,ticket.priority,ticket.status,ticket.assignedTo,ticket.createdAt,ticket.aiDraft]);
}

export async function updateTicket(id: string, patch: Partial<Pick<Ticket, 'status' | 'aiDraft' | 'assignedTo'>>) {
  if (!pool) return null;
  const fields: string[] = []; const values: unknown[] = [id];
  if (patch.status !== undefined) { values.push(patch.status); fields.push(`status = $${values.length}`); }
  if (patch.aiDraft !== undefined) { values.push(patch.aiDraft); fields.push(`ai_draft = $${values.length}`); }
  if (patch.assignedTo !== undefined) { values.push(patch.assignedTo); fields.push(`assigned_to = $${values.length}`); }
  if (!fields.length) return false;
  const result = await pool.query(`UPDATE tickets SET ${fields.join(', ')} WHERE id = $1`, values);
  return (result.rowCount ?? 0) > 0;
}

export async function countAgents() {
  if (!pool) return null;
  const { rows } = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM agents');
  return Number(rows[0]?.count ?? 0);
}

export async function findAgentByEmail(email: string) {
  if (!pool) return null;
  const { rows } = await pool.query<Agent & { passwordHash: string }>('SELECT id, name, email, role, created_at AS "createdAt", password_hash AS "passwordHash" FROM agents WHERE lower(email) = lower($1)', [email]);
  return rows[0] ?? null;
}

export async function findAgentById(id: string) {
  if (!pool) return null;
  const { rows } = await pool.query<Agent>('SELECT id, name, email, role, created_at AS "createdAt" FROM agents WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function getAgents() {
  if (!pool) return [];
  const { rows } = await pool.query<Agent>('SELECT id, name, email, role, created_at AS "createdAt" FROM agents ORDER BY name');
  return rows;
}

export async function insertAgent(agent: Agent, passwordHash: string) {
  if (!pool) return;
  await pool.query('INSERT INTO agents (id, name, email, role, password_hash, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [agent.id, agent.name, agent.email, agent.role, passwordHash, agent.createdAt]);
}
