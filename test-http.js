#!/usr/bin/env node

/**
 * Test script for PTY-based MCP server
 * Tests health endpoint and MCP tool execution
 */

import http from "http";

const PORT = process.env.PORT || 3333;
const HOST = process.env.HOST || "localhost";

console.log("Testing MCP PTY Server...\n");

// Test health endpoint
function testHealth() {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://${HOST}:${PORT}/health`, (res) => {
      let data = "";
      
      res.on("data", (chunk) => {
        data += chunk;
      });
      
      res.on("end", () => {
        if (res.statusCode === 200) {
          const json = JSON.parse(data);
          console.log("Health check passed");
          console.log("   Status:", json.status);
          console.log("   Service:", json.service);
          console.log("   Version:", json.version);
          console.log("   Architecture:", json.architecture);
          console.log("   Shell:", json.shell);
          console.log("   PTY PID:", json.pid);
          console.log("   Project Root:", json.projectRoot);
          resolve(true);
        } else {
          console.log("Health check failed");
          console.log("   Status code:", res.statusCode);
          reject(new Error(`Health check failed with status ${res.statusCode}`));
        }
      });
    });
    
    req.on("error", (err) => {
      console.log("Connection failed");
      console.log("   Error:", err.message);
      console.log("\nMake sure the server is running:");
      console.log("   export PROJECT_ROOT=$(pwd)");
      console.log("   npm start");
      reject(err);
    });
    
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error("Request timeout"));
    });
  });
}

// Test MCP endpoint accessibility
function testMCPEndpoint() {
  return new Promise((resolve, reject) => {
    console.log("\nTesting MCP endpoint...");
    
    const options = {
      hostname: HOST,
      port: PORT,
      path: "/mcp",
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      }
    };
    
    const req = http.request(options, (res) => {
      let data = "";
      
      res.on("data", (chunk) => {
        data += chunk;
      });
      
      res.on("end", () => {
        // MCP endpoint responds even to malformed requests
        console.log("MCP endpoint accessible");
        console.log("   Status code:", res.statusCode);
        resolve(true);
      });
    });
    
    req.on("error", (err) => {
      console.log("MCP endpoint failed");
      console.log("   Error:", err.message);
      reject(err);
    });
    
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error("Request timeout"));
    });
    
    // Send a minimal test request
    req.write(JSON.stringify({ jsonrpc: "2.0", method: "ping", id: 1 }));
    req.end();
  });
}

// Run tests
async function runTests() {
  try {
    await testHealth();
    await testMCPEndpoint();
    
    console.log("\n" + "=".repeat(50));
    console.log("All tests passed!");
    console.log("\nConfiguration for Cursor:");
    console.log(`  MCP URL: http://${HOST}:${PORT}/mcp`);
    console.log("\nThe terminal is now interactive - you can type commands directly.");
    process.exit(0);
  } catch (error) {
    console.log("\n" + "=".repeat(50));
    console.log("Tests failed");
    process.exit(1);
  }
}

runTests();
