/**
 * MCP Server Wiring
 * 
 * Sets up the MCP server with tool definitions and handlers.
 * No business logic here - only protocol wiring.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { 
  ListToolsRequestSchema, 
  CallToolRequestSchema 
} from "@modelcontextprotocol/sdk/types.js";

import { listTools } from "./tools.js";
import { createHandlers } from "./handlers.js";
import { VERSION } from "../config/index.js";

/**
 * Create and configure an MCP server
 * 
 * @param {PtyManager} ptyManager - The PTY manager instance
 * @returns {Server} - The configured MCP server
 */
export function createMcpServer(ptyManager) {
  const server = new Server(
    {
      name: "pty-terminal",
      version: VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Register tool listing handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: listTools()
    };
  });

  // Register tool execution handler
  server.setRequestHandler(
    CallToolRequestSchema, 
    createHandlers(ptyManager)
  );

  return server;
}
