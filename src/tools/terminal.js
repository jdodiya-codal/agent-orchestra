import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

const DANGEROUS_PATTERNS = [
  /\brm\s+(-rf?|-fr?)\s+[/~]/i, // rm -rf on root or home
  /\bsudo\b/i,
  /\bcurl\b.*\|\s*(ba)?sh/i,
  /\bwget\b.*\|\s*(ba)?sh/i,
  /\bgit\s+(push|commit|reset\s+--hard)\b/i, // block unprompted git state mutations
  /\bshutdown\b/i,
  /\breboot\b/i,
  /\bmkfs\b/i,
  /\bdd\b/i,
];

/**
 * Validates whether a command is safe to execute.
 * @param {string} command
 * @throws {Error} if dangerous command is detected
 */
export function assertSafeCommand(command) {
  if (!command || typeof command !== 'string') {
    throw new Error('Command must be a non-empty string');
  }

  for (const pattern of DANGEROUS_PATTERNS) {
    if (pattern.test(command)) {
      throw new Error(`Execution blocked: Command matches restricted or unsafe pattern: "${command}"`);
    }
  }
}

/**
 * Executes a terminal command within the project directory with safety guardrails.
 *
 * @param {string} projectRoot
 * @param {string} command
 * @param {Object} [options]
 * @param {number} [options.timeout=60000] Timeout in milliseconds
 * @returns {Promise<{ exitCode: number, stdout: string, stderr: string, durationMs: number }>}
 */
export async function runCommand(projectRoot, command, options = {}) {
  assertSafeCommand(command);

  const timeout = options.timeout || 60000;
  const startTime = Date.now();

  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd: projectRoot,
      timeout,
      maxBuffer: 10 * 1024 * 1024, // 10MB
      env: { ...process.env, CI: 'true' }, // Force non-interactive in CI/test runners
    });

    return {
      exitCode: 0,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      durationMs: Date.now() - startTime,
    };
  } catch (err) {
    return {
      exitCode: typeof err.code === 'number' ? err.code : 1,
      stdout: (err.stdout || '').trim(),
      stderr: (err.stderr || err.message || '').trim(),
      durationMs: Date.now() - startTime,
    };
  }
}
