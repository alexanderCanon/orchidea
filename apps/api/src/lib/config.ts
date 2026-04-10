import "dotenv/config";

import { z } from "zod";

// Environment values arrive as strings, so booleans need explicit normalization.
const booleanSchema = z.preprocess((value) => {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    return value.toLowerCase() === "true";
  }

  return value;
}, z.boolean());

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().min(1).default("0.0.0.0"),
  DATABASE_URL: z.string().url().default("postgres://postgres:postgres@localhost:5432/orchidea"),
  ORCHIDEA_API_KEY: z.string().min(1).default("change-me"),
  ORCHIDEA_WEBHOOK_SECRET: z.string().min(1).default("change-me"),
  ALLOW_INSECURE_LOCAL_WEBHOOKS: booleanSchema.default(true),
  EMBEDDING_PROVIDER: z.string().min(1).default("openai-compatible"),
  EMBEDDING_API_URL: z.string().url().default("http://localhost:1234/v1/embeddings"),
  EMBEDDING_API_KEY: z.string().min(1).default("change-me"),
  EMBEDDING_MODEL: z.string().min(1).default("text-embedding-3-small")
});

// Parse once at startup so configuration failures are immediate and explicit.
const environment = environmentSchema.parse(process.env);

export const config = {
  nodeEnv: environment.NODE_ENV,
  port: environment.PORT,
  host: environment.HOST,
  databaseUrl: environment.DATABASE_URL,
  apiKey: environment.ORCHIDEA_API_KEY,
  webhookSecret: environment.ORCHIDEA_WEBHOOK_SECRET,
  allowInsecureLocalWebhooks: environment.ALLOW_INSECURE_LOCAL_WEBHOOKS,
  embeddingProvider: environment.EMBEDDING_PROVIDER,
  embeddingApiUrl: environment.EMBEDDING_API_URL,
  embeddingApiKey: environment.EMBEDDING_API_KEY,
  embeddingModel: environment.EMBEDDING_MODEL
} as const;
