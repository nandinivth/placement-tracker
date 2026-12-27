# Placement & Job Application Tracker

A full-stack app for students to track internship, full-time and PPO applications, deadlines and outcomes during placement season.

## Features

- Kanban board with seven stages and drag-and-drop ordering
- Search and filters by job type, priority and work mode
- Application details, notes, apply links and deadline events with reminder lead times
- Dashboard with KPIs, stage funnel, weekly trend, source effectiveness and due-soon deadlines
- Email and password sign-in with rotating refresh tokens
- Background reminder job (email delivery is a console stub; an optional webhook is supported)

## Screenshots

![Kanban board](docs/board.png)

![Dashboard](docs/dashboard.png)
## Tech stack

| Layer | Technology |
| --- | --- |
| Client | React, Vite, TypeScript, Tailwind CSS, TanStack Query, dnd-kit, Recharts, Lucide |
| Server | Node.js, Express, TypeScript, Zod, bcryptjs, jsonwebtoken, node-cron |
| Data | PostgreSQL 16, Drizzle ORM |
| Shared | Zod schemas and constants in `shared/` |

## Architecture

```mermaid
%%{init: {"theme": "neutral"}}%%
flowchart LR
  B[Browser: React app] -->|"/api with Bearer token and cookie"| V[Vite dev proxy :5173]
  V --> A[Express API :4000]
  A --> D[(PostgreSQL :5433)]
  C[node-cron reminder job] --> D
  C --> N[Email stub or webhook]
  S[shared: Zod schemas] -.-> B
  S -.-> A
```

The reminder job runs inside the API process.

## Data model

```mermaid
%%{init: {"theme": "neutral"}}%%
erDiagram
  users ||--o{ applications : owns
  users ||--o{ application_events : owns
  users ||--o{ notification_logs : receives
  users ||--o{ refresh_tokens : has
  applications ||--o{ application_events : schedules
  applications ||--o{ status_history : records
  application_events ||--o{ notification_logs : triggers
  users {
    uuid id PK
    varchar email UK
    text password_hash
  }
  applications {
    uuid id PK
    uuid user_id FK
    enum stage
    double position_index
  }
  application_events {
    uuid id PK
    uuid application_id FK
    uuid user_id FK
    timestamptz scheduled_at
    int reminder_offset_hours
  }
  status_history {
    uuid id PK
    uuid application_id FK
    enum from_stage
    enum to_stage
    timestamptz changed_at
  }
  notification_logs {
    uuid id PK
    uuid user_id FK
    uuid event_id FK
    enum channel
    enum status
  }
  refresh_tokens {
    uuid id PK
    uuid user_id FK
    uuid family_id
    varchar token_hash UK
    timestamptz expires_at
  }
```

## Setup (Windows PowerShell)

Requires Node.js 22 or later and Docker Desktop (running). Run from the project folder.

```powershell
Copy-Item .env.example .env
$secret = node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
(Get-Content .env) -replace '^JWT_ACCESS_SECRET=.*', "JWT_ACCESS_SECRET=$secret" | Set-Content .env
npm install
docker compose up -d --wait
npm run db:push
npm run db:seed
```

`Copy-Item` overwrites an existing `.env`, so run these first two setup steps only on a fresh copy.

Start the API and the client in two separate windows:

```powershell
npm run dev:server
```

```powershell
npm run dev:client
```

Open http://localhost:5173. Demo login: `aarav.sharma@example.com` / `Placement@123` (local development only).

Checks: `npm run typecheck` and `npm run build -w client`.

## API

All paths start with `/api`. Routes marked "Yes" need `Authorization: Bearer <access token>`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | No | API and database check |
| POST | `/auth/register` | No | Create account |
| POST | `/auth/login` | No | Sign in |
| POST | `/auth/refresh` | Cookie | Rotate refresh token, get access token |
| POST | `/auth/logout` | Cookie | End session |
| GET | `/auth/me` | Yes | Current user |
| GET | `/applications` | Yes | List; filters `stage`, `job_type`, `priority`, `work_mode`, `q` |
| POST | `/applications` | Yes | Create |
| GET | `/applications/:id` | Yes | Details with events and history |
| PATCH | `/applications/:id` | Yes | Edit fields |
| DELETE | `/applications/:id` | Yes | Delete |
| PATCH | `/applications/:id/move` | Yes | Body `{ stage, position_index }` |
| GET | `/applications/:id/events` | Yes | Events for one application |
| POST | `/applications/:id/events` | Yes | Add event |
| GET | `/events` | Yes | List events; filters `applicationId`, `completed` |
| POST | `/events` | Yes | Create event |
| GET | `/events/due-soon` | Yes | Open events overdue or due within 7 days |
| GET | `/events/:id` | Yes | One event |
| PATCH | `/events/:id` | Yes | Edit or complete |
| DELETE | `/events/:id` | Yes | Delete |
| GET | `/stats/summary` | Yes | KPIs and chart data |

See [ARCHITECTURE.md](ARCHITECTURE.md) for design decisions.
