import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

/**
 * Checks if a project folder is a valid Git repository.
 * @param {string} projectRoot
 * @returns {Promise<boolean>}
 */
export async function isGitRepository(projectRoot) {
  try {
    await execAsync('git rev-parse --is-inside-work-tree', { cwd: projectRoot });
    return true;
  } catch {
    return false;
  }
}

/**
 * Gets the current short Git status (modified, untracked, deleted files).
 * @param {string} projectRoot
 * @returns {Promise<string>}
 */
export async function getGitStatus(projectRoot) {
  const isRepo = await isGitRepository(projectRoot);
  if (!isRepo) {
    return 'Not a Git repository.';
  }

  try {
    const { stdout } = await execAsync('git status --short', { cwd: projectRoot });
    return stdout.trim() || 'Working directory clean. No changes detected.';
  } catch (err) {
    return `Error reading git status: ${err.message}`;
  }
}

/**
 * Gets unstaged and staged Git diffs.
 * @param {string} projectRoot
 * @returns {Promise<string>}
 */
export async function getGitDiff(projectRoot) {
  const isRepo = await isGitRepository(projectRoot);
  if (!isRepo) {
    return 'Not a Git repository.';
  }

  try {
    const unstaged = await execAsync('git diff', { cwd: projectRoot });
    const staged = await execAsync('git diff --cached', { cwd: projectRoot });

    const diffOutput = [
      unstaged.stdout ? `--- Unstaged Changes ---\n${unstaged.stdout}` : '',
      staged.stdout ? `--- Staged Changes ---\n${staged.stdout}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    return diffOutput || 'No changes to show.';
  } catch (err) {
    return `Error generating git diff: ${err.message}`;
  }
}
