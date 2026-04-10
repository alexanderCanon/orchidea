import type { FastifyPluginAsync } from "fastify";

import { config } from "../lib/config.js";

export const healthRoute: FastifyPluginAsync = async (app) => {
  // Keep the health endpoint dependency-free so the service can report liveness
  // even when database or downstream integrations are unavailable.
  app.get("/health", async () => {
    return {
      status: "ok",
      service: "orchidea-api",
      environment: config.nodeEnv,
      timestamp: new Date().toISOString()
    };
  });
};
