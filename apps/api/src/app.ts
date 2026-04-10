import Fastify from "fastify";
import { ZodError } from "zod";

import { closeDatabaseConnection } from "./db/client.js";
import { ApiError } from "./lib/api-error.js";
import { config } from "./lib/config.js";
import { registerRoutes } from "./routes/index.js";

export function buildApp() {
  const app = Fastify({
    logger: {
      level: config.nodeEnv === "development" ? "debug" : "info"
    }
  });

  app.addHook("onClose", async () => {
    await closeDatabaseConnection();
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: "validation_error",
          message: "Request data is invalid.",
          details: {
            issues: error.issues
          }
        }
      });
    }

    if (error instanceof ApiError) {
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details
        }
      });
    }

    app.log.error(error);

    return reply.status(500).send({
      error: {
        code: "internal_error",
        message: "An unexpected error occurred."
      }
    });
  });

  registerRoutes(app);

  return app;
}
