import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { config } from "../lib/config.js";
import { schema } from "./schema.js";

// A single shared pool is enough for the first API process.
const pool = new Pool({
  connectionString: config.databaseUrl
});

export const db = drizzle(pool, { schema });

export async function closeDatabaseConnection() {
  await pool.end();
}
