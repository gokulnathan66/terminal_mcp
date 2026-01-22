/**
 * PTY Manager
 * 
 * Manages multiple PTY instances, one per project root.
 * Supports:
 * - On-demand PTY creation per project
 * - Persistent PTYs that survive between commands
 * - Default PTY for human interaction
 * - Terminal Event Journal for full output history
 */

import pty from "@lydell/node-pty";
import { existsSync } from "fs";
import {
  SHELL,
  DEFAULT_PROJECT_ROOT,
  PTY_COLS,
  PTY_ROWS,
  PTY_TERM,
  PTY_ENV,
  BUFFER_MAX_SIZE,
  BUFFER_TRIM_SIZE
} from "../config/index.js";
import { TerminalEventJournal } from "./TerminalEventJournal.js";

export class PtyManager {
  constructor(options = {}) {
    this.shell = options.shell || SHELL;
    this.defaultRoot = options.defaultRoot || DEFAULT_PROJECT_ROOT;
    this.ptys = new Map();
    this.defaultPty = null;
    this.onDefaultPtyExit = options.onDefaultPtyExit || (() => process.exit(0));
  }

  /**
   * Get or create a PTY for a project root
   */
  getPty(projectRoot = "default") {
    const key = projectRoot === "default" ? this.defaultRoot : projectRoot;
    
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
    const cwd = existsSync(key) ? key : this.defaultRoot;
    
    const ptyProcess = pty.spawn(this.shell, [], {
      name: PTY_TERM,
      cols: PTY_COLS,
      rows: PTY_ROWS,
      cwd: cwd,
      env: {
        ...process.env,
        ...PTY_ENV
      }
    });

    const isDefaultPty = projectRoot === "default" || key === this.defaultRoot;
    
    const entry = {
      pty: ptyProcess,
      cwd: cwd,
      key: key,
      isDefault: isDefaultPty,
      buffer: "",
      journal: new TerminalEventJournal({ maxSize: BUFFER_MAX_SIZE * 5 }), // 500KB journal
      lastExecuteIndex: 0,  // Track last execute2 read position
      commandWaiters: [],    // For MCP exec commands
      attachListeners: [],   // For WebSocket attach (isolated)
      createdAt: new Date().toISOString()
    };

    // Handle PTY output
    ptyProcess.onData((data) => {
      // Append to journal FIRST (source of truth)
      entry.journal.append(data);
      
      // Legacy buffer (for backwards compatibility)
      entry.buffer += data;
      if (entry.buffer.length > BUFFER_MAX_SIZE) {
        entry.buffer = entry.buffer.slice(-BUFFER_TRIM_SIZE);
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
      
      // If default PTY exits, trigger callback
      if (isDefaultPty) {
        console.log("Default PTY exited, shutting down...");
        this.onDefaultPtyExit(exitCode);
      }
    });

    this.ptys.set(key, entry);
    console.log(`PTY spawned for ${key} (PID: ${ptyProcess.pid})`);
    
    // Track default PTY
    if (isDefaultPty) {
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
