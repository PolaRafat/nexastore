// Loads .env in development. In production the platform supplies real
// environment variables and this is a no-op.
import 'dotenv/config';
import { loadConfig, ConfigError } from './config/env.js';
import { buildApp } from './app.js';

function start(): void {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    // A bad configuration must stop the process before it serves one request.
    const message = error instanceof ConfigError ? error.message : String(error);
    console.error(`Cannot start NexaStore API:\n${message}`);
    process.exit(1);
  }

  const { app, prisma, logger } = buildApp(config);

  const server = app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, 'NexaStore API listening');
  });

  let shuttingDown = false;

  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');

    // Stop accepting connections, let in-flight requests finish, then close the
    // pool. Without this, a deploy can cut a request in half mid-write.
    const forceExit = setTimeout(() => {
      logger.error('shutdown took too long, exiting');
      process.exit(1);
    }, 10_000);
    forceExit.unref();

    server.close(async () => {
      await prisma.$disconnect();
      logger.info('shutdown complete');
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'unhandled promise rejection');
    void shutdown('unhandledRejection');
  });

  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'uncaught exception');
    void shutdown('uncaughtException');
  });
}

start();
