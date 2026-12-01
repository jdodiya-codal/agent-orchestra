#!/usr/bin/env node

import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { Orchestrator } from '../src/core/orchestrator.js';
import { config } from '../src/config/index.js';
import { pickFolderWithNativeDialog } from '../src/utils/folder-picker.js';

function printHelp() {
  console.log(`
🤖 Agent Orchestra - Node.js AI Coding & Project Assistant

Usage:
  node bin/cli.js [options]
  node bin/cli.js <project-path> "<task-or-question>"

Options:
  -p, --project <path>    Local path to project/repository
  -b, --browse            Open native macOS Finder / folder picker
  -t, --task <string>     Task description or question
  -r, --refresh-context   Regenerate the cached .agent-context.json file
  -y, --auto-approve      Auto-approve implementation plans (non-interactive)
  -h, --help              Show this help message

Examples:
  node bin/cli.js -b -t "Explain how API routes are structured"
  node bin/cli.js -p ./my-app -t "Refactor the database connection to use pooling"
`);
}

function parseArgs(args) {
  const result = {
    project: null,
    task: null,
    browse: false,
    refreshContext: false,
    autoApprove: false,
    help: false,
  };

  const positional = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '-h' || arg === '--help') {
      result.help = true;
    } else if (arg === '-y' || arg === '--auto-approve') {
      result.autoApprove = true;
    } else if (arg === '-r' || arg === '--refresh-context') {
      result.refreshContext = true;
    } else if (arg === '-b' || arg === '--browse') {
      result.browse = true;
    } else if (arg === '-p' || arg === '--project') {
      result.project = args[++i];
    } else if (arg === '-t' || arg === '--task') {
      result.task = args[++i];
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    }
  }

  if (!result.project && positional[0]) {
    result.project = positional[0];
  }
  if (!result.task && positional[1]) {
    result.task = positional.slice(1).join(' ');
  }

  return result;
}

async function promptUserIfMissing(parsed) {
  const rl = readline.createInterface({ input, output });

  try {
    let project = parsed.project;

    // Direct browse flag passed
    if (parsed.browse && !project) {
      console.log('📂 Opening macOS Finder to choose project folder...\n');
      project = await pickFolderWithNativeDialog('Select Project Folder for Agent Orchestra:');
      if (project) {
        console.log(`✅ Selected folder from Finder: ${project}\n`);
      }
    }

    if (!project) {
      console.log('📁 Project folder:');
      console.log('   💡 Press [Enter] or type "b" to open macOS Finder folder picker,');
      console.log('      or paste/drag the directory path here.');
      const rawInput = await rl.question('\n👉 Folder path (or press Enter for Finder): ');
      const trimmed = rawInput.trim();

      if (!trimmed || ['b', 'browse', 'open', 'o', 'f', 'finder'].includes(trimmed.toLowerCase())) {
        console.log('\n📂 Opening macOS Finder folder picker...');
        const selected = await pickFolderWithNativeDialog('Select Project Folder for Agent Orchestra:');
        if (selected) {
          project = selected;
          console.log(`✅ Selected folder: ${project}\n`);
        } else {
          console.log('⚠️ Finder selection was cancelled. Enter path manually:');
          project = await rl.question('📁 Project folder path: ');
        }
      } else {
        project = trimmed;
      }
    }

    let task = parsed.task;
    if (!task) {
      task = await rl.question('🎯 Enter task or question: ');
    }

    return {
      project: (project || '').trim(),
      task: (task || '').trim(),
    };
  } finally {
    rl.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const parsed = parseArgs(args);

  if (parsed.help) {
    printHelp();
    process.exit(0);
  }

  try {
    const { project, task } = await promptUserIfMissing(parsed);

    if (!project || !task) {
      console.error('\n❌ Both project path and task are required to proceed.');
      process.exit(1);
    }

    const orchestrator = new Orchestrator({
      appConfig: config,
      autoApprove: parsed.autoApprove,
      refreshContext: parsed.refreshContext,
    });

    const result = await orchestrator.run({
      projectPath: path.resolve(project),
      task,
    });

    console.log('\n' + '='.repeat(60));
    console.log(`✨ RESULT (${result.intent}):`);
    console.log('='.repeat(60) + '\n');
    console.log(result.output);
    console.log('\n' + '='.repeat(60) + '\n');
  } catch (err) {
    console.error(`\n❌ Error: ${err.message}`);
    process.exit(1);
  }
}

main();
