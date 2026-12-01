import path from 'node:path';

/**
 * List of sensitive file name patterns that must NEVER be read or sent to an LLM.
 */
export const SENSITIVE_FILE_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.pem$/i,
  /\.key$/i,
  /^id_rsa/i,
  /^id_ed25519/i,
  /credentials\.json$/i,
  /service-account.*\.json$/i,
  /\.npmrc$/i,
  /\.netrc$/i,
  /passwd$/i,
  /shadow$/i,
];

/**
 * Common directories to strictly ignore when scanning projects.
 */
export const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.next',
  '.nuxt',
  'dist',
  'build',
  'out',
  'coverage',
  '.turbo',
  '.cache',
  '.vercel',
  '.idea',
  '.vscode',
]);

/**
 * Sensitive content patterns to redact before sending to LLMs.
 */
const SENSITIVE_CONTENT_REGEXES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /(?:api[_-]?key|secret|token|password|auth[_-]?key|groq[_-]?api[_-]?key)\s*[:=]\s*["']?([a-zA-Z0-9_\-.~]{8,})["']?/gi,
  /ghp_[a-zA-Z0-9]{36}/g,
  /gsk_[a-zA-Z0-9]{32,}/g, // Groq API key format
  /sk-[a-zA-Z0-9]{32,}/g,  // OpenAI API key format
  /xox[baprs]-[a-zA-Z0-9]{10,}/g, // Slack token
];

/**
 * Validates whether a file is safe to read or expose.
 * @param {string} relativeFilePath
 * @returns {boolean} True if safe, false if sensitive.
 */
export function isSafeFile(relativeFilePath) {
  const baseName = path.basename(relativeFilePath);

  // Template / example environment files are safe to read
  if (baseName === '.env.example' || baseName === '.env.sample' || baseName === '.env.template') {
    return true;
  }

  for (const pattern of SENSITIVE_FILE_PATTERNS) {
    if (pattern.test(baseName)) {
      return false;
    }
  }
  return true;
}

/**
 * Ensures a file path stays within the project root directory.
 * @param {string} projectRoot
 * @param {string} targetPath
 * @returns {string} Absolute normalized path
 * @throws {Error} if path escapes project root
 */
export function assertSafePath(projectRoot, targetPath) {
  const resolvedRoot = path.resolve(projectRoot);
  const resolvedTarget = path.resolve(projectRoot, targetPath);

  if (!resolvedTarget.startsWith(resolvedRoot)) {
    throw new Error(`Security violation: Access denied to path outside project root: "${targetPath}"`);
  }

  const relative = path.relative(resolvedRoot, resolvedTarget);
  if (!isSafeFile(relative)) {
    throw new Error(`Security violation: File "${relative}" is protected and cannot be accessed.`);
  }

  return resolvedTarget;
}

/**
 * Redacts potential secrets, keys, or tokens from text before sending to LLM.
 * @param {string} text
 * @returns {string} Sanitized text
 */
export function sanitizeContent(text) {
  if (!text || typeof text !== 'string') return text;

  let sanitized = text;
  for (const regex of SENSITIVE_CONTENT_REGEXES) {
    sanitized = sanitized.replace(regex, (match) => {
      // Keep key label, redact value
      if (match.includes(':') || match.includes('=')) {
        const delimiter = match.includes(':') ? ':' : '=';
        const [label] = match.split(delimiter);
        return `${label}${delimiter} "[REDACTED_SECRET]"`;
      }
      return '[REDACTED_SECRET]';
    });
  }

  return sanitized;
}
