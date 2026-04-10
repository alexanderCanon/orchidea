import type { FastifyPluginAsync } from "fastify";

import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db/client.js";
import { memories, projects, sessions } from "../db/schema.js";
import { ApiError } from "../lib/api-error.js";

const createSessionSchema = z.object({
  projectId: z.string().uuid(),
  agent: z.literal("codex").default("codex"),
  title: z.string().trim().min(1).optional()
});

const closeSessionSchema = z.object({
  finalSummary: z
    .object({
      title: z.string().trim().min(1),
      content: z.string().trim().min(1),
      importance: z.number().int().min(1).max(5).default(3)
    })
    .optional()
});

export const sessionRoutes: FastifyPluginAsync = async (app) => {
  app.post("/sessions", async (request, reply) => {
    const body = createSessionSchema.parse(request.body);

    const [project] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, body.projectId)).limit(1);

    if (!project) {
      throw new ApiError(404, "project_not_found", "The requested project does not exist.", {
        projectId: body.projectId
      });
    }

    const [session] = await db
      .insert(sessions)
      .values({
        projectId: body.projectId,
        agent: body.agent,
        title: body.title
      })
      .returning();

    return reply.status(201).send(session);
  });

  app.post("/sessions/:sessionId/close", async (request) => {
    const params = z.object({ sessionId: z.string().uuid() }).parse(request.params);
    const body = closeSessionSchema.parse(request.body ?? {});

    const [session] = await db.select().from(sessions).where(eq(sessions.id, params.sessionId)).limit(1);

    if (!session) {
      throw new ApiError(404, "session_not_found", "The requested session does not exist.", {
        sessionId: params.sessionId
      });
    }

    if (session.status !== "active") {
      throw new ApiError(409, "session_not_active", "Only active sessions can be closed.", {
        sessionId: params.sessionId,
        status: session.status
      });
    }

    const closedSession = await db.transaction(async (tx) => {
      const [updatedSession] = await tx
        .update(sessions)
        .set({
          status: "closed",
          endedAt: new Date()
        })
        .where(and(eq(sessions.id, params.sessionId), eq(sessions.status, "active")))
        .returning();

      if (!updatedSession) {
        throw new ApiError(409, "session_close_conflict", "The session could not be closed due to a concurrent update.", {
          sessionId: params.sessionId
        });
      }

      if (body.finalSummary) {
        await tx.insert(memories).values({
          projectId: session.projectId,
          sessionId: session.id,
          type: "summary",
          title: body.finalSummary.title,
          content: body.finalSummary.content,
          summary: body.finalSummary.content,
          source: "codex",
          importance: body.finalSummary.importance
        });
      }

      return updatedSession;
    });

    return closedSession;
  });
};
