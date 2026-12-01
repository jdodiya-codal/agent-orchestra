import { readFile, listDirectory, searchCode, writeFile, deleteFile } from './filesystem.js';
import { getGitStatus, getGitDiff } from './git.js';
import { runCommand } from './terminal.js';

/**
 * Universal Tool Definitions in JSON Schema format.
 */
export const TOOL_DEFINITIONS = {
  read_file: {
    name: 'read_file',
    description: 'Reads the text content of a file in the project. Always use this to inspect code.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'The relative path of the file from the project root (e.g., "src/index.js").',
        },
        withLineNumbers: {
          type: 'boolean',
          description: 'Set to true if you need line numbers for reference.',
        },
        lineStart: {
          type: 'integer',
          description: 'Optional starting line number (1-based) to read only a specific range and save tokens.',
        },
        lineEnd: {
          type: 'integer',
          description: 'Optional ending line number (inclusive) to read only a specific range.',
        },
      },
      required: ['filePath'],
    },
  },

  list_directory: {
    name: 'list_directory',
    description: 'Lists files and folders within a directory in the project.',
    parameters: {
      type: 'object',
      properties: {
        subDirectory: {
          type: 'string',
          description: 'Relative path of the subdirectory to list (leave empty or "." for project root).',
        },
      },
    },
  },

  search_code: {
    name: 'search_code',
    description: 'Searches across project source files for a specific keyword, function name, or symbol.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The keyword, class name, or function name to search for.',
        },
      },
      required: ['query'],
    },
  },

  get_git_status: {
    name: 'get_git_status',
    description: 'Checks git status of the project to see which files are modified or untracked.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  get_git_diff: {
    name: 'get_git_diff',
    description: 'Returns the git diff showing recent modifications in the workspace.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  write_file: {
    name: 'write_file',
    description: 'Creates a new file or overwrites an existing file with complete content. Only available after plan approval.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'The relative path of the file to create or update.',
        },
        content: {
          type: 'string',
          description: 'The full text content to write to the file.',
        },
      },
      required: ['filePath', 'content'],
    },
  },

  delete_file: {
    name: 'delete_file',
    description: 'Deletes a file from the project. Only available after plan approval.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'The relative path of the file to delete.',
        },
      },
      required: ['filePath'],
    },
  },

  run_command: {
    name: 'run_command',
    description: 'Runs validation commands such as tests, linting, typechecks, or builds.',
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'The terminal command to run (e.g., "npm test", "npm run lint").',
        },
      },
      required: ['command'],
    },
  },
};

/**
 * Returns read-only tool definitions for exploratory and Q&A workflows.
 */
export function getReadOnlyToolDefinitions() {
  return [
    TOOL_DEFINITIONS.read_file,
    TOOL_DEFINITIONS.list_directory,
    TOOL_DEFINITIONS.search_code,
    TOOL_DEFINITIONS.get_git_status,
    TOOL_DEFINITIONS.get_git_diff,
  ];
}

/**
 * Returns all tool definitions including write and command execution.
 */
export function getAllToolDefinitions() {
  return Object.values(TOOL_DEFINITIONS);
}

/**
 * Executes a tool locally inside Node.js.
 *
 * @param {string} toolName
 * @param {Object} args
 * @param {Object} context
 * @param {string} context.projectRoot
 * @param {boolean} [context.allowMutations=false]
 * @returns {Promise<any>}
 */
export async function executeTool(toolName, args = {}, context) {
  const { projectRoot, allowMutations = false } = context;

  if (!projectRoot) {
    throw new Error('Project root must be provided in tool execution context.');
  }

  // Mutation protection
  const mutationTools = new Set(['write_file', 'delete_file', 'run_command']);
  if (mutationTools.has(toolName) && !allowMutations) {
    throw new Error(
      `Permission denied: Tool "${toolName}" modifies files or runs processes, but mutations are not approved.`
    );
  }

  switch (toolName) {
    case 'read_file':
      return await readFile(projectRoot, args.filePath, {
        withLineNumbers: args.withLineNumbers,
        lineStart: args.lineStart,
        lineEnd: args.lineEnd,
      });

    case 'list_directory':
      return await listDirectory(projectRoot, args.subDirectory);

    case 'search_code':
      return await searchCode(projectRoot, args.query);

    case 'get_git_status':
      return await getGitStatus(projectRoot);

    case 'get_git_diff':
      return await getGitDiff(projectRoot);

    case 'write_file':
      return await writeFile(projectRoot, args.filePath, args.content);

    case 'delete_file':
      return await deleteFile(projectRoot, args.filePath);

    case 'run_command':
      return await runCommand(projectRoot, args.command);

    default:
      throw new Error(`Unknown tool requested: "${toolName}"`);
  }
}
