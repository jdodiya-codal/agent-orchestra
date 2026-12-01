import path from 'node:path';
import { sendJSON } from './middleware.js';
import { AppError } from '../utils/errors.js';
import { scanProject } from '../context/project-scanner.js';
import { getOrGenerateProjectContext } from '../context/project-context.js';
import { Orchestrator } from '../core/orchestrator.js';
import { config } from '../config/index.js';
import { createProvider } from '../providers/index.js';

export async function handleRoutes(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method;

  // 1. GET /health
  if (method === 'GET' && pathname === '/health') {
    return sendJSON(res, 200, {
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      provider: config.provider,
      model: config.groq.model,
    });
  }

  // 2. POST /api/context
  if (method === 'POST' && pathname === '/api/context') {
    const { projectPath, refresh = false } = req.body || {};
    if (!projectPath) {
      throw new AppError('Field "projectPath" is required', 400);
    }

    const resolved = path.resolve(projectPath);
    const projectScan = await scanProject(resolved);
    const provider = createProvider(config);
    const context = await getOrGenerateProjectContext({
      projectRoot: resolved,
      projectScan,
      provider,
      forceRefresh: Boolean(refresh),
    });

    return sendJSON(res, 200, {
      projectPath: resolved,
      totalFiles: projectScan.totalFilesScanned,
      context,
    });
  }

  // 3. POST /api/analyze
  if (method === 'POST' && pathname === '/api/analyze') {
    const { projectPath, task } = req.body || {};
    if (!projectPath || !task) {
      throw new AppError('Both "projectPath" and "task" are required', 400);
    }

    const orchestrator = new Orchestrator({ appConfig: config });
    const result = await orchestrator.run({
      projectPath,
      task,
    });

    return sendJSON(res, 200, {
      projectPath: path.resolve(projectPath),
      task,
      intent: result.intent,
      output: result.output,
    });
  }

  // 4. POST /api/execute
  if (method === 'POST' && pathname === '/api/execute') {
    const { projectPath, task, autoApprove = false } = req.body || {};
    if (!projectPath || !task) {
      throw new AppError('Both "projectPath" and "task" are required', 400);
    }

    const orchestrator = new Orchestrator({
      appConfig: config,
      autoApprove: Boolean(autoApprove),
    });

    const result = await orchestrator.run({
      projectPath,
      task,
    });

    return sendJSON(res, 200, {
      projectPath: path.resolve(projectPath),
      task,
      intent: result.intent,
      output: result.output,
    });
  }

  // 404 Route Not Found
  throw new AppError(`Not Found: ${method} ${pathname}`, 404);
}
