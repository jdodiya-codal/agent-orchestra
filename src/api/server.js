import http from 'node:http';
import { corsMiddleware, requestLogger, jsonBodyParser, errorHandler } from './middleware.js';
import { handleRoutes } from './routes.js';
import { logger } from '../utils/logger.js';

/**
 * Creates the HTTP application request listener with middleware chain.
 *
 * @returns {http.Server}
 */
export function createServer() {
  const server = http.createServer((req, res) => {
    // Middleware Pipeline Execution
    corsMiddleware(req, res, () => {
      requestLogger(req, res, () => {
        jsonBodyParser(req, res, (parseErr) => {
          if (parseErr) {
            return errorHandler(parseErr, req, res);
          }

          // Execute route dispatcher
          handleRoutes(req, res).catch((routeErr) => {
            errorHandler(routeErr, req, res);
          });
        });
      });
    });
  });

  return server;
}

/**
 * Starts the REST API server on specified port with graceful shutdown.
 *
 * @param {number} [port=3000]
 * @returns {Promise<http.Server>}
 */
export async function startServer(port = parseInt(process.env.PORT || '3000', 10)) {
  const server = createServer();

  return new Promise((resolve) => {
    server.listen(port, () => {
      logger.info(`🌐 Agent Orchestra REST API listening on http://localhost:${port}`);
      logger.info(`   Routes available:`);
      logger.info(`   - GET  /health`);
      logger.info(`   - POST /api/context`);
      logger.info(`   - POST /api/analyze`);
      logger.info(`   - POST /api/execute`);

      // Graceful shutdown handling
      const shutdown = (signal) => {
        logger.info(`Received ${signal}. Shutting down HTTP server gracefully...`);
        server.close(() => {
          logger.info('HTTP server closed cleanly.');
          process.exit(0);
        });

        // Force shutdown if hung after 5 seconds
        setTimeout(() => {
          logger.error('Forced shutdown after timeout.');
          process.exit(1);
        }, 5000).unref();
      };

      process.on('SIGINT', () => shutdown('SIGINT'));
      process.on('SIGTERM', () => shutdown('SIGTERM'));

      resolve(server);
    });
  });
}
