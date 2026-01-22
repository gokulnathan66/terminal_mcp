/**
 * HTTP Routes
 * 
 * Defines all HTTP endpoints for the server.
 */

import { runCommand } from "../pty/runCommand.js";
import { 
  VERSION, 
  SERVICE_NAME, 
  SHELL, 
  DEFAULT_PROJECT_ROOT 
} from "../config/index.js";

/**
 * Setup HTTP routes on the Express app
 * 
 * @param {Express} app - The Express app instance
 * @param {PtyManager} ptyManager - The PTY manager instance
 */
export function setupRoutes(app, ptyManager) {
  // Health check endpoint
  app.get("/health", (req, res) => {
    res.json({
      status: "ok",
      service: SERVICE_NAME,
      version: VERSION,
      architecture: "multi-pty-daemon",
      shell: SHELL,
      defaultProjectRoot: DEFAULT_PROJECT_ROOT,
      activeTerminals: ptyManager.listPtys()
    });
  });

  // List terminals endpoint (for CLI)
  app.get("/terminals", (req, res) => {
    res.json({
      terminals: ptyManager.listPtys()
    });
  });

  // Execute command endpoint (for CLI)
  app.post("/exec", async (req, res) => {
    const { command, projectRoot } = req.body;
    
    if (!command) {
      return res.status(400).json({ error: "command is required" });
    }

    try {
      const result = await runCommand(ptyManager, command, projectRoot || "default");
      res.json({
        output: result.output,
        exitCode: result.exitCode,
        projectRoot: result.projectRoot,
        error: result.error
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}
