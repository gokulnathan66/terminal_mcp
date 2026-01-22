/**
 * MCP Tool Handlers
 * 
 * Contains the execution logic for each MCP tool.
 */

import { runCommand } from "../pty/runCommand.js";
import { interrupt } from "../pty/interrupt.js";

/**
 * Create the MCP tool handler function
 * 
 * @param {PtyManager} ptyManager - The PTY manager instance
 * @returns {Function} - The request handler function
 */
export function createHandlers(ptyManager) {
  return async (request) => {
    const { name, arguments: args } = request.params;

    if (name === "execute") {
      return handleExecute(ptyManager, args);
    }

    if (name === "interrupt") {
      return handleInterrupt(ptyManager, args);
    }

    if (name === "list_terminals") {
      return handleListTerminals(ptyManager);
    }

    throw new Error(`Unknown tool: ${name}`);
  };
}

/**
 * Handle the 'execute' tool
 */
async function handleExecute(ptyManager, args) {
  const command = args.command;
  const projectRoot = args.projectRoot || "default";
  
  const result = await runCommand(ptyManager, command, projectRoot);
  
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

/**
 * Handle the 'interrupt' tool
 */
function handleInterrupt(ptyManager, args) {
  const projectRoot = args.projectRoot || "default";
  interrupt(ptyManager, projectRoot);
  
  return {
    content: [
      {
        type: "text",
        text: `Sent Ctrl+C interrupt signal to terminal (${projectRoot})`
      }
    ]
  };
}

/**
 * Handle the 'list_terminals' tool
 */
function handleListTerminals(ptyManager) {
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
