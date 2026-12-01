# Agent Orchestra

A lightweight, provider-independent Node.js AI coding and project assistant powered by Groq API.

Agent Orchestra connects to any local code repository, answers project-related questions, explains code architecture, performs code and security audits, drafts technical implementation plans, and safely executes approved code changes with human approval and automated test validation.

---

## 🌟 Key Features

- **Extremely Simple Input**: Pass only a project directory and a task.
- **Provider-Independent Architecture**: Built on a clean `AIProvider` abstraction. Supports Groq today (via `groq-sdk` with `llama-3.3-70b-versatile`), and is trivially extensible to Claude, OpenAI, Qwen, or local Ollama models.
- **Dual-Track Workflows**:
  - **Read-Only Informational & Analysis Track**: Explains code architecture, diagnoses bugs, and performs security audits with specific file citations without modifying files.
  - **Code Mutation Track**: Inspects the codebase, drafts a comprehensive Technical Implementation Plan, **waits for human approval**, applies code changes locally, runs validations (`npm test`, `npm run lint`, etc.), and produces a Git diff summary.
- **Strict Security & Safety Guardrails**:
  - Never modifies files without explicit approval.
  - Automatically redacts credentials, API keys, and tokens.
  - Never reads `.env`, `.pem`, `.key`, or sensitive credential files.
  - Respects `.gitignore` and ignores `node_modules`, build artifacts, and binaries.
  - Controlled local execution: the AI requests actions via structured tools, but Node.js executes them with strict validation.
  - No automated `git commit` or `git push`.

---

## 🏗️ Architecture

```text
agent-orchestra/
├── bin/
│   └── cli.js                     # CLI executable entry point
├── src/
│   ├── config/
│   │   └── index.js               # Environment variables and config validation
│   ├── core/
│   │   ├── orchestrator.js        # Main execution coordinator
│   │   ├── intent-router.js       # Fast triage (QUERY / ANALYSIS vs MUTATION)
│   │   └── approval-manager.js    # Interactive CLI approval prompt
│   ├── providers/
│   │   ├── ai-provider.js         # Base abstract provider interface
│   │   ├── groq.provider.js       # Groq SDK adapter
│   │   └── index.js               # Provider factory
│   ├── context/
│   │   ├── project-scanner.js     # Directory walker, respects .gitignore
│   │   └── security-filter.js     # Credential redaction & path protection
│   ├── tools/
│   │   ├── tool-registry.js       # Tool definitions & dispatch logic
│   │   ├── filesystem.js          # readFile, listFiles, searchCode, writeFile, deleteFile
│   │   ├── git.js                 # getGitStatus, getGitDiff
│   │   └── terminal.js            # runCommand with security guardrails
│   └── workflows/
│       ├── query-workflow.js      # Read-only Q&A & security analysis
│       └── mutation-workflow.js   # Plan -> Approve -> Edit -> Validate -> Report
├── test/                          # Unit & integration test suites
├── .env.example
├── package.json
└── README.md
```

---

## 🚀 Getting Started

### 1. Prerequisites
- Node.js >= 18.0.0 (v20+ recommended)
- A Groq API Key (get one free at [console.groq.com](https://console.groq.com/))

### 2. Installation

Clone or open the repository:

```bash
cd "agent orchestra"
npm install
```

### 3. Configure Environment

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Edit `.env` and set your Groq API key:

```ini
AI_PROVIDER=groq
GROQ_API_KEY=gsk_your_actual_groq_api_key_here
GROQ_MODEL=llama-3.3-70b-versatile
AGENT_TEMPERATURE=0.2
AGENT_MAX_TOKENS=4096
```

---

## 💻 Usage

### 🖱️ Option 1: Double-Click from macOS Finder (`start.command`)

You can launch Agent Orchestra directly from your desktop or Finder without typing commands:
1. In macOS Finder, simply **double-click** [start.command](file:///Users/jdodiya/Desktop/agent%20orchestra/start.command).
2. A native macOS Finder folder selection dialog will immediately pop up.
3. Browse and double-click to select your project folder, click **Choose**, and type your task!

---

### ⌨️ Option 2: Interactive Terminal Mode (with Finder Picker)

Run the CLI:

```bash
node bin/cli.js
```

When prompted for the project folder:
- **Press [Enter]** or type `b` to open the native macOS Finder folder selection window!
- Or paste/drag a directory path into the terminal.

```text
📁 Project folder:
   💡 Press [Enter] or type "b" to open macOS Finder folder picker,
      or paste/drag the directory path here.

👉 Folder path (or press Enter for Finder): [Enter]
📂 Opening macOS Finder folder picker...
✅ Selected folder: /Users/jayraj/projects/my-nextjs-app

🎯 Enter task or question: Explain how the authentication flow works
```

---

### ⚡ Option 3: Command Line Arguments & Flags

```bash
# Open Finder dialog directly via flag:
node bin/cli.js -b -t "Explain how API routes are structured"

# Specify path directly:
node bin/cli.js -p /path/to/my-project -t "Explain how API routes are structured"
node bin/cli.js -p /path/to/my-project -t "Explain how API routes are structured"

# Code Audit / Security Analysis (Read-Only)
node bin/cli.js -p /path/to/my-project -t "Audit authentication for potential vulnerabilities"

# Code Modification (Will generate plan and prompt for [y/N] approval)
node bin/cli.js -p /path/to/my-project -t "Refactor the database connection error handling to use retries"

# Non-interactive / CI (Auto-approve implementation plan)
node bin/cli.js -p /path/to/my-project -t "Add a health check endpoint" -y
```

---

### 🌐 Option 4: Local REST API Server

Agent Orchestra includes a built-in Node.js HTTP REST API with routes, middleware, and JSON responses:

```bash
npm run serve
# Server starts on http://localhost:3000
```

Available REST Endpoints:
- `GET /health` — Check server status, uptime, and AI provider config.
- `POST /api/context` — Scans a project folder and returns/caches `.agent-context.json`.
- `POST /api/analyze` — Runs read-only analysis / answering workflow for a project.
- `POST /api/execute` — Generates and executes changes with `autoApprove: true`.

Example `curl` call:
```bash
curl -X POST http://localhost:3000/api/context \
  -H "Content-Type: application/json" \
  -d '{"projectPath": "./my-app"}'
```

---

## 🔄 Dual-Track Workflow Details

### 1. Informational & Analysis Tasks (`QUERY` / `ANALYSIS`)
When you ask an informational question or request an audit:
1. The agent inspects the relevant files and project structure using read-only tools (`read_file`, `search_code`, `list_directory`).
2. Synthesizes a detailed answer citing specific files and line numbers.
3. **Guaranteed zero file modifications**: write tools are not enabled in this workflow.

### 2. Code Modification Tasks (`MUTATION`)
When you ask for a feature, bug fix, or refactor:
1. **Inspection**: The agent uses read-only tools to understand existing patterns and dependencies.
2. **Technical Plan**: It generates a step-by-step Technical Implementation Plan specifying exact files and changes.
3. **Human Approval Gate**: The plan is displayed in the terminal. The agent waits for your explicit confirmation:
   ```text
   👉 Do you approve this plan to proceed with changes? [y/N]:
   ```
4. **Implementation**: Only upon approval are write tools enabled to implement the changes.
5. **Validation**: Runs available test, lint, or typecheck scripts (e.g. `npm test`, `npm run lint`).
6. **Git Review**: Inspects the Git diff and presents a final implementation summary.

---

## 🔌 Switching AI Providers

The architecture isolates provider implementation inside `src/providers/`.

To add a new provider (e.g., Anthropic Claude or OpenAI):

1. Create `src/providers/claude.provider.js` extending `AIProvider`:
   ```javascript
   import { AIProvider } from './ai-provider.js';

   export class ClaudeProvider extends AIProvider {
     async generate(messages, options = {}) {
       // Call Anthropic Messages API
       // Map tool calls to unified response shape:
       return {
         content: responseText,
         toolCalls: parsedToolCalls,
         finishReason: 'stop',
       };
     }
   }
   ```
2. Register it in `src/providers/index.js`:
   ```javascript
   case 'anthropic':
     return new ClaudeProvider(config.anthropic);
   ```
3. Update `AI_PROVIDER=anthropic` in `.env`.

The rest of the agent (intent classification, planning, approvals, tools, workflows) remains 100% unchanged.

---

## 🧪 Running Tests

Agent Orchestra uses Node.js's native test runner (`node:test`):

```bash
npm test
```

Includes unit tests for security filters, project scanner, safe tool execution, provider abstractions, and full end-to-end workflow execution.

---

## 📄 License

MIT
