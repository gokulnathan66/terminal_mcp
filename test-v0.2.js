// Use built-in fetch (Node.js 18+)
const MCP_URL = 'http://localhost:3333/mcp';

async function testExecute(command) {
  console.log(`\n🧪 Testing command: ${command}`);
  console.log('─'.repeat(60));
  
  try {
    const response = await fetch(MCP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: {
          name: 'execute',
          arguments: {
            command: command
          }
        }
      })
    });

    const data = await response.json();
    
    if (data.error) {
      console.error('❌ Error:', data.error);
      return;
    }

    console.log('✅ Response received:');
    console.log(data.result.content[0].text);
    
  } catch (error) {
    console.error('❌ Request failed:', error.message);
  }
}

async function runTests() {
  console.log('🚀 Testing MCP v0.2 - Output Capture\n');
  
  // Test 1: Simple command with stdout
  await testExecute('echo "Hello from MCP v0.2"');
  
  // Test 2: Command with exit code 0
  await testExecute('ls -la package.json');
  
  // Test 3: Command with stderr
  await testExecute('ls nonexistent-file.txt');
  
  // Test 4: Command with both stdout and stderr
  await testExecute('echo "stdout message" && echo "stderr message" >&2');
  
  // Test 5: Multi-line output
  await testExecute('cat package.json | head -5');
  
  console.log('\n✨ All tests completed!');
}

runTests();
