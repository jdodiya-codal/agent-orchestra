import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { runQueryWorkflow } from '../src/workflows/query-workflow.js';
import { runMutationWorkflow } from '../src/workflows/mutation-workflow.js';
import { scanProject } from '../src/context/project-scanner.js';
import { ApprovalManager } from '../src/core/approval-manager.js';

describe('Workflow End-to-End Execution', () => {
  let tempDir;

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-orchestra-test-'));
    // Setup sample project
    await fs.writeFile(
      path.join(tempDir, 'package.json'),
      JSON.stringify({
        name: 'sample-project',
        version: '1.0.0',
        scripts: { test: 'node --version' },
      }),
      'utf8'
    );
    await fs.writeFile(
      path.join(tempDir, 'auth.js'),
      'export function login(username, password) { return username === "admin"; }\n',
      'utf8'
    );
  });

  after(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it('should execute read-only query workflow with tool inspection', async () => {
    const projectScan = await scanProject(tempDir);
    let toolCallExecuted = false;

    const mockProvider = {
      async generate(messages, options = {}) {
        const lastMsg = messages[messages.length - 1];

        // Step 1: Model requests to read auth.js
        if (lastMsg.role === 'user') {
          return {
            content: null,
            toolCalls: [
              {
                id: 'call_1',
                name: 'read_file',
                arguments: { filePath: 'auth.js' },
              },
            ],
            finishReason: 'tool_calls',
          };
        }

        // Step 2: Model receives auth.js content and outputs explanation
        if (lastMsg.role === 'tool' && lastMsg.name === 'read_file') {
          toolCallExecuted = true;
          return {
            content: 'The auth.js file exports a simple login function that checks for the admin username.',
            toolCalls: [],
            finishReason: 'stop',
          };
        }

        return { content: 'Done', toolCalls: [] };
      },
    };

    const output = await runQueryWorkflow({
      task: 'Explain how login is implemented',
      projectRoot: tempDir,
      projectScan,
      provider: mockProvider,
    });

    assert.ok(toolCallExecuted);
    assert.ok(output.includes('auth.js file exports a simple login function'));
  });

  it('should abort mutation workflow if plan is rejected', async () => {
    const projectScan = await scanProject(tempDir);
    const mockApproval = new ApprovalManager({ autoApprove: false });
    // Override requestPlanApproval to simulate rejection
    mockApproval.requestPlanApproval = async () => false;

    const mockPlanner = {
      async generate() {
        return {
          content: 'Step 1: Modify auth.js to add password hashing.',
          toolCalls: [],
          finishReason: 'stop',
        };
      },
    };

    const result = await runMutationWorkflow({
      task: 'Add password hashing',
      projectRoot: tempDir,
      projectScan,
      provider: mockPlanner,
      approvalManager: mockApproval,
    });

    assert.ok(result.includes('Operation aborted'));
    assert.ok(result.includes('No files were modified'));
  });

  it('should execute mutation workflow and write files when plan is approved', async () => {
    const projectScan = await scanProject(tempDir);
    const mockApproval = new ApprovalManager({ autoApprove: true });

    let phase = 'planning';

    const mockProvider = {
      async generate(messages) {
        const systemMsg = messages.find((m) => m.role === 'system')?.content || '';

        // Planner phase
        if (systemMsg.includes('Planner')) {
          return {
            content: 'Plan: Create utils.js with hash function.',
            toolCalls: [],
            finishReason: 'stop',
          };
        }

        // Developer phase
        const lastMsg = messages[messages.length - 1];
        if (lastMsg.role === 'user') {
          return {
            content: null,
            toolCalls: [
              {
                id: 'call_write_1',
                name: 'write_file',
                arguments: {
                  filePath: 'utils.js',
                  content: 'export function hash(val) { return Buffer.from(val).toString("base64"); }\n',
                },
              },
            ],
            finishReason: 'tool_calls',
          };
        }

        if (lastMsg.role === 'tool') {
          return {
            content: 'Finished implementing utils.js',
            toolCalls: [],
            finishReason: 'stop',
          };
        }

        return { content: 'Done', toolCalls: [] };
      },
    };

    const report = await runMutationWorkflow({
      task: 'Create utility helper',
      projectRoot: tempDir,
      projectScan,
      provider: mockProvider,
      approvalManager: mockApproval,
    });

    // Check that file was created on disk
    const createdContent = await fs.readFile(path.join(tempDir, 'utils.js'), 'utf8');
    assert.ok(createdContent.includes('export function hash'));

    // Check that report captures file modification and validation
    assert.ok(report.includes('`utils.js`'));
    assert.ok(report.includes('node --version') || report.includes('PASSED'));
  });
});
