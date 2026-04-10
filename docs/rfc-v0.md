# RFC v0: Orchidea

## Status

Draft

## Summary

Orchidea is a personal orchestration system for software projects that provides shared memory per workspace/project, retrieval of relevant context across sessions, and delegation of external actions through webhooks.

The first pilot is a growing ecommerce system already difficult to reason about. The initial goal is not to build a universal multi-agent platform. The goal is to restore operational clarity: know the real state of the project, preserve decisions and pending work, and let Codex continue with context while n8n handles external automations.

## Problem

The current ecommerce project has grown to the point where:

- It is hard to know the actual state of the system.
- Existing documentation may be incomplete or outdated.
- Important decisions and pending work are spread across sessions.
- Each coding session starts with partial context and repeated rediscovery.
- External automation exists, but there is no uniform way to trigger it with project context.

The result is not only slower execution. It also increases the probability of incorrect changes, duplicated effort, stale documentation, and poor prioritization.

## Product Thesis

Orchidea should act as a local-first control plane for one personal software project at a time.

It should:

- Maintain persistent memory for a workspace/project.
- Return useful context before a coding session starts.
- Capture decisions, summaries, tasks, and artifacts during the session.
- Trigger external workflows through webhooks.
- Keep execution history and traceability.

It should not initially:

- Choose between multiple coding agents automatically.
- Support multiple users or teams.
- Offer a plugin marketplace.
- Become a general-purpose assistant UI.
- Solve every project type from day one.

## Initial Scope

### Included

- Personal use only.
- Memory scoped by `workspace` and `project`.
- `HTTP API` as the primary integration surface.
- `Codex` as the only coding agent in phase 1.
- `n8n` as the only automation target in phase 1.
- `PostgreSQL + pgvector` as the initial persistence layer.
- Retrieval of project memory before and during sessions.
- Webhook dispatch with execution logs.

### Excluded

- Multi-user permissions.
- Automatic agent routing.
- MCP as the primary protocol in v0.
- GUI beyond optional inspection tools.
- Deep integrations with Claude Code, Gemini CLI, or other providers.
- Generic plugin/skill installation model.

## Why HTTP First

The initial product should be optimized for simplicity and control, not protocol completeness.

`HTTP API` is the right first choice because:

- It is easier to implement and test.
- It is enough for Codex integration through local tooling.
- It is enough for n8n integration through webhooks.
- It avoids the cost of standardizing tools/resources/prompts before the core model is validated.

`MCP` remains a likely future step, but only after the data model and workflows are stable.

## Primary User

One developer operating one evolving ecommerce system and needing continuity between sessions.

## Core Use Cases

### 1. Session Resume

Before starting work, Codex asks Orchidea for the current project context.

Orchidea returns:

- recent summaries
- open tasks
- notable decisions
- known risks
- possibly stale documentation
- relevant artifacts and code references

### 2. Session Capture

During or after a session, Codex stores:

- decisions made
- facts discovered
- tasks created or updated
- summary of work completed
- artifacts produced

### 3. Project Reconstruction

Over time, Orchidea builds a working map of the ecommerce system:

- modules
- responsibilities
- conventions
- dependencies
- unresolved uncertainty

### 4. Workflow Delegation

When a repeated or external action is needed, Orchidea triggers an `n8n` webhook and stores:

- payload sent
- execution timestamp
- correlation identifier
- outcome or failure

## Pilot Definition

### Pilot Statement

Shared memory for one ecommerce software project, used by Codex for analysis and implementation continuity, with external workflow delegation to n8n by webhook.

### Pilot Objective

Reduce context loss across coding sessions and make the ecommerce project understandable enough to continue development safely.

### Pilot Success Criteria

The pilot is successful if, after several sessions:

- the current project state is easier to explain than before
- Codex can resume work using stored memory with minimal rediscovery
- decisions and pending work are consistently captured
- at least one useful automation runs through n8n with traceability

## Architecture

### Components

#### 1. API Service

Responsible for:

- workspace and project management
- sessions
- tasks
- memories
- retrieval
- webhook dispatch
- execution logs

#### 2. PostgreSQL

Source of truth for all structured data:

- workspaces
- projects
- sessions
- tasks
- memory records
- artifacts
- executions

#### 3. pgvector

Used for semantic retrieval, not as the memory model itself.

Vectors should support:

- similarity search
- project-level filtering
- type-level filtering
- recency-aware ranking

#### 4. Memory Extraction Layer

Transforms raw session text into structured records that are more useful than plain embeddings.

#### 5. Webhook Dispatcher

Sends signed or authenticated requests to n8n and records execution outcomes.

## Memory Model

The system should not store only chunks. It should store typed memory.

### Memory Types

#### `fact`

Objective information discovered about the system.

Examples:

- "Checkout uses provider X"
- "Inventory sync runs from cron job Y"

#### `decision`

Technical or product choices made with rationale.

Examples:

- "Keep PostgreSQL as primary persistence"
- "Defer marketplace support"

#### `task`

Pending, blocked, or next actions.

Examples:

- "Audit payment retry flow"
- "Update product import documentation"

#### `summary`

Compact explanation of a session or milestone.

#### `artifact`

References to useful entities such as:

- files
- routes
- endpoints
- tables
- workflows
- scripts

#### `doc_status`

Assessment of whether documentation appears:

- current
- questionable
- stale

#### `project_map`

Higher-level structural knowledge about the ecommerce system:

- modules
- boundaries
- relationships
- hotspots

## Retrieval Strategy

The retrieval layer should combine:

- semantic similarity
- memory type filters
- recency
- project scope
- task status

Raw vector similarity alone is not enough. A useful context response should prioritize:

1. open tasks
2. recent decisions
3. recent summaries
4. project map records
5. matching facts and artifacts

## Data Model

The initial relational model can be kept small.

### `workspaces`

- `id`
- `name`
- `root_path`
- `created_at`

### `projects`

- `id`
- `workspace_id`
- `name`
- `description`
- `created_at`

### `sessions`

- `id`
- `project_id`
- `agent`
- `started_at`
- `ended_at`
- `status`

### `memories`

- `id`
- `project_id`
- `session_id`
- `type`
- `title`
- `content`
- `source`
- `importance`
- `embedding`
- `created_at`

### `tasks`

- `id`
- `project_id`
- `session_id`
- `title`
- `description`
- `status`
- `priority`
- `created_at`
- `updated_at`

### `artifacts`

- `id`
- `project_id`
- `session_id`
- `kind`
- `uri`
- `label`
- `metadata`
- `created_at`

### `executions`

- `id`
- `project_id`
- `session_id`
- `type`
- `target`
- `payload`
- `status`
- `external_id`
- `result`
- `created_at`

## API Design

The first API should stay narrow.

### Core Endpoints

#### `POST /workspaces`

Create a workspace.

#### `POST /projects`

Create a project in a workspace.

#### `POST /sessions`

Start a session.

#### `POST /sessions/{id}/close`

Close a session.

#### `POST /memories`

Store a typed memory record.

#### `POST /tasks`

Create or update a task.

#### `POST /search`

Search relevant memories for a project.

#### `GET /projects/{id}/context`

Return a synthesized view of project context for session resume.

#### `POST /dispatch/webhook`

Trigger an external workflow through n8n.

#### `GET /executions`

List recent executions for debugging and traceability.

## Suggested Context Response

`GET /projects/{id}/context` should not return raw database rows only. It should return a compact structure optimized for agent consumption.

Suggested sections:

- `project_summary`
- `open_tasks`
- `recent_decisions`
- `known_risks`
- `doc_status_flags`
- `relevant_artifacts`
- `recent_activity`

## Codex Integration

Phase 1 should assume one coding agent only: `Codex`.

Codex should use Orchidea in three moments:

- before work: request context
- during work: store discoveries and decisions
- after work: store summary and next tasks

No automatic agent selection is needed in v0.

## n8n Integration

Phase 1 should support one external action mechanism only: `webhook dispatch`.

Use cases may include:

- create follow-up items
- send summaries
- trigger audits
- sync project notes
- request external processing

### Webhook Requirements

- explicit target URL or named integration
- authenticated requests
- idempotency key
- correlation ID
- execution persistence
- retry policy later, not required in v0

## End-to-End Flow

### Session Resume Flow

1. Codex starts a new session for the ecommerce project.
2. Codex requests `GET /projects/{id}/context`.
3. Orchidea returns current summary, tasks, decisions, risks, and artifacts.
4. Codex starts work with this context.

### Session Capture Flow

1. Codex discovers facts or makes decisions.
2. Codex sends typed memory records to `/memories`.
3. Codex creates or updates tasks through `/tasks`.
4. At the end, Codex stores a session summary.

### Delegation Flow

1. Codex identifies an external action worth automating.
2. Orchidea sends a request to `/dispatch/webhook`.
3. Orchidea records the execution request.
4. n8n executes the workflow.
5. Orchidea stores the result or failure.

## Non-Goals

These are explicitly out of scope for v0:

- full autonomous agent orchestration
- agent-to-agent negotiation
- generic marketplace for tools
- support for every provider
- enterprise-grade auth
- complex workflow engine inside Orchidea

## Design Principles

- `Project-first`: memory is organized by project, not by chat thread.
- `Typed memory over raw text`: every important record should have intent and structure.
- `Local-first`: keep the source of truth in local infrastructure where possible.
- `Simple integration surface`: prefer HTTP and webhooks before introducing more protocols.
- `Traceability`: external actions must be inspectable after execution.
- `Progressive complexity`: add MCP, more agents, or routing only when the pilot proves value.

## Risks

### 1. Over-collecting low-value memory

If every message becomes memory, retrieval quality will collapse.

Mitigation:

- typed records
- importance field
- compact summaries
- retention rules later

### 2. Treating vector search as the whole solution

Embeddings alone will not tell the system what matters operationally.

Mitigation:

- explicit task and decision models
- synthesized project context

### 3. Building abstractions too early

Supporting multiple agents now would create accidental complexity.

Mitigation:

- Codex only in phase 1

### 4. Weak trust in stored knowledge

If old or incorrect records are not marked, the system becomes misleading.

Mitigation:

- `doc_status`
- memory provenance
- timestamps
- later review or supersession rules

## Implementation Plan

### Phase 1: Foundation

- initialize repository
- create API service
- create PostgreSQL schema
- add pgvector support
- implement project, session, memory, task, and execution models

### Phase 2: Retrieval

- store embeddings for selected memory types
- implement `/search`
- implement `/projects/{id}/context`
- rank and synthesize useful context

### Phase 3: Codex Workflow

- define a minimal client flow for Codex
- support session start, session writeback, and session close

### Phase 4: n8n Delegation

- implement webhook dispatch
- persist execution traces
- validate at least one real automation

### Phase 5: Hardening

- improve ranking
- add stale-memory handling
- add project map generation
- decide if MCP is justified

## Acceptance Criteria for v0

The first version is acceptable if it can:

- create one workspace and one ecommerce project
- start and close sessions
- persist typed memory records
- persist and list tasks
- return useful context for session resume
- perform semantic search scoped to the project
- dispatch one n8n webhook with execution tracking

## Open Questions

These questions should be resolved after the initial foundation is built, not before:

- which embedding model will be used locally or remotely
- whether summaries are written manually, automatically, or both
- whether project maps are inferred from codebase scans or authored incrementally
- whether MCP is needed after the HTTP workflow stabilizes
- whether stale records need supersession semantics in v1

## Immediate Next Step

Build the repository around the smallest useful slice:

- one API service
- one PostgreSQL database with pgvector
- one ecommerce project record
- one context endpoint
- one webhook dispatch endpoint

Everything else should be judged by whether it improves the pilot defined in this RFC.
