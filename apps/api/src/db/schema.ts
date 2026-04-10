import { sql } from "drizzle-orm";
import {
  check,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid
} from "drizzle-orm/pg-core";

// Drizzle does not ship first-class pgvector support yet, so v0 models the
// vector column through a small custom type wrapper.
const vector = customType<{
  data: number[];
  driverData: string;
  config: { dimensions: number };
}>({
  dataType(config) {
    if (!config) {
      throw new Error("Vector dimensions are required.");
    }

    return `vector(${config.dimensions})`;
  },
  toDriver(value) {
    return `[${value.join(",")}]`;
  }
});

export const agentNameEnum = pgEnum("agent_name", ["codex"]);

export const sessionStatusEnum = pgEnum("session_status", ["active", "closed", "failed"]);

export const memoryTypeEnum = pgEnum("memory_type", [
  "fact",
  "decision",
  "task",
  "summary",
  "artifact",
  "doc_status",
  "project_map"
]);

export const taskStatusEnum = pgEnum("task_status", ["open", "in_progress", "blocked", "done", "canceled"]);

export const executionTypeEnum = pgEnum("execution_type", ["webhook"]);

export const executionStatusEnum = pgEnum("execution_status", ["pending", "succeeded", "failed"]);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  rootPath: text("root_path").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => ({
    workspaceSlugUnique: unique("projects_workspace_slug_unique").on(table.workspaceId, table.slug),
    workspaceIndex: index("idx_projects_workspace_id").on(table.workspaceId)
  })
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    agent: agentNameEnum("agent").notNull().default("codex"),
    title: text("title"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    status: sessionStatusEnum("status").notNull().default("active")
  },
  (table) => ({
    projectIndex: index("idx_sessions_project_id").on(table.projectId),
    statusIndex: index("idx_sessions_status").on(table.status)
  })
);

export const memories = pgTable(
  "memories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    type: memoryTypeEnum("type").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    summary: text("summary"),
    source: text("source").notNull().default("codex"),
    importance: smallint("importance").notNull().default(3),
    confidence: numeric("confidence", { precision: 3, scale: 2 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    embedding: vector("embedding", { dimensions: 1536 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => ({
    projectIndex: index("idx_memories_project_id").on(table.projectId),
    typeIndex: index("idx_memories_type").on(table.type),
    createdAtIndex: index("idx_memories_created_at").on(table.createdAt),
    importanceCheck: check("memories_importance_check", sql`${table.importance} BETWEEN 1 AND 5`)
  })
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    status: taskStatusEnum("status").notNull().default("open"),
    priority: smallint("priority").notNull().default(3),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => ({
    projectIndex: index("idx_tasks_project_id").on(table.projectId),
    statusIndex: index("idx_tasks_status").on(table.status),
    priorityCheck: check("tasks_priority_check", sql`${table.priority} BETWEEN 1 AND 5`)
  })
);

export const artifacts = pgTable("artifacts", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
  kind: text("kind").notNull(),
  uri: text("uri").notNull(),
  label: text("label").notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

export const executions = pgTable(
  "executions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    type: executionTypeEnum("type").notNull().default("webhook"),
    target: text("target").notNull(),
    workflowKey: text("workflow_key").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    correlationId: text("correlation_id").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: executionStatusEnum("status").notNull().default("pending"),
    responseStatus: integer("response_status"),
    responseBody: jsonb("response_body").$type<Record<string, unknown> | null>(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true })
  },
  (table) => ({
    projectIndex: index("idx_executions_project_id").on(table.projectId),
    createdAtIndex: index("idx_executions_created_at").on(table.createdAt)
  })
);

export const schema = {
  workspaces,
  projects,
  sessions,
  memories,
  tasks,
  artifacts,
  executions
};
