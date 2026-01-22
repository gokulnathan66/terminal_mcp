/**
 * MCP HTTP Transport Setup
 * 
 * Configures the MCP server with Streamable HTTP transport.
 */

import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

/**
 * Setup MCP HTTP endpoint
 * 
 * @param {Express} app - The Express app instance
 * @param {Server} mcpServer - The MCP server instance
 * @returns {Promise<StreamableHTTPServerTransport>} - The transport instance
 */
export async function setupMcpTransport(app, mcpServer) {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // Stateless mode
  });

  // Connect the server to the transport
  await mcpServer.connect(transport);
  
  // MCP endpoint - handles both GET and POST
  app.all("/mcp", async (req, res) => {
    try {
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("Error handling MCP request:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      }
    }
  });

  return transport;
}
