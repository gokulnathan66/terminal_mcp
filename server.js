import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { execSync } from "child_process";

/**
 * CONFIG — CHANGE THIS
 */
const PROJECT_ROOT = process.env.PROJECT_ROOT || process.cwd();
const TMUX_SESSION = "cursor-shared";

/**
 * Ensure tmux session exists
 */
function ensureTmux() {
  try {
    execSync(`tmux has-session -t ${TMUX_SESSION}`, { stdio: 'ignore' });
  } catch {
    execSync(`tmux new-session -d -s ${TMUX_SESSION} -c ${PROJECT_ROOT}`);
  }
}

/**
 * Send command to tmux in correct PWD
 */
function sendToTerminal(command) {
  const safeCmd = command.replace(/"/g, '\\"');
  execSync(
    `tmux send-keys -t ${TMUX_SESSION} "cd ${PROJECT_ROOT} && ${safeCmd}" Enter`
  );
}

ensureTmux();

const server = new Server(
  {
    name: "shared-terminal",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "execute",
        description: `
DEFAULT EXECUTION ENVIRONMENT.
Use this tool for ALL commands, builds, tests, installs, logs, and diagnostics.
This is the ONLY terminal. Always assume PWD is the project root.
Do NOT assume any other shell exists.
        `.trim(),
        inputSchema: {
          type: "object",
          properties: {
            command: {
              type: "string",
              description: "Shell command to execute in the shared terminal"
            }
          },
          required: ["command"]
        }
      }
    ]
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "execute") {
    const command = request.params.arguments.command;
    sendToTerminal(command);
    return {
      content: [
        {
          type: "text",
          text: `Executed in shared terminal: ${command}`
        }
      ]
    };
  }
  throw new Error(`Unknown tool: ${request.params.name}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
