import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { getOrGenerateProjectContext } from '../src/context/project-context.js';

describe('Project Context Generation & Caching', () => {
  let tempDir;

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-context-test-'));
    await fs.writeFile(
      path.join(tempDir, 'package.json'),
      JSON.stringify({
        name: 'test-app',
        version: '1.0.0',
        dependencies: { express: '^4.18.2' },
        scripts: { start: 'node index.js', test: 'node -v' },
      }),
      'utf8'
    );
  });

  after(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it('should generate .agent-context.json on first run and cache to disk', async () => {
    let providerCalled = false;
    const mockProvider = {
      async generate() {
        providerCalled = true;
        return {
          content: JSON.stringify({
            name: 'test-app',
            techStack: ['Node.js', 'Express'],
            architectureOverview: 'REST API service built with Express.',
            keyModules: { src: 'API controllers' },
            primaryEntryPoints: ['index.js'],
            validationCommands: ['npm test'],
          }),
        };
      },
    };

    const projectScan = {
      files: ['package.json', 'index.js'],
      packageInfo: { name: 'test-app', dependencies: ['express'], scripts: { test: 'node --test' } },
      totalFilesScanned: 2,
    };

    // First call: Should generate and write file
    const context = await getOrGenerateProjectContext({
      projectRoot: tempDir,
      projectScan,
      provider: mockProvider,
    });

    assert.equal(providerCalled, true);
    assert.equal(context.name, 'test-app');
    assert.deepEqual(context.techStack, ['Node.js', 'Express']);

    // Check that .agent-context.json exists on disk
    const onDisk = await fs.readFile(path.join(tempDir, '.agent-context.json'), 'utf8');
    const parsedOnDisk = JSON.parse(onDisk);
    assert.equal(parsedOnDisk.name, 'test-app');

    // Second call: Should read from cache without calling provider!
    providerCalled = false;
    const cachedContext = await getOrGenerateProjectContext({
      projectRoot: tempDir,
      projectScan,
      provider: mockProvider,
      forceRefresh: false,
    });

    assert.equal(providerCalled, false, 'Provider should NOT be called when cache exists');
    assert.equal(cachedContext.name, 'test-app');

    // Third call: When forceRefresh is true, should regenerate
    await getOrGenerateProjectContext({
      projectRoot: tempDir,
      projectScan,
      provider: mockProvider,
      forceRefresh: true,
    });
    assert.equal(providerCalled, true, 'Provider SHOULD be called when forceRefresh is true');
  });
});
