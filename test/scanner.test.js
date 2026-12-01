import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { scanProject } from '../src/context/project-scanner.js';

describe('Project Scanner', () => {
  it('should scan the current workspace directory and parse package.json', async () => {
    const currentDir = process.cwd();
    const scan = await scanProject(currentDir);

    assert.ok(scan.files.length > 0);
    assert.ok(scan.files.includes('package.json'));
    assert.ok(scan.files.includes('src/index.js'));

    // Verify ignored directories are not in scanned files
    for (const f of scan.files) {
      assert.ok(!f.startsWith('node_modules/'), `node_modules should not be included: ${f}`);
      assert.ok(!f.startsWith('.git/'), `.git should not be included: ${f}`);
    }

    assert.equal(scan.packageInfo?.name, 'agent-orchestra');
    assert.ok(scan.packageInfo?.dependencies.includes('groq-sdk'));
  });

  it('should throw an error for non-existent directories', async () => {
    await assert.rejects(async () => {
      await scanProject('/non/existent/path/that/cannot/exist');
    }, /Project directory could not be opened/);
  });
});
