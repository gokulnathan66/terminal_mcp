#!/usr/bin/env node

/**
 * Simple test script for HTTP MCP server
 * Tests health endpoint and basic connectivity
 */

import http from "http";

const PORT = process.env.PORT || 3333;
const HOST = process.env.HOST || "localhost";

console.log("🧪 Testing MCP HTTP Server...\n");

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
          console.log("✅ Health check passed");
          console.log("   Status:", json.status);
          console.log("   Service:", json.service);
          console.log("   Version:", json.version);
          console.log("   tmux Session:", json.tmuxSession);
          console.log("   Project Root:", json.projectRoot);
          resolve(true);
        } else {
          console.log("❌ Health check failed");
          console.log("   Status code:", res.statusCode);
          reject(new Error(`Health check failed with status ${res.statusCode}`));
        }
      });
    });
    
    req.on("error", (err) => {
      console.log("❌ Connection failed");
      console.log("   Error:", err.message);
      console.log("\n💡 Make sure the server is running:");
      console.log("   export PROJECT_ROOT=$(pwd)");
      console.log("   npm run start:http");
      reject(err);
    });
    
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error("Request timeout"));
    });
  });
}

// Test SSE endpoint
function testSSE() {
  return new Promise((resolve, reject) => {
    console.log("\n🔌 Testing SSE endpoint...");
    
    const req = http.get(`http://${HOST}:${PORT}/sse`, (res) => {
      if (res.statusCode === 200) {
        console.log("✅ SSE endpoint accessible");
        console.log("   Content-Type:", res.headers["content-type"]);
        req.destroy();
        resolve(true);
      } else {
        console.log("❌ SSE endpoint failed");
        console.log("   Status code:", res.statusCode);
        req.destroy();
        reject(new Error(`SSE endpoint failed with status ${res.statusCode}`));
      }
    });
    
    req.on("error", (err) => {
      console.log("❌ SSE connection failed");
      console.log("   Error:", err.message);
      reject(err);
    });
    
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error("Request timeout"));
    });
  });
}

// Run tests
async function runTests() {
  try {
    await testHealth();
    await testSSE();
    
    console.log("\n" + "=".repeat(50));
    console.log("✅ All tests passed!");
    console.log("\n📝 Next steps:");
    console.log("1. Configure Cursor with: http://" + HOST + ":" + PORT + "/sse");
    console.log("2. Restart Cursor");
    console.log("3. Attach to terminal: tmux attach -t cursor-shared");
    process.exit(0);
  } catch (error) {
    console.log("\n" + "=".repeat(50));
    console.log("❌ Tests failed");
    process.exit(1);
  }
}

runTests();
