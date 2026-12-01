import fs from 'node:fs/promises';
import path from 'node:path';
import { validateStructuredOutput } from '../utils/schema-validator.js';

const CONTEXT_FILE_NAME = '.agent-context.json';

const CONTEXT_SCHEMA = {
  name: { type: 'string', default: 'project' },
  techStack: { type: 'array', default: [] },
  architectureOverview: { type: 'string', default: 'Project scanned via Agent Orchestra.' },
  keyModules: { type: 'object', default: {} },
  primaryEntryPoints: { type: 'array', default: [] },
  validationCommands: { type: 'array', default: [] },
};

/**
 * Loads an existing project context file or generates a new one using a one-time
 * lightweight summarization call to cache project architecture and save tokens on all future runs.
 *
 * @param {Object} params
 * @param {string} params.projectRoot
 * @param {Object} params.projectScan
 * @param {import('../providers/ai-provider.js').AIProvider} params.provider
 * @param {boolean} [params.forceRefresh=false]
 * @returns {Promise<Object>} Project context object
 */
export async function getOrGenerateProjectContext({
  projectRoot,
  projectScan,
  provider,
  forceRefresh = false,
}) {
  const contextFilePath = path.join(projectRoot, CONTEXT_FILE_NAME);

  // 1. Check if cached context already exists
  if (!forceRefresh) {
    try {
      const existing = await fs.readFile(contextFilePath, 'utf8');
      const parsed = JSON.parse(existing);
      console.log(`⚡ Loaded cached project context from "${CONTEXT_FILE_NAME}" (saving tokens)`);
      return parsed;
    } catch {
      // File does not exist or is corrupted; proceed to generate
    }
  }

  console.log(`\n📝 Generating initial "${CONTEXT_FILE_NAME}" to cache architecture & save tokens on future runs...`);

  // 2. Prepare compact prompt from static scan
  const sampleFiles = projectScan.files.slice(0, 50).join('\n');
  const pkg = projectScan.packageInfo || {};

  const systemPrompt = `You are an expert software architect.
Your job is to analyze the high-level project file listing and dependencies, and generate a compact, structured architecture summary.
This summary will be cached to disk to save thousands of tokens on future agent runs.

Respond ONLY with valid JSON in this exact structure:
{
  "name": "${pkg.name || 'unnamed-project'}",
  "techStack": ["Node.js", "Express", "TypeScript", etc],
  "architectureOverview": "2-3 sentences describing the high-level system architecture and design patterns",
  "keyModules": {
    "src/example": "Short 1-sentence role of this directory"
  },
  "primaryEntryPoints": ["index.js", "src/main.ts", etc],
  "validationCommands": ["npm test", "npm run lint", etc]
}`;

  const userPrompt = `Package: ${pkg.name || 'N/A'} (v${pkg.version || '0.0.0'})
Dependencies: ${(pkg.dependencies || []).slice(0, 20).join(', ')}
Scripts: ${Object.keys(pkg.scripts || {}).join(', ')}

Files:
${sampleFiles}`;

  try {
    const response = await provider.generate(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      {
        temperature: 0.1,
        maxTokens: 1000,
        responseFormat: { type: 'json_object' },
      }
    );

    const validation = validateStructuredOutput(response.content, CONTEXT_SCHEMA);
    const parsedContext = validation.data;
    if (!validation.valid) {
      console.warn(`[ProjectContext] Validation warnings on model output: ${validation.errors.join(', ')}`);
    }

    parsedContext.generatedAt = new Date().toISOString();
    parsedContext.totalFiles = projectScan.totalFilesScanned;

    // Save to target project root
    await fs.writeFile(contextFilePath, JSON.stringify(parsedContext, null, 2), 'utf8');
    console.log(`💾 Saved "${CONTEXT_FILE_NAME}" to project root!\n`);

    return parsedContext;
  } catch (err) {
    console.warn(`⚠️ Could not generate context cache file: ${err.message}. Proceeding without cache.`);
    return {
      name: pkg.name || 'project',
      techStack: pkg.dependencies || [],
      architectureOverview: 'Default project context.',
      keyModules: {},
      primaryEntryPoints: [],
      validationCommands: [],
      generatedAt: new Date().toISOString(),
    };
  }
}
