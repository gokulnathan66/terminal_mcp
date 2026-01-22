/**
 * MCP Tool Definitions
 * 
 * Contains only the tool schema definitions.
 * No execution logic here.
 */

export function listTools() {
  return [
    {
      name: "execute",
      description: `
UNIFIED INTERACTIVE TERMINAL.
Runs commands in a persistent PTY shell with full environment.
Same terminal as the human - supports vim, less, aws sso, ssh.
All commands share state (env vars, cwd, auth tokens).
Long output is fully captured without truncation.
      `.trim(),
      inputSchema: {
        type: "object",
        properties: {
          command: {
            type: "string",
            description: "Shell command to execute in the shared PTY terminal"
          },
          projectRoot: {
            type: "string",
            description: "Project root path. If not provided, uses default project root. Use 'default' to explicitly use default."
          }
        },
        required: ["command"]
      }
    },
    {
      name: "interrupt",
      description: `
Sends Ctrl+C to interrupt the currently running command.
Use this if a command is hanging or taking too long.
      `.trim(),
      inputSchema: {
        type: "object",
        properties: {
          projectRoot: {
            type: "string",
            description: "Project root path. If not provided, uses default project root."
          }
        },
        required: []
      }
    },
    {
      name: "list_terminals",
      description: `
Lists all active PTY terminals managed by this MCP server.
Returns project roots, PIDs, and creation timestamps.
      `.trim(),
      inputSchema: {
        type: "object",
        properties: {},
        required: []
      }
    },
    {
      name: "read_terminal",
      description: `
Reads the terminal output history without executing any command.
Use this to see what happened in the terminal (human activity, previous commands, errors).
Returns recent terminal output from the event journal.
Useful for understanding context before executing commands.
      `.trim(),
      inputSchema: {
        type: "object",
        properties: {
          projectRoot: {
            type: "string",
            description: "Project root path. If not provided, uses default project root."
          },
          maxChars: {
            type: "number",
            description: "Maximum characters to return (default: 8000)"
          },
          mode: {
            type: "string",
            enum: ["tail", "since_last", "full"],
            description: "Read mode: 'tail' returns recent output, 'since_last' returns output since last read, 'full' returns all available (default: tail)"
          }
        },
        required: []
      }
    },
    {
      name: "execute2",
      description: `
CONTEXT-AWARE INTERACTIVE TERMINAL (v2).
Enhanced version of execute that provides terminal context.
Shows what happened BEFORE your command (human activity, previous output).
Then executes your command and shows the result.
Use this to understand terminal state and execute with full awareness.
Same PTY as the human - supports vim, less, aws sso, ssh.
      `.trim(),
      inputSchema: {
        type: "object",
        properties: {
          command: {
            type: "string",
            description: "Shell command to execute in the shared PTY terminal"
          },
          projectRoot: {
            type: "string",
            description: "Project root path. If not provided, uses default project root."
          },
          contextChars: {
            type: "number",
            description: "Maximum chars of context to show before execution (default: 2000)"
          }
        },
        required: ["command"]
      }
    }
  ];
}
