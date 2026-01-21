#!/usr/bin/env node

import { execSync } from "child_process";
import fs from "fs";
import path from "path";

console.log("🔍 Verifying MCP Shared Terminal Setup...\n");

let hasErrors = false;

// Check Node.js version
try {
  const nodeVersion = process.version;
  console.log(`✅ Node.js version: ${nodeVersion}`);
} catch (error) {
  console.log("❌ Node.js not found");
  hasErrors = true;
}

// Check if tmux is installed
try {
  const tmuxVersion = execSync("tmux -V", { encoding: "utf-8" }).trim();
  console.log(`✅ tmux installed: ${tmuxVersion}`);
} catch (error) {
  console.log("❌ tmux not found");
  console.log("   Install with: brew install tmux (macOS) or sudo apt install tmux (Linux)");
  hasErrors = true;
}

// Check if dependencies are installed
try {
  const packageJson = JSON.parse(fs.readFileSync("package.json", "utf-8"));
  const nodeModulesExists = fs.existsSync("node_modules");
  
  if (nodeModulesExists) {
    console.log("✅ Dependencies installed");
  } else {
    console.log("❌ Dependencies not installed");
    console.log("   Run: npm install");
    hasErrors = true;
  }
} catch (error) {
  console.log("❌ Could not read package.json");
  hasErrors = true;
}

// Check if server.js exists
if (fs.existsSync("server.js")) {
  console.log("✅ server.js found");
} else {
  console.log("❌ server.js not found");
  hasErrors = true;
}

console.log("\n" + "=".repeat(50));

if (hasErrors) {
  console.log("❌ Setup incomplete. Please fix the issues above.");
  process.exit(1);
} else {
  console.log("✅ Setup complete! Ready to use.");
  console.log("\nNext steps:");
  console.log("1. Configure Cursor MCP settings (see README.md)");
  console.log("2. Restart Cursor");
  console.log("3. Attach to terminal: tmux attach -t cursor-shared");
  process.exit(0);
}
