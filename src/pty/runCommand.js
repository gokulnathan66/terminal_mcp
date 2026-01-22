/**
 * Command Execution
 * 
 * Executes a command in the PTY and waits for completion.
 * Uses sentinel markers to detect command boundaries.
 */

import { COMMAND_TIMEOUT_MS } from "../config/index.js";
import { stripAnsi } from "../utils/stripAnsi.js";
import { 
  createSentinel, 
  createSentinelPattern, 
  wrapCommandWithSentinel,
  buildFullSentinel 
} from "../utils/sentinel.js";

/**
 * Run a command in a PTY managed by PtyManager
 * 
 * @param {PtyManager} ptyManager - The PTY manager instance
 * @param {string} command - The command to execute
 * @param {string} projectRoot - The project root (default: "default")
 * @returns {Promise<{output: string, exitCode: number, projectRoot: string, error?: string}>}
 */
export function runCommand(ptyManager, command, projectRoot = "default") {
  return new Promise((resolve, reject) => {
    const entry = ptyManager.getPty(projectRoot);
    const sentinel = createSentinel();
    const sentinelPattern = createSentinelPattern(sentinel);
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
        
        // Check for sentinel with exit code pattern
        const match = collected.match(sentinelPattern);
        
        if (match && !resolved) {
          resolved = true;
          clearTimeout(timeoutId);
          cleanup();
          
          const exitCode = parseInt(match[1], 10);
          
          // Extract output before the FINAL sentinel (with exit code)
          const fullSentinel = buildFullSentinel(sentinel, exitCode);
          const lastSentinelIdx = collected.lastIndexOf(fullSentinel);
          let output = lastSentinelIdx > 0 
            ? collected.slice(0, lastSentinelIdx) 
            : collected.split(sentinel)[0];
          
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

    // Send command with sentinel
    entry.pty.write(wrapCommandWithSentinel(command, sentinel));
  });
}
