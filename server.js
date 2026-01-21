import express from "express";
import cors from "cors";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { execSync, spawn } from "child_process";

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

/**
 * Run command and capture output (v0.2 - Core execution)
 */
function runCommand(command) {
  return new Promise((resolve) => {
    const child = spawn(command, {
      cwd: PROJECT_ROOT,
      shell: true,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = "";
    let stderr = "";

    // Set encoding to get strings instead of buffers
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on("data", (data) => {
      stdout += data;
    });

    child.stderr.on("data", (data) => {
      stderr += data;
    });

    child.on("close", (code) => {
      resolve({
        stdout,
        stderr,
        exitCode: code
      });
    });

    child.on("error", (err) => {
      resolve({
        stdout,
        stderr: stderr + `\nError spawning process: ${err.message}`,
        exitCode: 1
      });
    });
  });
}

/**
 * Mirror command to tmux for human visibility (v0.2 - Secondary)
 */
function mirrorToTmux(command) {
  try {
    const safe = command.replace(/"/g, '\\"');
    execSync(
      `tmux send-keys -t ${TMUX_SESSION} "cd ${PROJECT_ROOT} && ${safe}" Enter`,
      { stdio: 'ignore' }
    );
  } catch (err) {
    // Silently fail if tmux is not available - captured execution is primary
    console.warn(`Warning: Could not mirror to tmux: ${err.message}`);
  }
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
    version: "0.2.0",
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
    version: "0.2.0",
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
    
    // 1️⃣ Run & capture output (primary)
    const result = await runCommand(command);

    // 2️⃣ Mirror to tmux for human visibility (secondary)
    mirrorToTmux(command);

    // 3️⃣ Return output to Cursor
    let outputText = `$ ${command}\n\n`;
    
    if (result.stdout) {
      outputText += result.stdout;
    }
    
    if (result.stderr) {
      outputText += `\n[stderr]\n${result.stderr}`;
    }
    
    outputText += `\n\n(exit code: ${result.exitCode})`;

    return {
      content: [
        {
          type: "text",
          text: outputText.trim()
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
let server;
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

  server = app.listen(PORT, () => {
    console.log(`✅ MCP HTTP server running on port ${PORT}`);
    console.log(`📍 MCP endpoint: http://localhost:${PORT}/mcp`);
    console.log(`📍 Health check: http://localhost:${PORT}/health`);
    console.log(`🔧 Project root: ${PROJECT_ROOT}`);
    console.log(`🖥️  tmux session: ${TMUX_SESSION}`);
    console.log(`\nAttach to terminal: tmux attach -t ${TMUX_SESSION}`);
  });
})();

// Graceful shutdown handler
async function shutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down gracefully...`);
  
  // Set a timeout to force exit if shutdown takes too long
  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10000); // 10 second timeout

  try {
    // Close HTTP server (stops accepting new connections)
    if (server) {
      await new Promise((resolve) => {
        server.close(() => {
          console.log("HTTP server closed");
          resolve();
        });
      });
    }

    // Close MCP server and transport
    if (mcpServer) {
      await mcpServer.close();
      console.log("MCP server closed");
    }

    if (transport) {
      await transport.close();
      console.log("Transport closed");
    }

    clearTimeout(forceExitTimer);
    console.log("Shutdown complete");
    process.exit(0);
  } catch (error) {
    console.error("Error during shutdown:", error);
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

// Handle shutdown signals
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

