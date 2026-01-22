/**
 * MCP PTY Terminal Daemon - Main Entry Point
 * 
 * This is the composition root where all dependencies are wired together.
 * This file knows about all modules but contains no business logic.
 */

import { 
  PORT, 
  DEFAULT_PROJECT_ROOT, 
  SHELL, 
  VERSION 
} from "./config/index.js";
import { PtyManager } from "./pty/PtyManager.js";
import { createMcpServer } from "./mcp/server.js";
import { createHttpApp } from "./http/app.js";

// Create PTY Manager
const ptyManager = new PtyManager({
  shell: SHELL,
  defaultRoot: DEFAULT_PROJECT_ROOT,
  onDefaultPtyExit: (exitCode) => process.exit(exitCode || 0)
});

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

// Create MCP Server
const mcpServer = createMcpServer(ptyManager);

// Track server references for shutdown
let server;
let transport;

// Start the server
(async () => {
  try {
    // Create HTTP app with MCP transport
    const httpApp = await createHttpApp(mcpServer, ptyManager);
    server = httpApp.server;
    transport = httpApp.transport;

    // Start listening
    server.listen(PORT, () => {
      console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`  MCP PTY Terminal Daemon v${VERSION}`);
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
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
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
