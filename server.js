import express from "express";
import cors from "cors";
import fs from "fs";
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
const OUTPUT_FILE = "/tmp/mcp-tmux-output.log";
const SENTINEL_PREFIX = "__MCP_DONE__";

if (!PROJECT_ROOT) {
  throw new Error("PROJECT_ROOT env var required");
}

/**
 * Ensure tmux session exists and pipe-pane is attached
 */
function ensureTmux() {
  try {
    execSync(`tmux has-session -t ${TMUX_SESSION}`, { stdio: 'ignore' });
  } catch {
    execSync(`tmux new-session -d -s ${TMUX_SESSION} -c ${PROJECT_ROOT}`);
  }
  
  // Clear previous output file
  fs.writeFileSync(OUTPUT_FILE, "");
  
  // Attach pipe-pane for output capture (captures all pane output to file)
  execSync(
    `tmux pipe-pane -o -t ${TMUX_SESSION} "cat >> ${OUTPUT_FILE}"`,
    { stdio: 'ignore' }
  );
}

/**
 * Get current output file size (used to read only new output)
 */
function getOutputFileSize() {
  try {
    const stats = fs.statSync(OUTPUT_FILE);
    return stats.size;
  } catch {
    return 0;
  }
}

/**
 * Execute command in tmux with sentinel marker
 */
function runInTmux(command, sentinel) {
  // Wrap command with sentinel that includes exit code
  const wrapped = `${command}; echo "${sentinel}$?"`;
  const safe = wrapped.replace(/"/g, '\\"');
  
  execSync(
    `tmux send-keys -t ${TMUX_SESSION} "${safe}" Enter`,
    { stdio: 'ignore' }
  );
}

/**
 * Read output until sentinel is found (with timeout)
 */
async function readUntilSentinel(sentinel, startOffset, timeoutMs = 300000) {
  const startTime = Date.now();
  let buffer = "";
  let exitCode = null;
  
  while (exitCode === null) {
    // Check timeout (default 5 minutes)
    if (Date.now() - startTime > timeoutMs) {
      return {
        output: buffer.trim(),
        exitCode: -1,
        error: "Command timed out"
      };
    }
    
    await new Promise(r => setTimeout(r, 100));
    
    try {
      const fullData = fs.readFileSync(OUTPUT_FILE, "utf8");
      // Only read new data from startOffset
      buffer = fullData.slice(startOffset);
      
      // Look for sentinel with exit code
      const sentinelRegex = new RegExp(`${sentinel}(\\d+)`);
      const match = buffer.match(sentinelRegex);
      
      if (match) {
        exitCode = Number(match[1]);
        // Remove sentinel and everything after from output
        buffer = buffer.split(match[0])[0];
      }
    } catch (err) {
      // File might not exist yet, continue waiting
    }
  }
  
  // Clean up the output:
  // - Remove the echoed command (first line that contains the sentinel wrapper)
  // - Remove any trailing newlines
  let cleanOutput = buffer
    .split('\n')
    .filter(line => !line.includes(sentinel) && !line.includes('echo "' + SENTINEL_PREFIX))
    .join('\n')
    .trim();
  
  return { output: cleanOutput, exitCode };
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
    version: "1.0.0",
    architecture: "tmux-native",
    tmuxSession: TMUX_SESSION,
    projectRoot: PROJECT_ROOT,
    outputFile: OUTPUT_FILE
  });
});

/**
 * MCP Server
 */
const mcpServer = new Server(
  {
    name: "shared-terminal",
    version: "1.0.0",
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
    
    // Generate unique sentinel for this execution
    const sentinel = `${SENTINEL_PREFIX}${Date.now()}_`;
    
    // Record current file position before execution
    const startOffset = getOutputFileSize();
    
    // Execute command in tmux (single source of truth)
    runInTmux(command, sentinel);
    
    // Wait for sentinel and read output
    const result = await readUntilSentinel(sentinel, startOffset);
    
    // Format output for Cursor
    let outputText = `$ ${command}\n\n`;
    
    if (result.output) {
      outputText += result.output;
    }
    
    if (result.error) {
      outputText += `\n[error] ${result.error}`;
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
    console.log(`✅ MCP HTTP server v1.0.0 (tmux-native)`);
    console.log(`📍 MCP endpoint: http://localhost:${PORT}/mcp`);
    console.log(`📍 Health check: http://localhost:${PORT}/health`);
    console.log(`🔧 Project root: ${PROJECT_ROOT}`);
    console.log(`🖥️  tmux session: ${TMUX_SESSION}`);
    console.log(`📄 Output capture: ${OUTPUT_FILE}`);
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

