/**
 * Configuration Module
 * 
 * All configuration constants for the MCP PTY Terminal.
 * No logic here - only constants.
 */

import { existsSync } from "fs";
import { homedir } from "os";

// Server configuration
export const PORT = process.env.PORT || 3333;
export const VERSION = "2.1.0";
export const SERVICE_NAME = "mcp-pty-terminal";

// Shell configuration
export const SHELL = process.env.SHELL || "/bin/zsh";

// Project root configuration
const envProjectRoot = process.env.PROJECT_ROOT;
export const DEFAULT_PROJECT_ROOT = 
  envProjectRoot && existsSync(envProjectRoot) 
    ? envProjectRoot 
    : homedir();

// Command execution configuration
export const COMMAND_TIMEOUT_MS = 300000; // 5 minutes
export const SENTINEL_PREFIX = "__MCP_DONE__";

// PTY configuration
export const PTY_COLS = 200;
export const PTY_ROWS = 50;
export const PTY_TERM = "xterm-256color";
export const BUFFER_MAX_SIZE = 100000;
export const BUFFER_TRIM_SIZE = 50000;

// PTY environment defaults
export const PTY_ENV = {
  // Disable pagers for automation safety
  AWS_PAGER: "",
  PAGER: "cat",
  LESS: "-FRSX",
  GIT_PAGER: "cat",
  // Ensure proper terminal behavior
  TERM: PTY_TERM,
  // Force color support
  FORCE_COLOR: "1",
  CLICOLOR_FORCE: "1"
};
