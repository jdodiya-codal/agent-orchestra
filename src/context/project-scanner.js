import fs from 'node:fs/promises';
import path from 'node:path';
import { IGNORED_DIRECTORIES, isSafeFile } from './security-filter.js';

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg', '.webp',
  '.pdf', '.zip', '.tar', '.gz', '.rar', '.7z',
  '.mp3', '.mp4', '.wav', '.mov', '.avi',
  '.woff', '.woff2', '.ttf', '.eot',
  '.exe', '.bin', '.so', '.dylib', '.dll', '.class'
]);

/**
 * Parses simple .gitignore patterns.
 * @param {string} gitignoreContent
 * @returns {Array<string>}
 */
function parseGitignore(gitignoreContent) {
  if (!gitignoreContent) return [];
  return gitignoreContent
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((pattern) => pattern.replace(/^\//, '').replace(/\/$/, ''));
}

/**
 * Checks if a path matches ignored directories or gitignore patterns.
 */
function shouldIgnore(name, relativePath, gitignoreRules) {
  if (IGNORED_DIRECTORIES.has(name)) {
    return true;
  }
  if (!isSafeFile(relativePath)) {
    return true;
  }
  const ext = path.extname(name).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) {
    return true;
  }

  for (const rule of gitignoreRules) {
    if (relativePath === rule || relativePath.startsWith(rule + '/') || name === rule) {
      return true;
    }
  }

  return false;
}

/**
 * Scans a project directory and produces a concise overview of the structure and dependencies.
 *
 * @param {string} projectRoot
 * @param {Object} [options]
 * @param {number} [options.maxFiles=300]
 * @param {number} [options.maxDepth=6]
 */
export async function scanProject(projectRoot, options = {}) {
  const maxFiles = options.maxFiles || 300;
  const maxDepth = options.maxDepth || 6;
  const resolvedRoot = path.resolve(projectRoot);

  // Check if directory exists
  try {
    const stats = await fs.stat(resolvedRoot);
    if (!stats.isDirectory()) {
      throw new Error(`Path is not a directory: ${projectRoot}`);
    }
  } catch (err) {
    throw new Error(`Project directory could not be opened: ${err.message}`);
  }

  // Read .gitignore if present
  let gitignoreRules = [];
  try {
    const gitignorePath = path.join(resolvedRoot, '.gitignore');
    const content = await fs.readFile(gitignorePath, 'utf8');
    gitignoreRules = parseGitignore(content);
  } catch {
    // No .gitignore, continue
  }

  const files = [];
  let fileCount = 0;

  async function walk(dir, currentDepth) {
    if (currentDepth > maxDepth || fileCount >= maxFiles) return;

    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (fileCount >= maxFiles) break;

      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(resolvedRoot, fullPath);

      if (shouldIgnore(entry.name, relativePath, gitignoreRules)) {
        continue;
      }

      if (entry.isDirectory()) {
        await walk(fullPath, currentDepth + 1);
      } else if (entry.isFile()) {
        files.push(relativePath);
        fileCount++;
      }
    }
  }

  await walk(resolvedRoot, 1);

  // Read package.json metadata if available
  let packageInfo = null;
  try {
    const pkgPath = path.join(resolvedRoot, 'package.json');
    const pkgRaw = await fs.readFile(pkgPath, 'utf8');
    const pkg = JSON.parse(pkgRaw);
    packageInfo = {
      name: pkg.name || 'unnamed',
      version: pkg.version || '0.0.0',
      type: pkg.type || 'commonjs',
      scripts: pkg.scripts || {},
      dependencies: Object.keys(pkg.dependencies || {}),
      devDependencies: Object.keys(pkg.devDependencies || {}),
    };
  } catch {
    // Not a Node.js project or no package.json
  }

  return {
    projectRoot: resolvedRoot,
    packageInfo,
    files,
    totalFilesScanned: fileCount,
    hasMore: fileCount >= maxFiles,
  };
}
