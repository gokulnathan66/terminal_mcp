#!/usr/bin/env node

/**
 * Terminal MCP CLI
 * 
 * Commands:
 *   start   - Start the Terminal MCP daemon (foreground)
 *   list    - List all active terminals
 *   status  - Check daemon health status
 *   stop    - Stop the daemon (requires PID or finds running one)
 * 
 * Usage:
 *   mcp-terminal start [--port 3333] [--project-root /path]
 *   mcp-terminal list
 *   mcp-terminal status
 *   mcp-terminal stop
 */

import { spawn } from "child_process";
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "fs";
import { homedir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import WebSocket from "ws";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PID_FILE = join(homedir(), ".mcp-terminal.pid");
const DEFAULT_PORT = 3333;

const args = process.argv.slice(2);
const command = args[0] || "help";

// Parse flags
function getFlag(name, defaultValue = null) {
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && args[idx + 1]) {
    return args[idx + 1];
  }
  return defaultValue;
}

function hasFlag(name) {
  return args.includes(`--${name}`);
}

// HTTP request helper
async function fetchJson(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (err) {
    return null;
  }
}

// Commands
async function startDaemon() {
  const port = getFlag("port", DEFAULT_PORT);
  const projectRoot = getFlag("project-root", process.cwd());
  const background = hasFlag("background") || hasFlag("bg");
  
  // Check if already running
  const status = await fetchJson(`http://localhost:${port}/health`);
  if (status) {
    console.log(`Daemon already running on port ${port}`);
    console.log(`  PID: ${status.activeTerminals?.[0]?.pid || "unknown"}`);
    console.log(`  Default root: ${status.defaultProjectRoot}`);
    process.exit(0);
  }

  const env = {
    ...process.env,
    PORT: port.toString(),
    PROJECT_ROOT: projectRoot
  };

  // Server entry point is now in src/index.js
  const serverPath = join(__dirname, "..", "src", "index.js");

  if (background) {
    // Background mode
    const child = spawn("node", [serverPath], {
      detached: true,
      stdio: "ignore",
      env
    });
    
    child.unref();
    
    // Save PID
    writeFileSync(PID_FILE, child.pid.toString());
    
    console.log(`Terminal MCP daemon started in background`);
    console.log(`  PID: ${child.pid}`);
    console.log(`  Port: ${port}`);
    console.log(`  Project root: ${projectRoot}`);
    console.log(`\nTo stop: mcp-terminal stop`);
  } else {
    // Foreground mode - just exec the server
    const child = spawn("node", [serverPath], {
      stdio: "inherit",
      env
    });

    child.on("exit", (code) => {
      process.exit(code || 0);
    });
  }
}

async function listTerminals() {
  const port = getFlag("port", DEFAULT_PORT);
  const data = await fetchJson(`http://localhost:${port}/terminals`);
  
  if (!data) {
    console.log("Daemon not running or unreachable");
    process.exit(1);
  }

  if (!data.terminals || data.terminals.length === 0) {
    console.log("No active terminals");
    return;
  }

  console.log("Active terminals:\n");
  for (const t of data.terminals) {
    console.log(`  ${t.projectRoot}`);
    console.log(`    PID: ${t.pid}`);
    console.log(`    CWD: ${t.cwd}`);
    console.log(`    Created: ${t.createdAt}`);
    console.log();
  }
}

async function showStatus() {
  const port = getFlag("port", DEFAULT_PORT);
  const data = await fetchJson(`http://localhost:${port}/health`);
  
  if (!data) {
    console.log("Daemon not running");
    
    // Check PID file
    if (existsSync(PID_FILE)) {
      const pid = readFileSync(PID_FILE, "utf8").trim();
      console.log(`  (Stale PID file found: ${pid})`);
    }
    process.exit(1);
  }

  console.log("Terminal MCP Daemon");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`  Status: ${data.status}`);
  console.log(`  Version: ${data.version}`);
  console.log(`  Architecture: ${data.architecture}`);
  console.log(`  Shell: ${data.shell}`);
  console.log(`  Default root: ${data.defaultProjectRoot}`);
  console.log(`  Active terminals: ${data.activeTerminals?.length || 0}`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
}

async function stopDaemon() {
  const port = getFlag("port", DEFAULT_PORT);
  
  // Try to find PID from PID file
  let pid = null;
  if (existsSync(PID_FILE)) {
    pid = parseInt(readFileSync(PID_FILE, "utf8").trim(), 10);
  }

  // Check if daemon is running
  const data = await fetchJson(`http://localhost:${port}/health`);
  
  if (!data && !pid) {
    console.log("Daemon not running");
    return;
  }

  // If we have health data, try to get PID from there
  if (data && data.activeTerminals && data.activeTerminals.length > 0) {
    // The daemon PID is the parent of the PTY PIDs
    // We'll send SIGTERM to the process listening on the port
  }

  if (pid) {
    try {
      process.kill(pid, "SIGTERM");
      console.log(`Sent SIGTERM to daemon (PID: ${pid})`);
      
      // Clean up PID file
      unlinkSync(PID_FILE);
    } catch (err) {
      if (err.code === "ESRCH") {
        console.log(`Process ${pid} not found (already stopped)`);
        unlinkSync(PID_FILE);
      } else {
        console.error(`Failed to stop daemon: ${err.message}`);
      }
    }
  } else {
    console.log("Cannot find daemon PID. Try killing manually:");
    console.log(`  lsof -i :${port} -t | xargs kill`);
  }
}

async function attachTerminal() {
  const port = getFlag("port", DEFAULT_PORT);
  const useDefault = hasFlag("default") || hasFlag("d");
  const projectRoot = useDefault ? "default" : getFlag("project-root", process.cwd());
  
  // Check if daemon is running
  const status = await fetchJson(`http://localhost:${port}/health`);
  if (!status) {
    console.log("Daemon not running. Start with: mcp-terminal start --bg");
    process.exit(1);
  }

  // Resolve display name
  const displayRoot = useDefault ? status.defaultProjectRoot : projectRoot;
  
  const wsUrl = `ws://localhost:${port}/attach?projectRoot=${encodeURIComponent(projectRoot)}`;
  
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`  Attaching to: ${displayRoot}${useDefault ? " (default)" : ""}`);
  console.log(`  Detach: type 'exit' or press Ctrl+\\ (backslash)`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
  
  const ws = new WebSocket(wsUrl);
  
  // Set up raw mode for stdin
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }
  process.stdin.resume();
  
  // Track escape sequence for ~. detach (like SSH)
  let lastWasNewline = true;
  let lastWasTilde = false;
  
  // Send terminal size on connect and resize
  function sendSize() {
    if (ws.readyState === WebSocket.OPEN && process.stdout.isTTY) {
      const { rows, columns } = process.stdout;
      ws.send(`\x1b[8;${rows};${columns}t`);
    }
  }
  
  ws.on("open", () => {
    sendSize();
  });
  
  // Handle resize
  process.stdout.on("resize", sendSize);
  
  // Forward stdin to WebSocket
  process.stdin.on("data", (data) => {
    const str = data.toString();
    
    // Check for Ctrl+\ (0x1c) - SIGQUIT, reliable detach key
    if (str.includes("\x1c")) {
      console.log("\n\nDetached from terminal. (Terminal still running)");
      cleanup();
      process.exit(0);
    }
    
    // Check for Ctrl+] (0x1d) - alternative detach
    if (str.includes("\x1d")) {
      console.log("\n\nDetached from terminal. (Terminal still running)");
      cleanup();
      process.exit(0);
    }
    
    // Check for ~. sequence (like SSH) - must be after newline
    if (lastWasNewline && str === "~") {
      lastWasTilde = true;
      // Don't send yet, wait for next char
      return;
    }
    
    if (lastWasTilde) {
      lastWasTilde = false;
      if (str === ".") {
        console.log("\n\nDetached from terminal. (Terminal still running)");
        cleanup();
        process.exit(0);
      } else {
        // Send the buffered ~ and current char
        if (ws.readyState === WebSocket.OPEN) {
          ws.send("~" + str);
        }
        lastWasNewline = (str === "\r" || str === "\n");
        return;
      }
    }
    
    lastWasNewline = (str === "\r" || str === "\n");
    
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(data);
    }
  });
  
  // Forward WebSocket output to stdout
  ws.on("message", (data) => {
    process.stdout.write(data.toString());
  });
  
  ws.on("close", () => {
    console.log("\nConnection closed.");
    cleanup();
    process.exit(0);
  });
  
  ws.on("error", (err) => {
    console.error(`\nConnection error: ${err.message}`);
    cleanup();
    process.exit(1);
  });
  
  function cleanup() {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.stdin.pause();
    ws.close();
  }
  
  // Handle process signals
  process.on("SIGINT", () => {
    // Forward Ctrl+C to PTY instead of exiting
    if (ws.readyState === WebSocket.OPEN) {
      ws.send("\x03");
    }
  });
  
  process.on("SIGTERM", () => {
    cleanup();
    process.exit(0);
  });
}

async function execCommand() {
  const port = getFlag("port", DEFAULT_PORT);
  const projectRoot = getFlag("project-root", process.cwd());
  
  // Get command from remaining args (everything after 'exec' that's not a flag)
  // The command should be the first non-flag argument after 'exec'
  const cmdIdx = args.indexOf("exec") + 1;
  let cmd = "";
  
  // Find the command (first arg after 'exec' that isn't a flag)
  for (let i = cmdIdx; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      i++; // skip the flag's value
      continue;
    }
    // This is our command - take just this one argument (which may be quoted)
    cmd = args[i];
    break;
  }

  if (!cmd) {
    console.error("Usage: mcp-terminal exec '<command>' [--project-root /path]");
    console.error("Example: mcp-terminal exec 'npm install' --project-root ~/myproject");
    process.exit(1);
  }

  // Check if daemon is running
  const status = await fetchJson(`http://localhost:${port}/health`);
  if (!status) {
    console.log("Daemon not running. Start with: mcp-terminal start --bg");
    process.exit(1);
  }

  // Call the MCP execute endpoint via HTTP
  try {
    const response = await fetch(`http://localhost:${port}/exec`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        command: cmd,
        projectRoot: projectRoot
      }),
      signal: AbortSignal.timeout(300000) // 5 min timeout
    });

    if (!response.ok) {
      console.error(`HTTP error: ${response.status}`);
      process.exit(1);
    }

    const result = await response.json();
    console.log(result.output);
    process.exit(result.exitCode || 0);
  } catch (err) {
    console.error(`Failed to execute command: ${err.message}`);
    process.exit(1);
  }
}

function showHelp() {
  console.log(`
Terminal MCP CLI

Usage:
  mcp-terminal <command> [options]

Commands:
  start     Start the Terminal MCP daemon
  attach    Connect to a terminal interactively (like tmux attach)
  exec      Execute a command in a project's terminal
  list      List all active terminals
  status    Check daemon health status
  stop      Stop the daemon

Options for 'start':
  --port <number>          Port to listen on (default: 3333)
  --project-root <path>    Default project root (default: current directory)
  --background, --bg       Run in background

Options for 'attach':
  --default, -d            Attach to the daemon's default terminal
  --project-root <path>    Project root to attach to (default: current directory)
                           Creates a new terminal if one doesn't exist
  Detach keys: Ctrl+\\ (backslash), ~. (tilde dot after Enter), or type 'exit'

Options for 'exec':
  --project-root <path>    Project root for command (default: current directory)
                           Creates a new terminal if one doesn't exist

Options for all commands:
  --port <number>          Port where daemon is running

Examples:
  mcp-terminal start --bg
  mcp-terminal attach                                  # Attach to terminal for current directory
  mcp-terminal attach --default                        # Attach to daemon's default terminal
  mcp-terminal attach --project-root ~/other-project  # Attach to specific project
  mcp-terminal exec 'npm install'
  mcp-terminal exec 'git status' --project-root ~/other-project
  mcp-terminal list
  mcp-terminal status
  mcp-terminal stop
`);
}

// Main
switch (command) {
  case "start":
    await startDaemon();
    break;
  case "attach":
    await attachTerminal();
    break;
  case "exec":
    await execCommand();
    break;
  case "list":
    await listTerminals();
    break;
  case "status":
    await showStatus();
    break;
  case "stop":
    await stopDaemon();
    break;
  case "help":
  case "--help":
  case "-h":
    showHelp();
    break;
  default:
    console.error(`Unknown command: ${command}`);
    showHelp();
    process.exit(1);
}
