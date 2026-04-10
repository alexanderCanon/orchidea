import type { FastifyRequest } from "fastify";

import { config } from "./config.js";
import { ApiError } from "./api-error.js";

export function verifyApiKey(request: FastifyRequest) {
  const authorizationHeader = request.headers.authorization;
  const expectedAuthorizationHeader = `Bearer ${config.apiKey}`;

  if (authorizationHeader !== expectedAuthorizationHeader) {
    throw new ApiError(401, "unauthorized", "A valid API key is required.");
  }
}

