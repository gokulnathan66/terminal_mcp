import express from "express";
import cors from "cors";
import pty from "@lydell/node-pty";
import { existsSync } from "fs";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";

/**
 * CONFIG
 */
const PROJECT_ROOT = process.env.PROJECT_ROOT;
const PORT = process.env.PORT || 3333;
const SENTINEL_PREFIX = "__MCP_DONE__";
const COMMAND_TIMEOUT_MS = 300000; // 5 minutes

// Use absolute path for shell to avoid posix_spawnp issues
const SHELL = "/bin/zsh";

if (!PROJECT_ROOT) {
  throw new Error("PROJECT_ROOT env var required");
}

// Verify PROJECT_ROOT exists
if (!existsSync(PROJECT_ROOT)) {
  throw new Error(`PROJECT_ROOT does not exist: ${PROJECT_ROOT}`);
}

/**
 * PTY SETUP
 * 
 * Spawns a real pseudo-terminal shell that:
 * - Provides full interactivity (vim, less, aws sso, ssh)
 * - Maintains environment state across commands
 * - Streams raw output (not screen state like tmux)
 */
let ptyProcess;
try {
  ptyProcess = pty.spawn(SHELL, [], {
    name: "xterm-256color",
    cols: 200,
    rows: 50,
    cwd: PROJECT_ROOT,
    env: {
      ...process.env,
      // Disable pagers for automation safety
      AWS_PAGER: "",
      PAGER: "cat",
      LESS: "-FRSX",
      GIT_PAGER: "cat",
      // Ensure proper terminal behavior
      TERM: "xterm-256color",
      // Force color support
      FORCE_COLOR: "1",
      CLICOLOR_FORCE: "1"
    }
  });
  console.log(`PTY spawned successfully (PID: ${ptyProcess.pid})`);
} catch (err) {
  console.error("Failed to spawn PTY:");
  console.error("  Shell:", SHELL);
  console.error("  CWD:", PROJECT_ROOT);
  console.error("  Error:", err.message);
  console.error("\nTry running: npm rebuild node-pty");
  process.exit(1);
}

// Output buffer and command waiters
let outputBuffer = "";
let commandWaiters = [];

// Handle PTY output
ptyProcess.onData((data) => {
  outputBuffer += data;
  
  // Forward to stdout for human interaction
  process.stdout.write(data);
  
  // Notify any waiting command handlers
  commandWaiters.forEach(waiter => waiter.onData(data));
});

// Handle PTY exit
ptyProcess.onExit(({ exitCode, signal }) => {
  console.log(`\nPTY process exited (code: ${exitCode}, signal: ${signal})`);
  process.exit(exitCode || 0);
});

// Forward stdin to PTY for human interaction
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();
process.stdin.on("data", (data) => {
  ptyProcess.write(data.toString());
});

/**
 * ANSI CLEANUP
 * 
 * Strips ANSI escape codes for clean machine output.
 * Keeps the actual content, removes formatting.
 */
function stripAnsi(str) {
  // Remove all ANSI escape sequences
  return str
    // Standard ANSI escape codes
    .replace(/\x1B\[[0-9;]*[A-Za-z]/g, "")
    // OSC sequences (title changes, hyperlinks, etc.)
    .replace(/\x1B\][^\x07]*\x07/g, "")
    // Other escape sequences
    .replace(/\x1B[PX^_].*?\x1B\\/g, "")
    .replace(/\x1B\[[\?]?[0-9;]*[hlsr]/g, "")
    // Carriage returns (cursor movement)
    .replace(/\r/g, "");
}

/**
 * COMMAND EXECUTION
 * 
 * Executes a command in the PTY and waits for completion.
 * Uses sentinel markers to detect command boundaries.
 */
function runCommand(command) {
  return new Promise((resolve, reject) => {
    const sentinel = `${SENTINEL_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    let collected = "";
    let resolved = false;

    // Set up timeout
    const timeoutId = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        cleanup();
        resolve({
          output: stripAnsi(collected).trim(),
          exitCode: -1,
          error: `Command timed out after ${COMMAND_TIMEOUT_MS / 1000} seconds`
        });
      }
    }, COMMAND_TIMEOUT_MS);

    const waiter = {
      onData: (data) => {
        collected += data;
        
        // Check for sentinel with exit code pattern: __MCP_DONE__timestamp_random__EXIT__exitcode
        const sentinelPattern = new RegExp(`${sentinel}__EXIT__(\\d+)`);
        const match = collected.match(sentinelPattern);
        
        if (match && !resolved) {
          resolved = true;
          clearTimeout(timeoutId);
          cleanup();
          
          const exitCode = parseInt(match[1], 10);
          
          // Extract output before the FINAL sentinel (with exit code)
          // The sentinel appears twice: once in the echoed command, once after output
          const fullSentinel = `${sentinel}__EXIT__${exitCode}`;
          const lastSentinelIdx = collected.lastIndexOf(fullSentinel);
          let output = lastSentinelIdx > 0 ? collected.slice(0, lastSentinelIdx) : collected.split(sentinel)[0];
          
          // Remove the echoed command line (first occurrence)
          const lines = output.split('\n');
          const cleanLines = [];
          let foundCommand = false;
          
          for (const line of lines) {
            const strippedLine = stripAnsi(line);
            // Skip lines that contain our wrapped command or sentinel
            if (!foundCommand && (strippedLine.includes(command.slice(0, 50)) || strippedLine.includes('echo "'))) {
              foundCommand = true;
              continue;
            }
            cleanLines.push(line);
          }
          
          output = cleanLines.join('\n');
          
          resolve({
            output: stripAnsi(output).trim(),
            exitCode
          });
        }
      }
    };

    const cleanup = () => {
      commandWaiters = commandWaiters.filter(w => w !== waiter);
    };

    commandWaiters.push(waiter);

    // Send command with sentinel that includes exit code
    // The sentinel format: sentinel__EXIT__$? 
    ptyProcess.write(`${command}; echo "${sentinel}__EXIT__$?"\n`);
  });
}

/**
 * INTERRUPT COMMAND
 * 
 * Sends Ctrl+C to interrupt running command
 */
function interruptCommand() {
  ptyProcess.write("\x03"); // Ctrl+C
}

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
    service: "mcp-pty-terminal",
    version: "2.0.0",
    architecture: "pty-native",
    shell: SHELL,
    projectRoot: PROJECT_ROOT,
    pid: ptyProcess.pid
  });
});

/**
 * MCP Server
 */
const mcpServer = new Server(
  {
    name: "pty-terminal",
    version: "2.0.0",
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
          properties: {},
          required: []
        }
      }
    ]
  };
});

mcpServer.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "execute") {
    const command = args.command;
    
    const result = await runCommand(command);
    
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

  if (name === "interrupt") {
    interruptCommand();
    return {
      content: [
        {
          type: "text",
          text: "Sent Ctrl+C interrupt signal to terminal"
        }
      ]
    };
  }

  throw new Error(`Unknown tool: ${name}`);
});

/**
 * Streamable HTTP Transport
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
    console.log(`\n✅ MCP PTY Server v2.0.0`);
    console.log(`📍 MCP endpoint: http://localhost:${PORT}/mcp`);
    console.log(`📍 Health check: http://localhost:${PORT}/health`);
    console.log(`🔧 Project root: ${PROJECT_ROOT}`);
    console.log(`🐚 Shell: ${SHELL}`);
    console.log(`📟 PTY PID: ${ptyProcess.pid}`);
    console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`Interactive terminal ready. Type commands below.`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
  });
})();

/**
 * Graceful shutdown handler
 */
async function shutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down gracefully...`);
  
  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10000);

  try {
    // Kill PTY process
    if (ptyProcess) {
      ptyProcess.kill();
      console.log("PTY process terminated");
    }

    // Close HTTP server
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
