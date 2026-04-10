import type { FastifyPluginAsync } from "fastify";

import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db/client.js";
import { projects, workspaces } from "../db/schema.js";
import { ApiError } from "../lib/api-error.js";

const createProjectSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1),
  slug: z.string().trim().min(1).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(1).optional()
});

export const projectRoutes: FastifyPluginAsync = async (app) => {
  app.post("/projects", async (request, reply) => {
    const body = createProjectSchema.parse(request.body);

    const [workspace] = await db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.id, body.workspaceId))
      .limit(1);

    if (!workspace) {
      throw new ApiError(404, "workspace_not_found", "The requested workspace does not exist.", {
        workspaceId: body.workspaceId
      });
    }

    const [existingProject] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.workspaceId, body.workspaceId), eq(projects.slug, body.slug)))
      .limit(1);

    if (existingProject) {
      throw new ApiError(409, "project_conflict", "A project with this slug already exists in the workspace.", {
        workspaceId: body.workspaceId,
        slug: body.slug
      });
    }

    const [project] = await db
      .insert(projects)
      .values({
        workspaceId: body.workspaceId,
        name: body.name,
        slug: body.slug,
        description: body.description
      })
      .returning();

    return reply.status(201).send(project);
  });
};
