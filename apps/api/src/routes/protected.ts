import type { FastifyPluginAsync } from "fastify";

import { verifyApiKey } from "../lib/auth.js";
import { projectRoutes } from "./projects.js";
import { sessionRoutes } from "./sessions.js";
import { workspaceRoutes } from "./workspaces.js";

export const protectedRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", async (request) => {
    verifyApiKey(request);
  });

  app.register(workspaceRoutes);
  app.register(projectRoutes);
  app.register(sessionRoutes);
};

