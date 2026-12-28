SupportFlow AI
SupportFlow AI is a local customer support inbox prototype. It stores tickets, organizes a support queue, and provides AI-assisted ticket triage and reply suggestions.
Reply behavior: Marking a ticket resolved changes its status in the app. It does not send an email or message to the customer.

Features
- Create and view support tickets
- Search tickets and filter by category or priority
- Browse All tickets, Needs review, Open, and Resolved
- Use Priority queue, Billing questions, and Assigned to me views
- Review AI-suggested category, priority, and reply
- Edit a suggested reply before saving ticket changes
- Assign tickets to workspace agents
- View live ticket counts and category summaries in Analytics
- View a customer directory based on saved tickets
- Create a workspace owner account on first use
- Let the workspace admin create individual agent accounts
- Persist tickets and accounts in PostgreSQL

Technology
- React, TypeScript, and Vite
- Node.js, Express, and Zod
- PostgreSQL
- OpenRouter for optional AI ticket suggestions

Requirements
- Node.js and npm
- Docker Desktop, if you need to start the included PostgreSQL database

Installation
Open Terminal and go to the project folder. For example:
cd ~/Downloads/supportflow-ai-project-updated
Install the project packages and create your local environment file:
npm install
cp .env.example .env
The .env file is local configuration. Keep your real API key there, and do not commit it or put it in .env.example.

Configure the database
The example database URL uses port 5433:
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/supportflow
If this project's PostgreSQL container is already running on port 5433, keep using it. Do not start a second database container on the same port.

Check running containers:
docker ps --format "table {{.Names}}\t{{.Ports}}"
If the database is not running and port 5433 is available, start it:
docker compose up -d db
Check the database container:
docker compose ps
If Docker reports that port 5433 is already allocated, check docker ps for the existing container. Use the existing database if it belongs to this project. Do not remove the database volume just to fix a port conflict.
Apply database migrations
Run migrations from the project folder:
npm run db:migrate
The migrations create the ticket table, add ticket assignment, and create the workspace agent table. They can be run again safely.

To verify that the ticket table exists in the current Docker Compose database:
docker compose exec db psql -U postgres -d supportflow -c "\\dt"
If you see an error about the postgres role, ECONNRESET, or the wrong database, first check that DATABASE_URL in .env points to the correct database and port. The local Docker Compose database uses port 5433 on your Mac and port 5432 inside the container.

If your shell has an old DATABASE_URL variable overriding .env, clear it before running migrations:
unset DATABASE_URL
npm run db:migrate
Start the app
Start the API and web app together:
npm run dev
Open the Vite URL shown in Terminal. It is usually:
http://localhost:5173
The API normally listens at:
http://localhost:4000
Leave the npm run dev process running while using the app. To stop it, press Control+C in that Terminal window.
First sign-in and team setup
On the first visit, create the workspace owner account. The first account becomes the Admin.

The Admin can open Team and create agent accounts. Each agent signs in with the email address and password the Admin created. Tickets can then be assigned to those workspace agents.

Use a password with at least 10 characters. Share temporary passwords privately.

The app keeps sign-in sessions in server memory. Agents must sign in again after the API restarts.
Configure OpenRouter
AI suggestions are optional. To use OpenRouter, add your key to .env:
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=openrouter/free
Keep the actual key in .env only. Do not paste it into chat, add it to screenshots, or commit it to Git.

If the key is missing or the provider cannot return a response, the app uses rule-based fallback suggestions. Free model availability and limits can change.

After changing .env, restart the development server with Control+C, then:
npm run dev
Available npm commands
npm install          # Install project dependencies
npm run dev          # Start the web app and API
npm run dev:web      # Start only the Vite web server
npm run dev:server   # Start only the Express API
npm run build        # Type-check and create a production web build
npm run start        # Start the API server
npm run db:up        # Start the included PostgreSQL container
npm run db:migrate   # Apply the database migrations
API routes
Method	Route	Purpose
GET	/api/health	Check whether the API is running
GET	/api/auth/status	Check whether owner setup is needed and whether the browser is signed in
POST	/api/auth/setup	Create the first workspace admin
POST	/api/auth/login	Sign in
POST	/api/auth/logout	Sign out
GET	/api/agents	List workspace agents
POST	/api/agents	Add an agent; requires an admin session
GET	/api/tickets	List saved tickets; requires a session
POST	/api/tickets	Create a ticket and request AI triage; requires a session
PATCH	/api/tickets/:id	Update ticket status, draft, or assignment; requires a session
Data and security notes
With DATABASE_URL configured, ticket and agent account records are stored in PostgreSQL. Without it, the app uses in-memory demo data that resets when the API restarts.

Passwords are stored as salted scrypt hashes. Sessions use HTTP-only, same-site cookies and are held in server memory.

This is a local prototype. It does not yet include password reset, email invitations, outbound customer replies, or production-grade login rate limiting. Before public deployment, configure HTTPS, production secrets, persistent session storage, and suitable security controls.

Troubleshooting
concurrently: command not found
Install dependencies from the project folder:
npm install
npm run dev
Port 5433 is already allocated
See which container owns the port:
docker ps --format "table {{.Names}}\t{{.Ports}}"
If the correct project database is already running, keep it and do not start another one. If it is an unrelated database, stop that container before starting this project's database.
Ticket or account changes do not save
Check that the API is running and that migrations completed:
npm run db:migrate
npm run dev
Then refresh http://localhost:5173.
Reset all saved app data
Warning: This removes the PostgreSQL container and its stored volume, including saved tickets and agent accounts.

Only run this if you intend to erase the local database and start over:
docker compose down -v
docker compose up -d db
npm run db:migrate