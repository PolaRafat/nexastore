import { createRequire } from 'node:module';
import { pino, type Logger, type LoggerOptions } from 'pino';
import type { Config } from '../config/env.js';

const require = createRequire(import.meta.url);

/**
 * pino-pretty is a development-only dependency. If a production install does
 * not include it, the API must still start, so the transport is only used when
 * the package is actually resolvable.
 */
function prettyTransport(): LoggerOptions['transport'] {
  try {
    require.resolve('pino-pretty');
    return {
      target: 'pino-pretty',
      options: { translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,service,env' },
    };
  } catch {
    return undefined;
  }
}

/** Structured logs. Human-readable in development, one JSON object per line in production. */
export function createLogger(config: Config): Logger {
  return pino({
    level: config.logLevel,
    base: { service: 'nexastore-api', env: config.nodeEnv },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        'password',
        '*.password',
        '*.passwordHash',
      ],
      remove: true,
    },
    transport: config.nodeEnv === 'development' ? prettyTransport() : undefined,
  });
}
