import path from 'node:path';
import { validateConfig } from '../config/index.js';
import { createProvider } from '../providers/index.js';
import { scanProject } from '../context/project-scanner.js';
import { getOrGenerateProjectContext } from '../context/project-context.js';
import { classifyIntent, INTENT_TYPES } from './intent-router.js';
import { ApprovalManager } from './approval-manager.js';
import { runQueryWorkflow } from '../workflows/query-workflow.js';
import { runMutationWorkflow } from '../workflows/mutation-workflow.js';

export class Orchestrator {
  /**
   * @param {Object} [options]
   * @param {import('../config/index.js').config} [options.appConfig]
   * @param {boolean} [options.autoApprove=false]
   * @param {boolean} [options.refreshContext=false]
   */
  constructor(options = {}) {
    this.config = options.appConfig;
    this.refreshContext = Boolean(options.refreshContext);
    this.approvalManager = new ApprovalManager({ autoApprove: options.autoApprove });
  }

  /**
   * Executes the user-requested task against the target project path.
   *
   * @param {Object} params
   * @param {string} params.projectPath - Path to target project repository
   * @param {string} params.task - User task or question
   * @param {boolean} [params.refreshContext=false]
   * @returns {Promise<{ success: boolean, intent: string, output: string }>}
   */
  async run({ projectPath, task, refreshContext = false }) {
    if (!projectPath || !task) {
      throw new Error('Both "projectPath" and "task" are required.');
    }

    // 1. Validate environment configuration
    validateConfig();

    const resolvedProjectPath = path.resolve(projectPath);
    console.log(`\n🚀 Initializing Agent Orchestra...`);
    console.log(`📁 Project Target: ${resolvedProjectPath}`);
    console.log(`🎯 User Task: "${task}"\n`);

    // 2. Scan project structure
    console.log('📂 Scanning project directory structure and dependencies...');
    const projectScan = await scanProject(resolvedProjectPath);
    console.log(
      `   Found ${projectScan.totalFilesScanned} files.${projectScan.packageInfo ? ` Project: "${projectScan.packageInfo.name}"` : ''}\n`
    );

    // 3. Initialize AI Provider
    const provider = createProvider(this.config);

    // 4. Get or generate cached project context (.agent-context.json)
    const projectContext = await getOrGenerateProjectContext({
      projectRoot: resolvedProjectPath,
      projectScan,
      provider,
      forceRefresh: this.refreshContext || refreshContext,
    });

    // 5. Classify intent (Query/Analysis vs Mutation) using cached context
    console.log('🧠 Classifying task intent...');
    const intent = await classifyIntent({
      task,
      projectScan,
      projectContext,
      provider,
    });
    console.log(`   Detected Intent: [${intent.type}] - ${intent.reasoning}\n`);

    let resultOutput = '';

    // 6. Route to appropriate workflow
    if (intent.type === INTENT_TYPES.MUTATION) {
      resultOutput = await runMutationWorkflow({
        task,
        projectRoot: resolvedProjectPath,
        projectScan,
        projectContext,
        provider,
        approvalManager: this.approvalManager,
      });
    } else {
      resultOutput = await runQueryWorkflow({
        task,
        projectRoot: resolvedProjectPath,
        projectScan,
        projectContext,
        provider,
      });
    }

    return {
      success: true,
      intent: intent.type,
      output: resultOutput,
    };
  }
}
