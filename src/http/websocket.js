/**
 * WebSocket Handler
 * 
 * Handles WebSocket connections for terminal attach functionality.
 */

import { WebSocketServer } from "ws";
import { PORT } from "../config/index.js";

/**
 * Setup WebSocket server for terminal attach
 * 
 * @param {HTTPServer} server - The HTTP server instance
 * @param {PtyManager} ptyManager - The PTY manager instance
 * @returns {WebSocketServer} - The WebSocket server instance
 */
export function setupWebSocket(server, ptyManager) {
  const wss = new WebSocketServer({ server, path: "/attach" });
  
  wss.on("connection", (ws, req) => {
    // Parse project root from query string
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const projectRoot = url.searchParams.get("projectRoot") || "default";
    
    console.log(`\n[attach] Client connected for: ${projectRoot}`);
    
    // Get or create PTY for this project
    const entry = ptyManager.getPty(projectRoot);
    
    // Send current buffer (recent output)
    if (entry.buffer) {
      ws.send(entry.buffer.slice(-10000)); // Last 10KB
    }
    
    // Forward PTY output to WebSocket (use attachListeners, NOT commandWaiters)
    const attachListener = (data) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(data);
      }
    };
    entry.attachListeners.push(attachListener);
    
    // Forward WebSocket input to PTY
    ws.on("message", (message) => {
      const data = message.toString();
      
      // Handle resize messages
      if (data.startsWith("\x1b[8;")) {
        const match = data.match(/\x1b\[8;(\d+);(\d+)t/);
        if (match) {
          const rows = parseInt(match[1], 10);
          const cols = parseInt(match[2], 10);
          entry.pty.resize(cols, rows);
          return;
        }
      }
      
      entry.pty.write(data);
    });
    
    // Cleanup on disconnect
    ws.on("close", () => {
      console.log(`[attach] Client disconnected from: ${projectRoot}`);
      entry.attachListeners = entry.attachListeners.filter(l => l !== attachListener);
    });
    
    ws.on("error", (err) => {
      console.error(`[attach] WebSocket error:`, err.message);
    });
  });

  return wss;
}
