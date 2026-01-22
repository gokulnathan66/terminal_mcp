/**
 * ANSI Cleanup Utility
 * 
 * Strips ANSI escape codes for clean machine output.
 * Keeps the actual content, removes formatting.
 */

export function stripAnsi(str) {
  return str
    // Standard ANSI escape codes
    .replace(/\x1B\[[0-9;]*[A-Za-z]/g, "")
    // OSC sequences (title changes, hyperlinks, etc.)
    .replace(/\x1B\][^\x07]*\x07/g, "")
    // Other escape sequences
    .replace(/\x1B[PX^_].*?\x1B\\/g, "")
    .replace(/\x1B\[[\?]?[0-9;]*[hlsr]/g, "")
    // Carriage returns (cursor movement)
    .replace(/\r/g, "");
}
