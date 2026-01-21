import express from "express";
import cors from "cors";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { execSync } from "child_process";

/**
 * CONFIG
 */
const PROJECT_ROOT = process.env.PROJECT_ROOT;
const TMUX_SESSION = "cursor-shared";
const PORT = process.env.PORT || 3333;

if (!PROJECT_ROOT) {
  throw new Error("PROJECT_ROOT env var required");
}

/**
 * Ensure tmux exists
 */
function ensureTmux() {
  try {
    execSync(`tmux has-session -t ${TMUX_SESSION}`, { stdio: 'ignore' });
  } catch {
    execSync(`tmux new-session -d -s ${TMUX_SESSION} -c ${PROJECT_ROOT}`);
  }
}

function sendToTerminal(command) {
  const safe = command.replace(/"/g, '\\"');
  execSync(
    `tmux send-keys -t ${TMUX_SESSION} "cd ${PROJECT_ROOT} && ${safe}" Enter`
  );
}

ensureTmux();

/**
 * HTTP App
 */
const app = express();
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ 
    status: "ok", 
    service: "mcp-shared-terminal",
    version: "0.1.0",
    tmuxSession: TMUX_SESSION,
    projectRoot: PROJECT_ROOT
  });
});

/**
 * MCP Server
 */
const mcpServer = new Server(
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

mcpServer.setRequestHandler(ListToolsRequestSchema, async () => {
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

mcpServer.setRequestHandler(CallToolRequestSchema, async (request) => {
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

/**
 * Streamable HTTP Transport
 * Handles both GET (streaming) and POST (messages) on /mcp
 */
const transport = new StreamableHTTPServerTransport({
  sessionIdGenerator: undefined, // Stateless mode
});

// Initialize transport and start server
(async () => {
  // Connect the server to the transport
  await mcpServer.connect(transport);
  
  // MCP endpoint - handles both GET and POST
  app.all("/mcp", async (req, res) => {
    try {
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("Error handling MCP request:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      }
    }
  });

  const server = app.listen(PORT, () => {
    console.log(`✅ MCP HTTP server running on port ${PORT}`);
    console.log(`📍 MCP endpoint: http://localhost:${PORT}/mcp`);
    console.log(`📍 Health check: http://localhost:${PORT}/health`);
    console.log(`🔧 Project root: ${PROJECT_ROOT}`);
    console.log(`🖥️  tmux session: ${TMUX_SESSION}`);
    console.log(`\nAttach to terminal: tmux attach -t ${TMUX_SESSION}`);
  });

  process.on("SIGINT", () => {
    console.log("\nShutting down gracefully...");
    server.close(() => {
      process.exit(0);
    });
  });
})();

