#!/usr/bin/env node

import { startServer } from '../src/api/server.js';
import { validateConfig } from '../src/config/index.js';

try {
  validateConfig();
  const port = parseInt(process.env.PORT || '3000', 10);
  await startServer(port);
} catch (err) {
  console.error(`Failed to start server: ${err.message}`);
  process.exit(1);
}
