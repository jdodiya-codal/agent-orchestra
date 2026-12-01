import fs from 'node:fs/promises';
import path from 'node:path';
import { assertSafePath, sanitizeContent } from '../context/security-filter.js';
import { scanProject } from '../context/project-scanner.js';

/**
 * Reads a project file securely.
 *
 * @param {string} projectRoot
 * @param {string} relativeFilePath
 * @param {Object} [options]
 * @param {boolean} [options.withLineNumbers=false]
 * @returns {Promise<string>}
 */
export async function readFile(projectRoot, relativeFilePath, options = {}) {
  const absolutePath = assertSafePath(projectRoot, relativeFilePath);

  try {
    const rawContent = await fs.readFile(absolutePath, 'utf8');
    const sanitized = sanitizeContent(rawContent);
    let lines = sanitized.split('\n');

    const start = typeof options.lineStart === 'number' && options.lineStart > 0 ? options.lineStart : 1;
    const end = typeof options.lineEnd === 'number' && options.lineEnd >= start ? options.lineEnd : lines.length;

    lines = lines.slice(start - 1, end);

    if (options.withLineNumbers) {
      return lines
        .map((line, idx) => `${String(start + idx).padStart(4, ' ')} | ${line}`)
        .join('\n');
    }

    return lines.join('\n');
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new Error(`File not found: ${relativeFilePath}`);
    }
    throw err;
  }
}

/**
 * Lists files and directories within a given project folder.
 *
 * @param {string} projectRoot
 * @param {string} [subDirectory='']
 * @returns {Promise<Array<{ name: string, isDirectory: boolean }>>}
 */
export async function listDirectory(projectRoot, subDirectory = '') {
  const targetDir = assertSafePath(projectRoot, subDirectory);
  const entries = await fs.readdir(targetDir, { withFileTypes: true });

  return entries
    .filter((entry) => !entry.name.startsWith('.') || entry.name === '.env.example')
    .map((entry) => ({
      name: entry.name,
      isDirectory: entry.isDirectory(),
    }));
}

/**
 * Searches across project files for a query string or regex pattern.
 *
 * @param {string} projectRoot
 * @param {string} query
 * @param {Object} [options]
 * @param {number} [options.maxResults=20]
 * @returns {Promise<Array<{ file: string, line: number, content: string }>>}
 */
export async function searchCode(projectRoot, query, options = {}) {
  const maxResults = options.maxResults || 20;
  const scan = await scanProject(projectRoot, { maxFiles: 200 });
  const results = [];
  const lowerQuery = query.toLowerCase();

  for (const relativePath of scan.files) {
    if (results.length >= maxResults) break;

    try {
      const content = await readFile(projectRoot, relativePath);
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(lowerQuery)) {
          results.push({
            file: relativePath,
            line: i + 1,
            content: lines[i].trim(),
          });
          if (results.length >= maxResults) break;
        }
      }
    } catch {
      // Ignore read errors during bulk search
    }
  }

  return results;
}

/**
 * Writes or updates a file inside the project securely.
 * Creates parent directories if they do not exist.
 *
 * @param {string} projectRoot
 * @param {string} relativeFilePath
 * @param {string} content
 * @returns {Promise<{ path: string, bytesWritten: number }>}
 */
export async function writeFile(projectRoot, relativeFilePath, content) {
  const absolutePath = assertSafePath(projectRoot, relativeFilePath);
  const dir = path.dirname(absolutePath);

  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(absolutePath, content, 'utf8');

  return {
    path: relativeFilePath,
    bytesWritten: Buffer.byteLength(content, 'utf8'),
  };
}

/**
 * Deletes a file inside the project securely.
 *
 * @param {string} projectRoot
 * @param {string} relativeFilePath
 * @returns {Promise<{ path: string, deleted: boolean }>}
 */
export async function deleteFile(projectRoot, relativeFilePath) {
  const absolutePath = assertSafePath(projectRoot, relativeFilePath);
  await fs.unlink(absolutePath);
  return { path: relativeFilePath, deleted: true };
}
