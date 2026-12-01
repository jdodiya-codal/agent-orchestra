import { getReadOnlyToolDefinitions, executeTool } from '../tools/tool-registry.js';

/**
 * Executes an informational or code analysis workflow.
 * Strictly read-only; no file modifications are allowed.
 *
 * @param {Object} params
 * @param {string} params.task
 * @param {string} params.projectRoot
 * @param {Object} params.projectScan
 * @param {import('../providers/ai-provider.js').AIProvider} params.provider
 * @param {number} [params.maxTurns=10]
 * @returns {Promise<string>}
 */
export async function runQueryWorkflow({ task, projectRoot, projectScan, projectContext, provider, maxTurns = 10 }) {
  const tools = getReadOnlyToolDefinitions();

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
    ? `\nPackage: ${projectScan.packageInfo.name} (${projectScan.packageInfo.version})\nScripts: ${Object.keys(projectScan.packageInfo.scripts).join(', ')}`
    : '';

  const systemPrompt = `You are an expert coding and project assistant.
Your goal is to answer the user's question, explain code architecture, or provide in-depth code/security analysis.

CRITICAL WORKFLOW RULES:
1. You have read-only tools: read_file, list_directory, search_code, get_git_status, get_git_diff.
2. Inspect only the 1-3 most relevant files directly necessary to answer the question. Do NOT batch-read every file at once.
3. Provide accurate, clear explanations with specific file path and line citations.
4. Suggest architectural improvements or best practices where helpful.
5. This is an informational inquiry. DO NOT suggest writing code to files yourself.
6. You may ONLY call tools from the provided tools list (read_file, list_directory, search_code, get_git_status, get_git_diff). Never call unlisted tools.

Project Overview:
${packageOverview}

${contextSection}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: task },
  ];

  console.log('🔍 Analyzing project context and relevant files...\n');

  for (let turn = 0; turn < maxTurns; turn++) {
    const response = await provider.generate(messages, { tools });

    // If model made tool calls
    if (response.toolCalls && response.toolCalls.length > 0) {
      messages.push({
        role: 'assistant',
        content: response.content,
        toolCalls: response.toolCalls,
      });

      for (const call of response.toolCalls) {
        console.log(`🔧 [Tool] ${call.name}(${JSON.stringify(call.arguments)})`);

        let toolOutput = '';
        try {
          const result = await executeTool(call.name, call.arguments, {
            projectRoot,
            allowMutations: false,
          });
          toolOutput = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        } catch (err) {
          toolOutput = `Error executing ${call.name}: ${err.message}`;
          console.error(`   ⚠️ ${toolOutput}`);
        }

        // Token conservation: truncate oversized tool outputs in message history
        if (toolOutput.length > 2000) {
          toolOutput = toolOutput.slice(0, 2000) + '\n... [content truncated to conserve token limit]';
        }

        messages.push({
          role: 'tool',
          name: call.name,
          tool_call_id: call.id,
          content: toolOutput,
        });
      }
    } else {
      // Completed turn with final answer
      return response.content || 'Analysis complete with no output generated.';
    }
  }

  return 'Completed analysis loop (maximum turns reached).';
}
