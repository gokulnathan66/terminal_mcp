/**
 * Sentinel Utilities
 * 
 * Helpers for creating and parsing sentinel markers
 * used to detect command boundaries.
 */

import { SENTINEL_PREFIX } from "../config/index.js";

/**
 * Generate a unique sentinel for a command execution
 */
export function createSentinel() {
  return `${SENTINEL_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Create the sentinel pattern regex for matching exit codes
 */
export function createSentinelPattern(sentinel) {
  return new RegExp(`${sentinel}__EXIT__(\\d+)`);
}

/**
 * Build the command with sentinel wrapper
 */
export function wrapCommandWithSentinel(command, sentinel) {
  return `${command}; echo "${sentinel}__EXIT__$?"\n`;
}

/**
 * Build the full sentinel with exit code
 */
export function buildFullSentinel(sentinel, exitCode) {
  return `${sentinel}__EXIT__${exitCode}`;
}
