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
    }
  ];
}
