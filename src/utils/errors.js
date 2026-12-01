/**
 * Application-specific error class with HTTP status code and contextual metadata.
 */
export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} [statusCode=500]
   * @param {Object} [meta=null]
   */
  constructor(message, statusCode = 500, meta = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.meta = meta;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Formats any caught error into a standardized JSON response object.
 *
 * @param {Error | AppError | any} err
 * @returns {{ error: { message: string, code: string, statusCode: number, meta?: any } }}
 */
export function formatErrorResponse(err) {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'An unexpected error occurred';
  const code = err.name || 'InternalError';

  return {
    error: {
      message,
      code,
      statusCode,
      ...(err.meta ? { meta: err.meta } : {}),
    },
  };
}
