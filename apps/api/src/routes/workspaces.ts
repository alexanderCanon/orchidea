import type { FastifyPluginAsync } from "fastify";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db/client.js";
import { workspaces } from "../db/schema.js";
import { ApiError } from "../lib/api-error.js";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1),
  rootPath: z.string().trim().min(1)
});

export const workspaceRoutes: FastifyPluginAsync = async (app) => {
  app.post("/workspaces", async (request, reply) => {
    const body = createWorkspaceSchema.parse(request.body);

    const [existingWorkspace] = await db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.rootPath, body.rootPath))
      .limit(1);

    if (existingWorkspace) {
      throw new ApiError(409, "workspace_conflict", "A workspace already exists for this root path.", {
        rootPath: body.rootPath
      });
    }

    const [workspace] = await db
      .insert(workspaces)
      .values({
        name: body.name,
        rootPath: body.rootPath
      })
      .returning();

    return reply.status(201).send(workspace);
  });
};
