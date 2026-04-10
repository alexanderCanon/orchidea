# Orchidea

Orchidea is a personal orchestration system for software projects.

The current prototype provides:

- a `Fastify` HTTP API
- typed PostgreSQL schema through `Drizzle`
- local infrastructure for `PostgreSQL + pgvector` and `n8n`
- API key protection for domain routes
- initial endpoints for `workspaces`, `projects`, and `sessions`

## Current Status

Implemented and verified:

- `GET /v1/health`
- `POST /v1/workspaces`
- `POST /v1/projects`
- `POST /v1/sessions`
- `POST /v1/sessions/:sessionId/close`

Not implemented yet:

- memory creation endpoints
- semantic search
- synthesized project context
- webhook dispatch to `n8n`

## Prerequisites

- `WSL` or Linux shell
- `nvm`
- `Node.js 24.x`
- `Docker` with `docker compose`

## Project Structure

```text
apps/api              Fastify API
apps/api/drizzle      Generated SQL migrations
infra/docker          Local Docker Compose setup
infra/sql             Database init scripts
packages/contracts    Shared TypeScript contracts
docs                  RFC and technical design
```

## Local Setup

### 1. Load Node through `nvm`

```bash
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm use
```

If you do not have a default Node version configured, use:

```bash
nvm use 24
```

### 2. Install dependencies

```bash
npm install
```

### 3. Create your local environment file

```bash
cp .env.example .env
```

At minimum, review these values:

- `DATABASE_URL`
- `ORCHIDEA_API_KEY`
- `ORCHIDEA_WEBHOOK_SECRET`
- `HOST`
- `PORT`

For local testing, this works well:

```dotenv
HOST=127.0.0.1
PORT=4000
DATABASE_URL=postgres://postgres:postgres@localhost:5432/orchidea
ORCHIDEA_API_KEY=change-me
ORCHIDEA_WEBHOOK_SECRET=change-me
```

## Infrastructure

### Start PostgreSQL and n8n

```bash
cd infra/docker
docker compose up -d
```

This starts:

- PostgreSQL on `localhost:5432`
- n8n on `localhost:5678`

### Stop the infrastructure

```bash
cd infra/docker
docker compose down
```

## Database

### Generate migrations

The first migration has already been generated, but this command is how you regenerate future migrations:

```bash
npm run db:generate
```

### Apply the schema to your local database

```bash
npm run db:push --workspace @orchidea/api
```

If you prefer to run it from the API workspace:

```bash
cd apps/api
npm run db:push
```

## Running the API

### Development mode

```bash
npm run dev:api
```

### Production-style local run

```bash
npm run build:api
HOST=127.0.0.1 npm run start:api
```

## Health Check

```bash
curl http://127.0.0.1:4000/v1/health
```

Expected response:

```json
{
  "status": "ok",
  "service": "orchidea-api",
  "environment": "development",
  "timestamp": "2026-04-10T00:00:00.000Z"
}
```

## Authentication

All domain routes require:

```text
Authorization: Bearer <ORCHIDEA_API_KEY>
```

`/v1/health` is public.

Example:

```bash
export ORCHIDEA_API_KEY=change-me
```

## API Walkthrough

### 1. Create a workspace

```bash
curl -X POST http://127.0.0.1:4000/v1/workspaces \
  -H "Authorization: Bearer $ORCHIDEA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Business Workspace",
    "rootPath": "/home/alexavers/projects"
  }'
```

Example response:

```json
{
  "id": "workspace-uuid",
  "name": "Business Workspace",
  "rootPath": "/home/alexavers/projects",
  "createdAt": "2026-04-10T00:00:00.000Z"
}
```

### 2. Create a project

Replace `workspace-uuid` with the real ID from the previous response.

```bash
curl -X POST http://127.0.0.1:4000/v1/projects \
  -H "Authorization: Bearer $ORCHIDEA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "workspaceId": "workspace-uuid",
    "name": "Ecommerce",
    "slug": "ecommerce",
    "description": "Primary ecommerce platform"
  }'
```

### 3. Start a session

Replace `project-uuid` with the real project ID.

```bash
curl -X POST http://127.0.0.1:4000/v1/sessions \
  -H "Authorization: Bearer $ORCHIDEA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "project-uuid",
    "agent": "codex",
    "title": "Audit checkout flow"
  }'
```

### 4. Close a session

Replace `session-uuid` with the real session ID.

```bash
curl -X POST http://127.0.0.1:4000/v1/sessions/session-uuid/close \
  -H "Authorization: Bearer $ORCHIDEA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "finalSummary": {
      "title": "Checkout audit summary",
      "content": "Reviewed the checkout flow and identified stale documentation.",
      "importance": 4
    }
  }'
```

This closes the session and stores a `summary` memory record.

## Expected Errors

### Missing API key

```json
{
  "error": {
    "code": "unauthorized",
    "message": "A valid API key is required."
  }
}
```

### Invalid request body

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request data is invalid."
  }
}
```

## Useful Commands

```bash
npm install
npm run build:api
npm run dev:api
npm run db:generate
npm run db:push --workspace @orchidea/api
```

## Next Steps

The next planned capabilities are:

- typed memory write endpoints
- project context endpoint
- semantic search
- webhook dispatch to `n8n`

## Reference Docs

- [RFC v0](./docs/rfc-v0.md)
- [Technical Design v0](./docs/technical-design-v0.md)
