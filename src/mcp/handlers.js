/**
 * MCP Tool Handlers
 * 
 * Contains the execution logic for each MCP tool.
 */

import { runCommand } from "../pty/runCommand.js";
import { interrupt } from "../pty/interrupt.js";
import { stripAnsi } from "../utils/stripAnsi.js";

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

    if (name === "read_terminal") {
      return handleReadTerminal(ptyManager, args);
    }

    if (name === "execute2") {
      return handleExecute2(ptyManager, args);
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

/**
 * Handle the 'read_terminal' tool
 * 
 * Reads terminal output history without executing any command.
 * Uses the Terminal Event Journal for reliable history.
 */
function handleReadTerminal(ptyManager, args) {
  const projectRoot = args.projectRoot || "default";
  const maxChars = args.maxChars || 8000;
  const mode = args.mode || "tail";
  
  const entry = ptyManager.getPty(projectRoot);
  const journal = entry.journal;
  const stats = journal.stats();
  
  let output;
  let readInfo;
  
  if (mode === "tail") {
    // Get most recent output
    output = journal.tail(maxChars);
    readInfo = `[mode: tail, showing last ${output.length} chars]`;
  } else if (mode === "since_last") {
    // Get output since last read_terminal call
    const result = journal.readSince("read_terminal", maxChars);
    output = result.output;
    readInfo = `[mode: since_last, ${result.entryCount} entries, next_index: ${result.nextIndex}]`;
  } else {
    // Full mode - read from oldest available
    const result = journal.read({ sinceIndex: 0, maxChars });
    output = result.output;
    readInfo = `[mode: full, ${result.entryCount}/${result.totalEntries} entries]`;
  }
  
  const cleanOutput = stripAnsi(output);
  
  let text = `━━━ Terminal Output ━━━\n`;
  text += `[project: ${entry.cwd}]\n`;
  text += `[journal: ${stats.entryCount} entries, ${stats.totalSize} bytes]\n`;
  text += `${readInfo}\n`;
  text += `━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  
  if (cleanOutput.trim()) {
    text += cleanOutput;
  } else {
    text += "(no output)";
  }

  return {
    content: [
      {
        type: "text",
        text: text.trim()
      }
    ]
  };
}

/**
 * Handle the 'execute2' tool
 * 
 * Context-aware execution that shows:
 * 1. What happened BEFORE the command (human activity, etc.)
 * 2. The command execution result
 */
async function handleExecute2(ptyManager, args) {
  const command = args.command;
  const projectRoot = args.projectRoot || "default";
  const contextChars = args.contextChars || 2000;
  
  const entry = ptyManager.getPty(projectRoot);
  const journal = entry.journal;
  
  // 1. Read context BEFORE execution (what happened since last execute2)
  const beforeResult = journal.read({
    sinceIndex: entry.lastExecuteIndex || 0,
    maxChars: contextChars
  });
  const contextBefore = stripAnsi(beforeResult.output).trim();
  
  // Mark current position as start of execution
  const preExecuteIndex = journal.globalIndex;
  
  // 2. Execute the command
  const result = await runCommand(ptyManager, command, projectRoot);
  
  // 3. Update last execute index for next call
  entry.lastExecuteIndex = journal.globalIndex;
  
  // 4. Format output with context
  let outputText = "";
  
  // Show context if there's any meaningful content
  if (contextBefore && contextBefore.length > 10) {
    outputText += `━━━ Terminal Context (before execution) ━━━\n`;
    outputText += `[${contextBefore.length} chars since last execute2]\n\n`;
    outputText += contextBefore;
    outputText += `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  }
  
  // Show execution result
  outputText += `$ ${command}\n`;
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
