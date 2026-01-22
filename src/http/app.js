/**
 * HTTP App Factory
 * 
 * Creates and configures the Express application.
 */

import express from "express";
import cors from "cors";
import { createServer } from "http";

import { setupRoutes } from "./routes.js";
import { setupWebSocket } from "./websocket.js";
import { setupMcpTransport } from "./mcp.js";

/**
 * Create and configure the HTTP app with all components
 * 
 * @param {Server} mcpServer - The MCP server instance
 * @param {PtyManager} ptyManager - The PTY manager instance
 * @returns {Promise<{app: Express, server: HTTPServer, transport: StreamableHTTPServerTransport}>}
 */
export async function createHttpApp(mcpServer, ptyManager) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Setup HTTP routes
  setupRoutes(app, ptyManager);

  // Setup MCP transport
  const transport = await setupMcpTransport(app, mcpServer);

  // Create HTTP server
  const server = createServer(app);

  // Setup WebSocket
  const wss = setupWebSocket(server, ptyManager);

  return { app, server, transport, wss };
}
