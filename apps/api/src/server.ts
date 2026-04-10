import { buildApp } from "./app.js";
import { config } from "./lib/config.js";

async function startServer() {
  const app = buildApp();

  try {
    await app.listen({
      host: config.host,
      port: config.port
    });

    app.log.info(
      {
        host: config.host,
        port: config.port
      },
      "Orchidea API is running."
    );
  } catch (error) {
    app.log.error(error, "Failed to start Orchidea API.");
    process.exit(1);
  }
}

void startServer();

