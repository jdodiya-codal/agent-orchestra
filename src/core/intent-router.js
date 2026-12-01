import { validateStructuredOutput } from '../utils/schema-validator.js';

/**
 * Intent types supported by the agent.
 */
export const INTENT_TYPES = {
  QUERY: 'QUERY',
  ANALYSIS: 'ANALYSIS',
  MUTATION: 'MUTATION',
};

const INTENT_SCHEMA = {
  type: { type: 'string', required: true, default: INTENT_TYPES.QUERY },
  reasoning: { type: 'string', required: false, default: '' },
  suggestedScope: { type: 'array', required: false, default: [] },
};

/**
 * Classifies the user's prompt to determine if code changes are requested
 * or if this is an informational / analysis inquiry.
 *
 * @param {Object} params
 * @param {string} params.task
 * @param {Object} params.projectScan
 * @param {import('../providers/ai-provider.js').AIProvider} params.provider
 * @returns {Promise<{
 *   type: 'QUERY' | 'ANALYSIS' | 'MUTATION',
 *   reasoning: string,
 *   suggestedScope: string[]
 * }>}
 */
export async function classifyIntent({ task, projectScan, projectContext, provider }) {
  const systemPrompt = `You are an expert AI triage engineer.
Your job is to classify the user's request into one of three intent categories:
1. "QUERY": The user is asking a question, asking for an explanation, looking for where something is defined, or wanting to understand project architecture. (Strictly read-only, NO code changes desired).
2. "ANALYSIS": The user wants an audit, security review, code review, or debugging analysis to find issues, but is NOT explicitly asking you to edit files yet. (Strictly read-only).
3. "MUTATION": The user is asking you to make changes, write new code, refactor existing code, fix a bug in the code, or add/delete files.

CRITICAL RULE:
If the user says "Explain...", "How does...", "Where is...", "Audit...", "Review...", "Analyse...", or asks a question, choose QUERY or ANALYSIS.
Only choose MUTATION if the user explicitly asks to implement, fix, update, create, change, or refactor files.
When in doubt, default to QUERY or ANALYSIS.

Respond ONLY with valid JSON in this exact structure:
{
  "type": "QUERY" | "ANALYSIS" | "MUTATION",
  "reasoning": "Short 1-sentence explanation of why this was chosen",
  "suggestedScope": ["relevant/file1.js", "relevant/file2.js"]
}`;

  const contextSummary = projectContext
    ? `Tech Stack: ${(projectContext.techStack || []).join(', ')}\nArchitecture: ${projectContext.architectureOverview || 'N/A'}`
    : `Project Files (${projectScan.files.length} files scanned):\n${projectScan.files.slice(0, 30).join('\n')}`;

  const userPrompt = `${contextSummary}\n\nUser Task:\n"${task}"`;

  try {
    const response = await provider.generate(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      {
        temperature: 0.1,
        responseFormat: { type: 'json_object' },
      }
    );

    const validation = validateStructuredOutput(response.content, INTENT_SCHEMA);
    if (validation.valid && INTENT_TYPES[validation.data.type]) {
      return {
        type: validation.data.type,
        reasoning: validation.data.reasoning || '',
        suggestedScope: validation.data.suggestedScope || [],
      };
    }
  } catch (err) {
    // Fallback heuristic if JSON parsing or classification encounters an issue
    console.warn(`[IntentRouter] Model classification fallback used: ${err.message}`);
  }

  // Fast heuristic fallback
  const lower = task.toLowerCase();
  const mutationKeywords = ['create', 'implement', 'fix', 'update', 'modify', 'write', 'refactor', 'delete', 'add'];
  const isMutation = mutationKeywords.some((kw) => lower.startsWith(kw) || lower.includes(` ${kw} `));

  return {
    type: isMutation ? INTENT_TYPES.MUTATION : INTENT_TYPES.QUERY,
    reasoning: 'Heuristic fallback applied based on keyword analysis',
    suggestedScope: [],
  };
}
