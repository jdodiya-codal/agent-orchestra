import fs from 'node:fs/promises';
import path from 'node:path';
import { getReadOnlyToolDefinitions, getAllToolDefinitions, executeTool } from '../tools/tool-registry.js';
import { getGitDiff, getGitStatus } from '../tools/git.js';
import { runCommand } from '../tools/terminal.js';

/**
 * Executes the complete code mutation workflow:
 * 1. Read-only inspection & planning
 * 2. Human approval gate
 * 3. Implementation of approved changes
 * 4. Validation (tests, linting, builds)
 * 5. Git diff review & summary report
 *
 * @param {Object} params
 * @param {string} params.task
 * @param {string} params.projectRoot
 * @param {Object} params.projectScan
 * @param {import('../providers/ai-provider.js').AIProvider} params.provider
 * @param {import('../core/approval-manager.js').ApprovalManager} params.approvalManager
 * @param {number} [params.maxTurns=15]
 * @returns {Promise<string>}
 */
export async function runMutationWorkflow({
  task,
  projectRoot,
  projectScan,
  projectContext,
  provider,
  approvalManager,
  maxTurns = 15,
}) {
  console.log('🧐 Step 1-4: Inspecting codebase and drafting Technical Implementation Plan...\n');

  const readTools = getReadOnlyToolDefinitions();

  const contextSection = projectContext
    ? `Cached Architecture Context:
- Tech Stack: ${(projectContext.techStack || []).join(', ')}
- System Overview: ${projectContext.architectureOverview || 'N/A'}
- Key Modules:
${Object.entries(projectContext.keyModules || {}).map(([m, d]) => `  • ${m}: ${d}`).join('\n')}
- Entry Points: ${(projectContext.primaryEntryPoints || []).join(', ')}`
    : `Project Files:
${projectScan.files.slice(0, 30).join('\n')}`;

  const packageOverview = projectScan.packageInfo
    ? `Package: ${projectScan.packageInfo.name} (${projectScan.packageInfo.version})\nScripts: ${JSON.stringify(projectScan.packageInfo.scripts)}`
    : 'No package.json detected.';

  const plannerSystemPrompt = `You are an expert Lead Software Architect and Planner.
Your job is to inspect the project, analyze existing coding patterns and dependencies, and prepare a detailed, step-by-step Technical Implementation Plan for the user's task.

CRITICAL RULES FOR PLANNING:
1. Use your read-only tools (read_file, search_code, list_directory) to inspect all relevant files before writing the plan.
2. Inspect only the 1-3 most relevant files directly necessary.
3. DO NOT make any code modifications yet. You do not have write access in this phase.
4. Once you have inspected the necessary files, format your final plan clearly with:
   - Summary of Task
   - Files to Modify or Create (exact relative paths)
   - Step-by-Step Technical Implementation Steps
   - Potential Risks and Breaking Changes
   - Validation & Test Suggestions
5. Be explicit and precise so the human user can review and approve before any code is written.

Project Overview:
${packageOverview}

${contextSection}`;

  const planMessages = [
    { role: 'system', content: plannerSystemPrompt },
    { role: 'user', content: `Please inspect the codebase and prepare an implementation plan for this task:\n"${task}"` },
  ];

  let implementationPlan = '';

  for (let turn = 0; turn < 10; turn++) {
    const response = await provider.generate(planMessages, { tools: readTools });

    if (response.toolCalls && response.toolCalls.length > 0) {
      planMessages.push({
        role: 'assistant',
        content: response.content,
        toolCalls: response.toolCalls,
      });

      for (const call of response.toolCalls) {
        console.log(`🔎 [Inspect] ${call.name}(${JSON.stringify(call.arguments)})`);
        let output = '';
        try {
          const result = await executeTool(call.name, call.arguments, { projectRoot, allowMutations: false });
          output = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        } catch (err) {
          output = `Error: ${err.message}`;
        }
        if (output.length > 2000) {
          output = output.slice(0, 2000) + '\n... [content truncated to conserve token limit]';
        }
        planMessages.push({
          role: 'tool',
          name: call.name,
          tool_call_id: call.id,
          content: output,
        });
      }
    } else {
      implementationPlan = response.content || 'No plan generated.';
      break;
    }
  }

  // Step 5: Present Plan and Wait for Explicit User Approval
  const approved = await approvalManager.requestPlanApproval(implementationPlan);
  if (!approved) {
    return 'Operation aborted: Implementation plan was not approved by user. No files were modified.';
  }

  // Save approved plan as an audit record
  try {
    const plansDir = path.join(projectRoot, '.agent-plans');
    await fs.mkdir(plansDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const planRecordPath = path.join(plansDir, `plan-${timestamp}.json`);
    await fs.writeFile(
      planRecordPath,
      JSON.stringify(
        {
          task,
          approvedAt: new Date().toISOString(),
          plan: implementationPlan,
        },
        null,
        2
      ),
      'utf8'
    );
    console.log(`📋 Recorded approved plan in: .agent-plans/plan-${timestamp}.json\n`);
  } catch (err) {
    console.warn(`⚠️ Could not save plan audit record: ${err.message}`);
  }

  // Step 6: Implement Approved Changes
  console.log('🛠️ Step 6: Implementing approved changes locally...\n');

  const allTools = getAllToolDefinitions();
  const developerSystemPrompt = `You are an expert Senior Software Engineer.
The user has APPROVED the following Technical Implementation Plan:
${implementationPlan}

YOUR TASK:
Implement the approved changes by calling write_file or delete_file.
CRITICAL RULES:
1. Always write full, syntactically correct file contents without placeholders.
2. Adhere strictly to the approved plan and existing project coding conventions.
3. When you have finished writing all files, output a clear message stating implementation is complete.`;

  const devMessages = [
    { role: 'system', content: developerSystemPrompt },
    { role: 'user', content: 'Proceed with implementing all approved changes now.' },
  ];

  const modifiedFiles = new Set();

  for (let turn = 0; turn < maxTurns; turn++) {
    const response = await provider.generate(devMessages, { tools: allTools });

    if (response.toolCalls && response.toolCalls.length > 0) {
      devMessages.push({
        role: 'assistant',
        content: response.content,
        toolCalls: response.toolCalls,
      });

      for (const call of response.toolCalls) {
        console.log(`✍️ [Execute] ${call.name}(${call.arguments.filePath || call.arguments.command || ''})`);

        if (call.name === 'write_file' || call.name === 'delete_file') {
          if (call.arguments.filePath) {
            modifiedFiles.add(call.arguments.filePath);
          }
        }

        let output = '';
        try {
          const result = await executeTool(call.name, call.arguments, { projectRoot, allowMutations: true });
          output = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        } catch (err) {
          output = `Error executing ${call.name}: ${err.message}`;
          console.error(`   ⚠️ ${output}`);
        }

        if (output.length > 2000) {
          output = output.slice(0, 2000) + '\n... [content truncated to conserve token limit]';
        }

        devMessages.push({
          role: 'tool',
          name: call.name,
          tool_call_id: call.id,
          content: output,
        });
      }
    } else {
      console.log('✅ File implementation completed.\n');
      break;
    }
  }

  // Step 7: Run Validations (tests, linting, typechecking if available in package.json)
  console.log('🧪 Step 7: Running validation suite (tests/lint/typecheck)...\n');
  const validationResults = [];

  if (projectScan.packageInfo?.scripts) {
    const scripts = projectScan.packageInfo.scripts;
    const testCommands = [];

    if (scripts.typecheck) testCommands.push('npm run typecheck');
    if (scripts.lint) testCommands.push('npm run lint');
    if (scripts.test && !scripts.test.includes('no test specified')) {
      testCommands.push('npm test');
    }

    for (const cmd of testCommands) {
      console.log(`⚙️ Running validation: ${cmd}`);
      const res = await runCommand(projectRoot, cmd, { timeout: 45000 });
      validationResults.push({
        command: cmd,
        exitCode: res.exitCode,
        success: res.exitCode === 0,
        output: res.exitCode === 0 ? res.stdout.slice(0, 500) : `${res.stderr}\n${res.stdout}`.slice(0, 1000),
      });
      if (res.exitCode === 0) {
        console.log(`   ✅ ${cmd} passed`);
      } else {
        console.log(`   ❌ ${cmd} failed (Exit code ${res.exitCode})`);
      }
    }
  }

  // Step 8: Review Git Diff & Status
  console.log('\n📊 Step 8 & 9: Reviewing Git diff and compiling final report...\n');
  const gitStatus = await getGitStatus(projectRoot);
  const gitDiff = await getGitDiff(projectRoot);

  let report = `# Implementation Report\n\n`;
  report += `**Task:** ${task}\n\n`;
  report += `### 📁 Files Modified / Created:\n`;
  if (modifiedFiles.size > 0) {
    for (const file of modifiedFiles) {
      report += `- \`${file}\`\n`;
    }
  } else {
    report += `None recorded directly.\n`;
  }

  report += `\n### 🧪 Validation Results:\n`;
  if (validationResults.length > 0) {
    for (const v of validationResults) {
      report += `- **${v.command}**: ${v.success ? 'PASSED ✅' : 'FAILED ❌'}\n`;
      if (!v.success && v.output) {
        report += `  \`\`\`text\n  ${v.output.trim()}\n  \`\`\`\n`;
      }
    }
  } else {
    report += `No automated test/lint scripts configured in project.\n`;
  }

  report += `\n### 🔍 Git Status:\n\`\`\`text\n${gitStatus}\n\`\`\`\n`;

  if (gitDiff && gitDiff !== 'No changes to show.') {
    report += `\n### 📝 Git Diff Summary:\n\`\`\`diff\n${gitDiff.slice(0, 3000)}${gitDiff.length > 3000 ? '\n... (truncated)' : ''}\n\`\`\`\n`;
  }

  return report;
}
