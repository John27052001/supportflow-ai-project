# SupportFlow AI

SupportFlow AI is a customer support inbox prototype with ticket management, workspace agents, analytics, and optional AI-assisted ticket triage and reply suggestions.

> **Note:** Marking a ticket resolved updates its status in the app. It does not send an email or message to the customer.

## Features

- Create, search, and filter support tickets
- Review AI-suggested categories, priorities, and replies
- Edit a suggested reply before saving ticket changes
- Assign tickets to workspace agents
- Use All tickets, Needs review, Open, and Resolved views
- Use Priority queue, Billing questions, and Assigned to me views
- View ticket counts and category summaries in Analytics
- View a customer directory based on saved tickets
- Create a workspace admin account and add agent accounts
- Store tickets and agent accounts in PostgreSQL

## Technology

- React, TypeScript, and Vite
- Node.js, Express, and Zod
- PostgreSQL
- OpenRouter for optional AI suggestions

## Requirements

- Node.js and npm
- Docker Desktop for the included local PostgreSQL database

## Run locally

Open Terminal and go to the project folder:

```bash
cd ~/Downloads/supportflow-ai-project
```

Install dependencies and create your local environment file:

```bash
npm install
cp .env.example .env
```

Put your real API key in `.env` only. Do not add it to `.env.example` or commit it to GitHub.

### Start the database

The local Docker database uses port `5433` on your Mac and port `5432` inside the container.

Check whether a database container is already using port `5433`:

```bash
docker ps --format "table {{.Names}}\t{{.Ports}}"
```

If this project’s database is already running, keep using it. Otherwise, start it:

```bash
docker compose up -d db
```

Check its status:

```bash
docker compose ps
```

### Configure `.env`

The local database URL should be:

```env
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/supportflow
```

Optional OpenRouter settings:

```env
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=openrouter/free
```

### Run database migrations

```bash
npm run db:migrate
```

To check that the ticket table exists:

```bash
docker compose exec db psql -U postgres -d supportflow -c "\dt"
```

If your Terminal has an old `DATABASE_URL` environment variable overriding `.env`, clear it and retry:

```bash
unset DATABASE_URL
npm run db:migrate
```

### Start the app

```bash
npm run dev
```

Open the Vite URL shown in Terminal. It is usually:

```text
http://localhost:5173
```

The API usually runs at:

```text
http://localhost:4000
```

Keep the Terminal process running while using the app. Press **Control+C** to stop it.

## Workspace accounts

On first use, create the workspace owner account. The first account becomes the **Admin**.

The Admin can open **Team** to add agent accounts. Agents sign in with the email and temporary password provided by the Admin. Use a password with at least 10 characters and share temporary passwords privately.

Sign-in sessions are held in server memory, so users need to sign in again after the API restarts.

## Available commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install project dependencies |
| `npm run dev` | Start the web app and API |
| `npm run dev:web` | Start only the Vite web server |
| `npm run dev:server` | Start only the Express API |
| `npm run build` | Type-check and create a production build |
| `npm run start` | Start the API server |
| `npm run db:up` | Start the included PostgreSQL container |
| `npm run db:migrate` | Apply database migrations |

## API routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check API health |
| `GET` | `/api/auth/status` | Check setup and sign-in status |
| `POST` | `/api/auth/setup` | Create the first workspace admin |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/agents` | List workspace agents |
| `POST` | `/api/agents` | Add an agent; admin session required |
| `GET` | `/api/tickets` | List tickets; signed-in session required |
| `POST` | `/api/tickets` | Create and triage a ticket |
| `PATCH` | `/api/tickets/:id` | Update ticket status, draft, or assignment |

## Deploy to Railway

The production Node service serves both the built web app and the API. PostgreSQL runs as a separate Railway service.

1. Create a Railway project from this GitHub repository.
2. Add a PostgreSQL service to the project.
3. Set the Node service build command to `npm run build`.
4. Set the Node service start command to `npm start`.
5. Add `NODE_ENV` with the value `production`.
6. Set `DATABASE_URL` to a Railway variable reference for the PostgreSQL service’s `DATABASE_URL`.
7. Optionally add `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` to the Node service’s variables.
8. Set the pre-deploy command to `npm run db:migrate`.
9. Set the health check path to `/api/health`.
10. Deploy and generate a public domain for the Node service.

Keep the OpenRouter key in Railway’s private Variables settings. Never commit it to GitHub.

The hosted database starts empty. Local tickets and accounts are not copied automatically. Create the workspace admin account after the first deployment.

## Data and security

With `DATABASE_URL` configured, tickets and agent accounts are stored in PostgreSQL. Without it, the app uses in-memory demo data that resets when the API restarts.

Passwords are stored as salted scrypt hashes. Session cookies are HTTP-only and same-site, but session data is held in server memory.

This is a prototype. It does not include password reset, email invitations, outbound customer replies, or production-grade login rate limiting. Add persistent session storage and suitable security controls before using it for real customer data.

## Troubleshooting

### `concurrently: command not found`

From the project folder, install dependencies and restart:

```bash
npm install
npm run dev
```

### Port `5433` is already allocated

Check which container is using the port:

```bash
docker ps --format "table {{.Names}}\t{{.Ports}}"
```

If the project database is already running, use it. Avoid starting a second container on the same port.

### Database role or connection errors

Check `DATABASE_URL` in `.env`. For local Docker, it should use port `5433` and the `supportflow` database.

If a shell variable is overriding `.env`, run:

```bash
unset DATABASE_URL
npm run db:migrate
```

### Ticket or account changes do not save

Confirm the database is running, then apply migrations and restart the app:

```bash
docker compose ps
npm run db:migrate
npm run dev
```

### Reset all local app data

> **Warning:** This deletes the PostgreSQL volume, including saved tickets and agent accounts.

Only run these commands if you intend to erase the local database:

```bash
docker compose down -v
docker compose up -d db
npm run db:migrate
```

## Author

**Megha John Babu** · [GitHub](https://github.com/John27052001)
