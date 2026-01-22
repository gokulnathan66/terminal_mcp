import express from "express";
import cors from "cors";
import pty from "@lydell/node-pty";
import { existsSync } from "fs";
import { homedir } from "os";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";

/**
 * CONFIG
 */
const DEFAULT_PROJECT_ROOT = process.env.PROJECT_ROOT || homedir();
const PORT = process.env.PORT || 3333;
const SENTINEL_PREFIX = "__MCP_DONE__";
const COMMAND_TIMEOUT_MS = 300000; // 5 minutes

// Use absolute path for shell to avoid posix_spawnp issues
const SHELL = process.env.SHELL || "/bin/zsh";

// Verify default project root exists (use home if not)
if (!existsSync(DEFAULT_PROJECT_ROOT)) {
  console.warn(`PROJECT_ROOT does not exist: ${DEFAULT_PROJECT_ROOT}, using home directory`);
}

/**
 * PTY MANAGER
 * 
 * Manages multiple PTY instances, one per project root.
 * Supports:
 * - On-demand PTY creation per project
 * - Persistent PTYs that survive between commands
 * - Default PTY for human interaction
 */
class PtyManager {
  constructor() {
    this.ptys = new Map();
    this.defaultPty = null;
  }

  /**
   * Get or create a PTY for a project root
   */
  getPty(projectRoot = "default") {
    const key = projectRoot === "default" ? DEFAULT_PROJECT_ROOT : projectRoot;
    
    if (this.ptys.has(key)) {
      const entry = this.ptys.get(key);
      // Check if PTY is still alive
      try {
        process.kill(entry.pty.pid, 0); // Check if process exists
        return entry;
      } catch {
        // PTY died, remove and recreate
        this.ptys.delete(key);
      }
    }

    // Verify directory exists
    const cwd = existsSync(key) ? key : DEFAULT_PROJECT_ROOT;
    
    const ptyProcess = pty.spawn(SHELL, [], {
      name: "xterm-256color",
      cols: 200,
      rows: 50,
      cwd: cwd,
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

    const isDefaultPty = projectRoot === "default" || key === DEFAULT_PROJECT_ROOT;
    
    const entry = {
      pty: ptyProcess,
      cwd: cwd,
      key: key,
      isDefault: isDefaultPty,
      buffer: "",
      commandWaiters: [],    // For MCP exec commands
      attachListeners: [],   // For WebSocket attach (isolated)
      createdAt: new Date().toISOString()
    };

    // Handle PTY output
    ptyProcess.onData((data) => {
      entry.buffer += data;
      
      // Limit buffer size to prevent memory issues
      if (entry.buffer.length > 100000) {
        entry.buffer = entry.buffer.slice(-50000);
      }
      
      // Forward to stdout only for default PTY when running in foreground
      if (isDefaultPty && process.stdout.isTTY) {
        process.stdout.write(data);
      }
      
      // Notify MCP command waiters
      entry.commandWaiters.forEach(waiter => waiter.onData(data));
      
      // Notify WebSocket attach listeners (separate from command waiters)
      entry.attachListeners.forEach(listener => listener(data));
    });

    // Handle PTY exit
    ptyProcess.onExit(({ exitCode, signal }) => {
      console.log(`\nPTY exited for ${key} (code: ${exitCode}, signal: ${signal})`);
      this.ptys.delete(key);
      
      // If default PTY exits, exit the daemon
      if (projectRoot === "default" || key === DEFAULT_PROJECT_ROOT) {
        console.log("Default PTY exited, shutting down...");
        process.exit(exitCode || 0);
      }
    });

    this.ptys.set(key, entry);
    console.log(`PTY spawned for ${key} (PID: ${ptyProcess.pid})`);
    
    // Track default PTY
    if (projectRoot === "default" || key === DEFAULT_PROJECT_ROOT) {
      this.defaultPty = entry;
    }

    return entry;
  }

  /**
   * List all active PTYs
   */
  listPtys() {
    return Array.from(this.ptys.entries()).map(([key, entry]) => ({
      projectRoot: key,
      pid: entry.pty.pid,
      cwd: entry.cwd,
      createdAt: entry.createdAt
    }));
  }

  /**
   * Kill a PTY by project root
   */
  killPty(projectRoot) {
    const entry = this.ptys.get(projectRoot);
    if (entry) {
      entry.pty.kill();
      this.ptys.delete(projectRoot);
      return true;
    }
    return false;
  }

  /**
   * Kill all PTYs
   */
  killAll() {
    for (const [key, entry] of this.ptys) {
      entry.pty.kill();
    }
    this.ptys.clear();
  }
}

const ptyManager = new PtyManager();

// Initialize default PTY for human interaction
const defaultPtyEntry = ptyManager.getPty("default");

// Forward stdin to default PTY for human interaction
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();
process.stdin.on("data", (data) => {
  if (defaultPtyEntry && defaultPtyEntry.pty) {
    defaultPtyEntry.pty.write(data.toString());
  }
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
function runCommand(command, projectRoot = "default") {
  return new Promise((resolve, reject) => {
    const entry = ptyManager.getPty(projectRoot);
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
            exitCode,
            projectRoot: entry.cwd
          });
        }
      }
    };

    const cleanup = () => {
      entry.commandWaiters = entry.commandWaiters.filter(w => w !== waiter);
    };

    entry.commandWaiters.push(waiter);

    // Send command with sentinel that includes exit code
    // The sentinel format: sentinel__EXIT__$? 
    entry.pty.write(`${command}; echo "${sentinel}__EXIT__$?"\n`);
  });
}

/**
 * INTERRUPT COMMAND
 * 
 * Sends Ctrl+C to interrupt running command in a specific PTY
 */
function interruptCommand(projectRoot = "default") {
  const entry = ptyManager.getPty(projectRoot);
  entry.pty.write("\x03"); // Ctrl+C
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
    version: "2.1.0",
    architecture: "multi-pty-daemon",
    shell: SHELL,
    defaultProjectRoot: DEFAULT_PROJECT_ROOT,
    activeTerminals: ptyManager.listPtys()
  });
});

// List terminals endpoint (for CLI)
app.get("/terminals", (req, res) => {
  res.json({
    terminals: ptyManager.listPtys()
  });
});

// Execute command endpoint (for CLI)
app.post("/exec", async (req, res) => {
  const { command, projectRoot } = req.body;
  
  if (!command) {
    return res.status(400).json({ error: "command is required" });
  }

  try {
    const result = await runCommand(command, projectRoot || "default");
    res.json({
      output: result.output,
      exitCode: result.exitCode,
      projectRoot: result.projectRoot,
      error: result.error
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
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
    ]
  };
});

mcpServer.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "execute") {
    const command = args.command;
    const projectRoot = args.projectRoot || "default";
    
    const result = await runCommand(command, projectRoot);
    
    // Format output for Cursor
    let outputText = `$ ${command}\n`;
    outputText += `[cwd: ${result.projectRoot}]\n\n`;
    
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
    const projectRoot = args.projectRoot || "default";
    interruptCommand(projectRoot);
    return {
      content: [
        {
          type: "text",
          text: `Sent Ctrl+C interrupt signal to terminal (${projectRoot})`
        }
      ]
    };
  }

  if (name === "list_terminals") {
    const terminals = ptyManager.listPtys();
    
    if (terminals.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: "No active terminals"
          }
        ]
      };
    }

    const output = terminals.map(t => 
      `- ${t.projectRoot}\n  PID: ${t.pid}\n  CWD: ${t.cwd}\n  Created: ${t.createdAt}`
    ).join("\n\n");

    return {
      content: [
        {
          type: "text",
          text: `Active terminals:\n\n${output}`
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
let wss;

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

  // Create HTTP server for both Express and WebSocket
  server = createServer(app);
  
  // WebSocket server for terminal attach
  wss = new WebSocketServer({ server, path: "/attach" });
  
  wss.on("connection", (ws, req) => {
    // Parse project root from query string
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const projectRoot = url.searchParams.get("projectRoot") || "default";
    
    console.log(`\n[attach] Client connected for: ${projectRoot}`);
    
    // Get or create PTY for this project
    const entry = ptyManager.getPty(projectRoot);
    
    // Send current buffer (recent output)
    if (entry.buffer) {
      ws.send(entry.buffer.slice(-10000)); // Last 10KB
    }
    
    // Forward PTY output to WebSocket (use attachListeners, NOT commandWaiters)
    const attachListener = (data) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(data);
      }
    };
    entry.attachListeners.push(attachListener);
    
    // Forward WebSocket input to PTY
    ws.on("message", (message) => {
      const data = message.toString();
      
      // Handle resize messages
      if (data.startsWith("\x1b[8;")) {
        const match = data.match(/\x1b\[8;(\d+);(\d+)t/);
        if (match) {
          const rows = parseInt(match[1], 10);
          const cols = parseInt(match[2], 10);
          entry.pty.resize(cols, rows);
          return;
        }
      }
      
      entry.pty.write(data);
    });
    
    // Cleanup on disconnect
    ws.on("close", () => {
      console.log(`[attach] Client disconnected from: ${projectRoot}`);
      entry.attachListeners = entry.attachListeners.filter(l => l !== attachListener);
    });
    
    ws.on("error", (err) => {
      console.error(`[attach] WebSocket error:`, err.message);
    });
  });

  server.listen(PORT, () => {
    console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`  MCP PTY Terminal Daemon v2.1.0`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`  MCP endpoint:  http://localhost:${PORT}/mcp`);
    console.log(`  Health check:  http://localhost:${PORT}/health`);
    console.log(`  Terminals API: http://localhost:${PORT}/terminals`);
    console.log(`  Attach (WS):   ws://localhost:${PORT}/attach`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`  Default root: ${DEFAULT_PROJECT_ROOT}`);
    console.log(`  Shell: ${SHELL}`);
    console.log(`  Default PTY PID: ${defaultPtyEntry.pty.pid}`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`  Architecture: Multi-PTY Daemon`);
    console.log(`  - On-demand PTY per project root`);
    console.log(`  - Human + Cursor share terminals`);
    console.log(`  - Attach via: mcp-terminal attach`);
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
    // Kill all PTY processes
    ptyManager.killAll();
    console.log("All PTY processes terminated");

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
