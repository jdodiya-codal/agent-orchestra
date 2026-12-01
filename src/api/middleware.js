import { logger } from '../utils/logger.js';
import { formatErrorResponse, AppError } from '../utils/errors.js';

/**
 * Handles CORS headers and OPTIONS preflight requests.
 */
export function corsMiddleware(req, res, next) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  next();
}

/**
 * Structured request logger middleware.
 */
export function requestLogger(req, res, next) {
  const start = Date.now();
  const { method, url } = req;

  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${method} ${url} ${res.statusCode} - ${duration}ms`);
  });

  next();
}

/**
 * Parses JSON request bodies with payload size limits (1MB).
 */
export function jsonBodyParser(req, res, next) {
  const contentType = req.headers['content-type'] || '';

  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    req.body = {};
    return next();
  }

  if (!contentType.includes('application/json')) {
    req.body = {};
    return next();
  }

  const chunks = [];
  let size = 0;
  const MAX_SIZE = 1024 * 1024; // 1MB

  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > MAX_SIZE) {
      req.destroy(new AppError('Payload Too Large: request body exceeds 1MB limit', 413));
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (chunks.length === 0) {
      req.body = {};
      return next();
    }

    try {
      const raw = Buffer.concat(chunks).toString('utf8');
      req.body = JSON.parse(raw);
      next();
    } catch {
      next(new AppError('Bad Request: Invalid JSON body', 400));
    }
  });

  req.on('error', (err) => {
    next(err);
  });
}

/**
 * Central JSON response helper.
 */
export function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data, null, 2));
}

/**
 * Central HTTP error handling middleware.
 */
export function errorHandler(err, req, res) {
  const formatted = formatErrorResponse(err);
  logger.error(`API Error on ${req.method} ${req.url}: ${formatted.error.message}`, formatted.error);
  sendJSON(res, formatted.error.statusCode, formatted);
}
