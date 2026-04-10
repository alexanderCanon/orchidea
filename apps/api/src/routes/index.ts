import type { FastifyInstance } from "fastify";

import { healthRoute } from "./health.js";
import { protectedRoutes } from "./protected.js";

export function registerRoutes(app: FastifyInstance) {
  app.register(healthRoute, { prefix: "/v1" });
  app.register(protectedRoutes, { prefix: "/v1" });
}
