/**
 * Interrupt Command
 * 
 * Sends Ctrl+C to interrupt running command in a specific PTY
 */

/**
 * Send interrupt signal (Ctrl+C) to a PTY
 * 
 * @param {PtyManager} ptyManager - The PTY manager instance
 * @param {string} projectRoot - The project root (default: "default")
 */
export function interrupt(ptyManager, projectRoot = "default") {
  const entry = ptyManager.getPty(projectRoot);
  entry.pty.write("\x03"); // Ctrl+C
}
