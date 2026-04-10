# Technical Design v0: Orchidea

## Status

Draft

## Purpose

This document turns the product RFC into an implementation-ready technical design for the first Orchidea pilot:

- one personal ecommerce software project
- one coding agent: `Codex`
- one automation target: `n8n`
- one integration surface: `HTTP API`

The design is intentionally opinionated. The goal is to remove ambiguity and make implementation decisions explicit.

## Architecture Decision Summary

### Chosen Stack

- Language: `TypeScript`
- Runtime: `Node.js 22+`
- HTTP framework: `Fastify`
- Validation: `Zod`
- Database: `PostgreSQL 16+`
- Vector extension: `pgvector`
- ORM / SQL toolkit: `Drizzle ORM`
- Background jobs in v0: none
- Authentication in v0: single local API key
- Deployment target in v0: local Docker Compose

### Why This Stack

- `Fastify` keeps the API minimal and fast.
- `TypeScript` provides shared types across handlers, services, and clients.
- `Drizzle` keeps schema evolution explicit and close to SQL.
- `PostgreSQL + pgvector` keeps relational data and semantic retrieval in one system.
- Local Docker Compose is sufficient for a personal, local-first control plane.

## System Context

```mermaid
flowchart LR
    C["Codex"] -->|HTTP| A["Orchidea API"]
    A -->|SQL| P["PostgreSQL + pgvector"]
    A -->|Webhook| N["n8n"]
    A -->|Context / Search / Sessions| C
```

## Service Responsibilities

### API Service

The API service is responsible for:

- managing workspaces and projects
- starting and closing sessions
- storing typed memory
- managing tasks
- returning synthesized project context
- dispatching webhooks to n8n
- persisting execution history

### Database

The database is the source of truth for:

- workspace metadata
- project metadata
- session lifecycle
- typed memories
- tasks
- artifacts
- webhook executions

### n8n

`n8n` is not the source of truth. It is an execution target for external workflows triggered by Orchidea.

## Repository Layout

The initial repository layout should be:

```text
orchidea/
  docs/
    rfc-v0.md
    technical-design-v0.md
  apps/
    api/
      src/
        app.ts
        server.ts
        routes/
        services/
        repositories/
        lib/
      drizzle/
      package.json
      tsconfig.json
  packages/
    contracts/
      src/
  infra/
    docker/
      docker-compose.yml
    sql/
      init.sql
  .env.example
```

## Runtime Model

The runtime is intentionally simple:

- one API process
- one PostgreSQL instance
- one pgvector extension
- one n8n instance reachable by webhook

There is no queue, scheduler, or worker process in v0.

## Domain Model

### Core Aggregates

#### Workspace

Represents a local root path where one or more projects live.

#### Project

Represents a software project inside a workspace. In the pilot, this is the ecommerce system.

#### Session

Represents one Codex interaction window tied to a project.

#### Memory

Represents typed project knowledge stored for later retrieval.

#### Task

Represents pending, blocked, or completed work.

#### Artifact

Represents a durable reference to something useful such as a file, route, endpoint, table, or workflow.

#### Execution

Represents an external action triggered by Orchidea, usually a webhook call to n8n.

## Database Design

### PostgreSQL Extensions

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

### Enums

```sql
CREATE TYPE agent_name AS ENUM ('codex');

CREATE TYPE session_status AS ENUM ('active', 'closed', 'failed');

CREATE TYPE memory_type AS ENUM (
  'fact',
  'decision',
  'task',
  'summary',
  'artifact',
  'doc_status',
  'project_map'
);

CREATE TYPE task_status AS ENUM ('open', 'in_progress', 'blocked', 'done', 'canceled');

CREATE TYPE execution_type AS ENUM ('webhook');

CREATE TYPE execution_status AS ENUM ('pending', 'succeeded', 'failed');
```

### Tables

#### `workspaces`

```sql
CREATE TABLE workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  root_path TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `projects`

```sql
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, slug)
);
```

#### `sessions`

```sql
CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  agent agent_name NOT NULL DEFAULT 'codex',
  title TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  status session_status NOT NULL DEFAULT 'active'
);
```

#### `memories`

```sql
CREATE TABLE memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  type memory_type NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  summary TEXT,
  source TEXT NOT NULL DEFAULT 'codex',
  importance SMALLINT NOT NULL DEFAULT 3,
  confidence NUMERIC(3,2),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (importance BETWEEN 1 AND 5)
);
```

#### `tasks`

```sql
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  status task_status NOT NULL DEFAULT 'open',
  priority SMALLINT NOT NULL DEFAULT 3,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (priority BETWEEN 1 AND 5)
);
```

#### `artifacts`

```sql
CREATE TABLE artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  uri TEXT NOT NULL,
  label TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `executions`

```sql
CREATE TABLE executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  type execution_type NOT NULL DEFAULT 'webhook',
  target TEXT NOT NULL,
  workflow_key TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  status execution_status NOT NULL DEFAULT 'pending',
  response_status INTEGER,
  response_body JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE (idempotency_key)
);
```

### Indexes

```sql
CREATE INDEX idx_projects_workspace_id ON projects(workspace_id);
CREATE INDEX idx_sessions_project_id ON sessions(project_id);
CREATE INDEX idx_sessions_status ON sessions(status);
CREATE INDEX idx_memories_project_id ON memories(project_id);
CREATE INDEX idx_memories_type ON memories(type);
CREATE INDEX idx_memories_created_at ON memories(created_at DESC);
CREATE INDEX idx_tasks_project_id ON tasks(project_id);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_executions_project_id ON executions(project_id);
CREATE INDEX idx_executions_created_at ON executions(created_at DESC);
CREATE INDEX idx_memories_embedding ON memories USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
```

### Notes on Embeddings

`vector(1536)` is an explicit v0 choice to keep the schema concrete. If the embedding provider changes later, a migration may be required.

In v0:

- only selected memories receive embeddings
- `summary`, `decision`, `fact`, and `project_map` should be embedded
- trivial or duplicate records should not be embedded

## API Contract

### General Rules

- All payloads are JSON.
- Time values use ISO 8601 UTC strings.
- IDs use UUIDs.
- Authentication uses `Authorization: Bearer <ORCHIDEA_API_KEY>`.
- Error responses use a stable envelope.

### Standard Error Shape

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request body is invalid",
    "details": {
      "field": "projectId"
    }
  }
}
```

## Endpoints

### `POST /v1/workspaces`

Creates a workspace.

Request:

```json
{
  "name": "Business Workspace",
  "rootPath": "/home/alexavers/projects"
}
```

Response:

```json
{
  "id": "7f0fb2d5-2f8d-4698-bdc2-2bffed0f2a1b",
  "name": "Business Workspace",
  "rootPath": "/home/alexavers/projects",
  "createdAt": "2026-04-09T18:30:00.000Z"
}
```

### `POST /v1/projects`

Creates a project inside a workspace.

Request:

```json
{
  "workspaceId": "7f0fb2d5-2f8d-4698-bdc2-2bffed0f2a1b",
  "name": "Ecommerce",
  "slug": "ecommerce",
  "description": "Primary ecommerce platform for the business"
}
```

### `POST /v1/sessions`

Starts a session.

Request:

```json
{
  "projectId": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
  "agent": "codex",
  "title": "Audit checkout and project state"
}
```

Response:

```json
{
  "id": "9fdc0d68-973f-42ea-ac6b-0cdd0dfd4b89",
  "projectId": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
  "agent": "codex",
  "title": "Audit checkout and project state",
  "status": "active",
  "startedAt": "2026-04-09T18:35:00.000Z"
}
```

### `POST /v1/sessions/{sessionId}/close`

Closes a session.

Request:

```json
{
  "finalSummary": {
    "title": "Checkout audit summary",
    "content": "Reviewed checkout flow, found duplicated validation and stale docs.",
    "importance": 4
  }
}
```

Behavior:

- mark session as `closed`
- set `ended_at`
- optionally write a `summary` memory record

### `POST /v1/memories`

Stores a typed memory record.

Request:

```json
{
  "projectId": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
  "sessionId": "9fdc0d68-973f-42ea-ac6b-0cdd0dfd4b89",
  "type": "decision",
  "title": "Keep order state transitions in the backend",
  "content": "The frontend should not infer order state transitions. The backend remains the source of truth.",
  "summary": "Order state transition logic stays server-side.",
  "importance": 5,
  "confidence": 0.95,
  "metadata": {
    "tags": ["checkout", "architecture"],
    "artifactUris": ["file://apps/api/src/modules/orders/service.ts"]
  }
}
```

Response:

```json
{
  "id": "a32128b2-5c3e-4fb4-9022-853f5a13afca",
  "embedded": true,
  "createdAt": "2026-04-09T18:40:00.000Z"
}
```

### `POST /v1/tasks`

Creates a task.

Request:

```json
{
  "projectId": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
  "sessionId": "9fdc0d68-973f-42ea-ac6b-0cdd0dfd4b89",
  "title": "Update checkout documentation",
  "description": "Document server-side validation, discount rules, and payment retry flow.",
  "priority": 4,
  "status": "open",
  "metadata": {
    "category": "documentation"
  }
}
```

### `POST /v1/search`

Searches project memory.

Request:

```json
{
  "projectId": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
  "query": "checkout validation and stale documentation",
  "types": ["decision", "summary", "doc_status", "fact"],
  "limit": 8
}
```

Response:

```json
{
  "items": [
    {
      "id": "a32128b2-5c3e-4fb4-9022-853f5a13afca",
      "type": "decision",
      "title": "Keep order state transitions in the backend",
      "summary": "Order state transition logic stays server-side.",
      "score": 0.92,
      "createdAt": "2026-04-09T18:40:00.000Z"
    }
  ]
}
```

### `GET /v1/projects/{projectId}/context`

Returns synthesized resume context for Codex.

Response:

```json
{
  "project": {
    "id": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
    "name": "Ecommerce",
    "slug": "ecommerce"
  },
  "projectSummary": "The ecommerce system has active work around checkout, inventory synchronization, and documentation cleanup.",
  "openTasks": [
    {
      "id": "0bb77470-73cf-46db-8b27-cfdd11412d35",
      "title": "Update checkout documentation",
      "priority": 4,
      "status": "open"
    }
  ],
  "recentDecisions": [
    {
      "id": "a32128b2-5c3e-4fb4-9022-853f5a13afca",
      "title": "Keep order state transitions in the backend",
      "summary": "Order state transition logic stays server-side."
    }
  ],
  "knownRisks": [
    {
      "title": "Checkout docs appear stale",
      "summary": "Validation and retry behavior no longer match the implementation."
    }
  ],
  "docStatusFlags": [
    {
      "title": "Checkout documentation status",
      "state": "stale"
    }
  ],
  "relevantArtifacts": [
    {
      "kind": "file",
      "label": "Orders service",
      "uri": "file://apps/api/src/modules/orders/service.ts"
    }
  ],
  "recentActivity": [
    {
      "type": "summary",
      "title": "Checkout audit summary",
      "createdAt": "2026-04-09T18:44:00.000Z"
    }
  ]
}
```

### `POST /v1/dispatch/webhook`

Dispatches a workflow to `n8n`.

Request:

```json
{
  "projectId": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
  "sessionId": "9fdc0d68-973f-42ea-ac6b-0cdd0dfd4b89",
  "workflowKey": "documentation-gap-review",
  "target": "https://n8n.local/webhook/orchidea",
  "payload": {
    "projectSlug": "ecommerce",
    "sessionTitle": "Audit checkout and project state",
    "docGaps": [
      "checkout validation",
      "payment retry flow"
    ]
  }
}
```

Response:

```json
{
  "id": "79ff658c-d4a3-4bfa-8434-260d0df381cf",
  "status": "succeeded",
  "responseStatus": 200,
  "createdAt": "2026-04-09T18:50:00.000Z"
}
```

## Request Validation Rules

### Memory Creation Rules

- `title` is mandatory.
- `content` is mandatory.
- `type` must be one of the supported memory types.
- `importance` must be in the range `1..5`.
- `projectId` is mandatory.
- `sessionId` is optional but recommended.

### Task Rules

- `title` is mandatory.
- `priority` must be in the range `1..5`.
- `status` defaults to `open`.

### Webhook Rules

- `workflowKey` is mandatory.
- `target` must be a valid HTTPS URL unless local development explicitly allows HTTP.
- `payload` must be an object.

## Retrieval Design

### Resume Context Algorithm

`GET /v1/projects/{projectId}/context` should be synthesized in this order:

1. fetch top open tasks ordered by priority and update time
2. fetch recent `decision` memories
3. fetch recent `summary` memories
4. fetch latest `doc_status` memories
5. fetch recent `project_map` memories
6. build a compact textual `projectSummary`

This endpoint should not depend on vector search for correctness. It should work even if embeddings are temporarily unavailable.

### Search Algorithm

`POST /v1/search` should:

1. embed the query
2. filter by `projectId`
3. optionally filter by memory types
4. score by vector similarity
5. slightly boost more recent and higher-importance memories

Suggested scoring formula:

```text
final_score = (semantic_score * 0.75) + (importance_weight * 0.15) + (recency_weight * 0.10)
```

This formula is intentionally simple for v0.

## Embedding Strategy

### v0 Decision

Embeddings are generated synchronously during memory creation for supported types.

### Included Types

- `fact`
- `decision`
- `summary`
- `project_map`
- `doc_status`

### Excluded Types

- `task`
- `artifact`

Tasks and artifacts should remain searchable through structured filters and text fields. They do not require embeddings in v0.

### Provider Abstraction

The code should define an interface such as:

```ts
export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>;
}
```

The first concrete provider can be any OpenAI-compatible embedding API, but the service code should depend only on the interface.

## Webhook Dispatch Design

### Dispatch Lifecycle

1. validate payload
2. generate `idempotencyKey`
3. generate `correlationId`
4. insert `executions` row as `pending`
5. send HTTP POST to n8n
6. store response body and status
7. mark execution as `succeeded` or `failed`

### HTTP Headers

Every webhook request should include:

- `Content-Type: application/json`
- `X-Orchidea-Execution-Id`
- `X-Orchidea-Correlation-Id`
- `X-Orchidea-Workflow-Key`
- `Idempotency-Key`
- `X-Orchidea-Signature`

### Signature

The request body should be signed with `HMAC-SHA256` using a shared secret.

Pseudo-definition:

```text
signature = HMAC_SHA256(raw_request_body, ORCHIDEA_WEBHOOK_SECRET)
```

## First n8n Workflow

### Workflow Key

`documentation-gap-review`

### Why This Workflow First

It directly supports the pilot problem:

- documentation trust is low
- project understanding is fragmented
- each session may identify stale or missing documentation

### Trigger Shape

Orchidea should send a payload like:

```json
{
  "projectId": "d88ccf33-4cb8-4b7d-b104-1f507bbaaf6d",
  "projectSlug": "ecommerce",
  "sessionId": "9fdc0d68-973f-42ea-ac6b-0cdd0dfd4b89",
  "workflowKey": "documentation-gap-review",
  "summary": "Checkout flow was audited. Docs do not match current validation behavior.",
  "docGaps": [
    "checkout validation",
    "payment retry flow"
  ],
  "recommendedActions": [
    "create a documentation task",
    "capture stale docs as a risk"
  ]
}
```

### Expected n8n Behavior

The first version of the workflow should do only one useful thing reliably:

- receive the payload
- log it
- transform it if needed
- send a normalized success response

Any downstream integrations can come later.

## Security Model

### v0 Security Assumptions

- local or trusted network only
- single user
- single API key
- single webhook secret

### Required Environment Variables

```dotenv
NODE_ENV=development
PORT=4000
DATABASE_URL=postgres://postgres:postgres@localhost:5432/orchidea
ORCHIDEA_API_KEY=change-me
ORCHIDEA_WEBHOOK_SECRET=change-me
ALLOW_INSECURE_LOCAL_WEBHOOKS=true
EMBEDDING_PROVIDER=openai-compatible
EMBEDDING_API_URL=http://localhost:1234/v1/embeddings
EMBEDDING_API_KEY=change-me
EMBEDDING_MODEL=text-embedding
```

## Observability

### Structured Logging

Each request should emit structured logs with:

- request id
- session id when available
- project id
- route
- latency
- result status

### Important Log Events

- session started
- session closed
- memory created
- task created
- context served
- webhook dispatched
- webhook failed

## Implementation Order

### Step 1

Create the API skeleton with:

- Fastify server
- health route
- config module
- database connection

### Step 2

Add schema and migrations for:

- workspaces
- projects
- sessions
- memories
- tasks
- artifacts
- executions

### Step 3

Implement the first CRUD routes:

- `POST /v1/workspaces`
- `POST /v1/projects`
- `POST /v1/sessions`
- `POST /v1/memories`
- `POST /v1/tasks`

### Step 4

Implement context and search:

- `GET /v1/projects/{projectId}/context`
- `POST /v1/search`

### Step 5

Implement webhook dispatch:

- `POST /v1/dispatch/webhook`

## Acceptance Criteria

The implementation matches this design if:

- a project and session can be created
- typed memory can be stored
- context can be retrieved without embeddings failing the request
- semantic search works for embedded memory types
- a signed webhook call to n8n can be executed and recorded

## Deferred Decisions

These decisions are intentionally postponed:

- MCP support
- multiple agent support
- UI
- background job system
- stale memory supersession semantics
- automatic codebase scanning and map generation
