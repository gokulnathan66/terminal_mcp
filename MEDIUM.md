# Terminal MCP: Building a Production-Grade Terminal Server for AI Assistants

Have you ever watched your AI coding assistant run a command, only to realize it can't see the AWS credentials you just configured? Or had it execute tests in a fresh shell that doesn't have your carefully crafted environment variables? If you've used AI-powered IDEs like Cursor, you've probably hit this wall: **your AI assistant lives in a different terminal universe than you do.**

I built Terminal MCP to solve this exact problem. It's a production-grade Model Context Protocol server that gives AI assistants access to real, persistent PTY terminals—the same terminals you use. No more isolated execution. No more lost context. Just shared terminal state where both you and your AI can work together seamlessly.

This isn't just another command execution wrapper. It's a fundamental rethinking of how AI assistants should interact with your development environment.

## The Problem: Terminal Isolation is Killing AI Productivity

Most AI coding assistants today execute commands in isolated, ephemeral shells. Each command runs in a fresh environment and disappears when it's done. This seems reasonable until you realize how much modern development depends on persistent terminal state:

**AWS SSO authentication?** Breaks. Your AI can't access the credentials you just authenticated because they live in your shell session, not its temporary sandbox.

**Environment variables you exported?** Gone. That `export DATABASE_URL=...` you ran doesn't persist across AI command executions.

**Interactive tools like vim or Python REPLs?** Impossible. There's no way for the AI to interact with long-running processes or attach to existing sessions.

The fundamental issue is this: **you and your AI assistant are looking at different terminals**. You're working in a real bash session with history, state, and context. Your AI is executing commands in throwaway shells that vanish after each run. It's like trying to collaborate on a document where each person sees a different version.

This architectural limitation doesn't just cause inconvenience—it fundamentally constrains what AI assistants can do for you.

## What is Terminal MCP?

Terminal MCP is an MCP (Model Context Protocol) server that provides PTY-native terminal execution designed specifically for AI assistants. Let me unpack what that means.

**MCP** is Anthropic's Model Context Protocol—a standard way for AI assistants to access external tools and resources. Think of it as an API that lets Claude or other AI assistants interact with your development environment in structured, safe ways.

**PTY-native execution** means commands run in real pseudo-terminal sessions, just like your actual terminal. When the AI executes a command, it's using the same kind of terminal that `bash` or `zsh` runs in, complete with job control, signal handling, and persistent state.

The key insight of Terminal MCP is simple but powerful: **instead of spinning up a new shell for each command, create persistent PTY terminals that both you and your AI can access.** When your AI runs a command, it executes in a real terminal that persists across commands. When you open your terminal app, you can connect to that same PTY and see exactly what the AI did—or attach in real-time to watch it work.

The architecture is straightforward: an Express server implements the MCP protocol over HTTP with SSE (Server-Sent Events). A PTY Manager handles multiple terminal instances, one per project root directory. A Terminal Event Journal captures every command and output for context awareness. WebSocket endpoints let you attach to terminals in real-time. The whole thing runs as a daemon, sitting quietly in the background until needed.

## Key Features: What Makes Terminal MCP Different

### PTY-Native Execution: The Foundation

This is the core innovation. Every command runs in a real PTY terminal using node-pty, the same library that powers VS Code's integrated terminal. This means:

- Full ANSI color support (your AI's output looks exactly like yours)
- Signal handling (Ctrl+C actually works)
- Job control (background processes, fg/bg commands)
- Interactive programs (anything that reads from stdin)
- Proper environment variable persistence

When the AI runs `export AWS_PROFILE=production && aws s3 ls`, that exported variable persists. The next command it runs will still have that profile set. Just like your terminal.

### Multi-Project Support with Shared State

Terminal MCP creates one PTY instance per project root directory. This solves the "directory context" problem elegantly:

- Working on three different projects? Terminal MCP maintains three separate PTYs
- Each PTY starts in its project root directory
- State is shared within a project but isolated between projects
- PTYs are created on-demand and persist until you shut down the server

This means your AI can run tests in Project A, then immediately switch to Project B and run migrations, and the terminal state in each project remains intact.

### Terminal Event Journal: Context Awareness

Here's where it gets interesting. Terminal MCP captures every command execution and its output in an Event Journal. This isn't just logging—it's **structured context** that the AI can query.

The journal stores:
- Command executed
- Output (stdout + stderr)
- Exit code
- Timestamp
- Working directory

This enables the `execute2` tool—a context-aware execution mode where the AI can read recent terminal history before running a command. If tests failed 30 seconds ago and the AI is debugging, it can see that failure output and make informed decisions.

### Real Environment Support

Because commands run in real PTY terminals, everything that works in your terminal works for your AI:

- **AWS SSO authentication**: Run `aws sso login`, and your AI can use those credentials
- **SSH agent forwarding**: Your Git commits can use your SSH keys
- **Shell aliases and functions**: If you've defined custom commands in `.bashrc`, the AI can use them
- **Interactive authentication**: Tools that prompt for passwords or 2FA work correctly

You're not working around limitations—you're giving the AI access to your actual development environment.

### HTTP Transport and WebSocket Attachment

Terminal MCP uses HTTP with SSE for the MCP protocol, which means:

- Deploy it on a server and access from any machine
- No complex networking setup
- Works behind corporate firewalls
- Standard web protocols throughout

WebSocket support lets you attach to any terminal in real-time:

```javascript
// Connect to a terminal and watch what the AI is doing
const ws = new WebSocket('ws://localhost:3000/attach/my-project');
ws.onmessage = (event) => {
  console.log(event.data); // Real-time terminal output
};
```

You can literally watch your AI assistant work, seeing each command as it executes.

## How It Works: Architecture and Flow

Let's walk through what happens when your AI assistant wants to run a command:

**Step 1**: Cursor IDE (or another MCP client) sends an MCP tool call to Terminal MCP's HTTP server:

```json
{
  "method": "tools/call",
  "params": {
    "name": "execute2",
    "arguments": {
      "command": "npm test",
      "projectRoot": "/Users/dev/my-app"
    }
  }
}
```

**Step 2**: The PTY Manager checks if a terminal exists for `/Users/dev/my-app`. If not, it creates one using node-pty, initializing it in the project root directory with your shell environment.

**Step 3**: The Terminal Event Journal is queried to get recent command history for that project. This context is provided to the AI so it knows what's been happening in this terminal.

**Step 4**: The command executes in the PTY. Output streams back in real-time, captured by event handlers attached to the PTY instance.

**Step 5**: The Event Journal records the command, output, exit code, and timestamp. This becomes context for future commands.

**Step 6**: The response streams back to Cursor via SSE, and the AI sees the result.

Meanwhile, if you run `terminal-mcp attach my-app`, you connect via WebSocket to the same PTY and see its current state—including everything the AI has executed.

The daemon architecture means all of this happens in a background process. You start it once with `terminal-mcp start`, and it runs quietly until you need it. Multiple Cursor windows can connect to the same daemon, all sharing terminal state.

## Real-World Use Cases

### AWS Multi-Account Development

You're working on a microservices project that deploys to three AWS accounts: dev, staging, and production. With traditional AI command execution, you'd need to constantly re-authenticate or pass credentials explicitly.

With Terminal MCP:

```bash
# You run once:
aws sso login --profile production

# Your AI can now:
# - Deploy to production
# - Read CloudWatch logs
# - Run Terraform plans
# All using your authenticated session
```

The credentials persist in the PTY terminal, just like they would for you.

### Test-Driven Development Workflow

You're doing TDD with a failing test. You ask your AI to fix it:

1. AI runs `npm test` and sees the failure (captured in Event Journal)
2. AI reads your test file and implementation
3. AI makes a fix
4. AI runs `npm test` again in the **same terminal**

The second test run has access to any environment variables, test fixtures, or database state from the first run. If your tests spin up a Docker container and keep it running, the AI can use that same container.

### Interactive Debugging

You've got a complex bug. You ask your AI to help:

```bash
# AI runs your app in debug mode
node --inspect-brk server.js

# You attach to the terminal
terminal-mcp attach my-project

# You see the debugger URL, open Chrome DevTools
# AI can see your debug session output and suggest breakpoints
```

You're both looking at the same terminal, collaborating in real-time.

### Multi-Project Context Switching

You're fixing a bug that spans your frontend and backend repos:

```bash
# AI in frontend: npm run build
# (Builds in /Users/dev/frontend PTY)

# AI in backend: docker-compose up -d
# (Runs in /Users/dev/backend PTY)

# Both terminals maintain their state
# Both environments stay running
```

The AI can switch between projects instantly, and each maintains its own terminal context.

## Technical Highlights

### HTTP-Based MCP Implementation

Unlike stdio-based MCP servers, Terminal MCP uses HTTP with Server-Sent Events. This architectural choice enables:

- **Remote access**: Run the server on a powerful dev box, connect from your laptop
- **Multiple clients**: Several Cursor instances can connect simultaneously
- **Standard tooling**: HTTP means you can use curl, Postman, or any HTTP client for debugging
- **Firewall-friendly**: Works through corporate proxies without special configuration

### Graceful Shutdown and Cleanup

Production systems need to handle shutdown gracefully. Terminal MCP:

- Closes all PTY instances cleanly on SIGTERM/SIGINT
- Flushes the Event Journal to ensure no data loss
- Closes WebSocket connections with proper status codes
- Releases port bindings and file descriptors

You can restart the daemon without worrying about orphaned processes or leaked resources.

### Security Considerations

Let's be clear: **Terminal MCP gives AI assistants shell access to your machine**. This is powerful but requires trust. Current security considerations:

- The server binds to localhost by default (not exposed to the network)
- No authentication is implemented (assumes trusted local environment)
- Command execution is unrestricted (AI can run any command you can)

For production or multi-user environments, you'd want to add:
- Authentication (API keys, OAuth)
- Command filtering/allowlists
- Resource limits (CPU, memory, disk)
- Audit logging
- Sandboxing options

The current version prioritizes functionality for personal development workflows. Security hardening is an area where contributions are welcome.

## Getting Started

Installation is straightforward:

```bash
# Install globally
npm install -g terminal-mcp

# Start the daemon
terminal-mcp start

# Verify it's running
terminal-mcp status
```

Configure Cursor IDE to use Terminal MCP by adding to your MCP settings:

```json
{
  "mcpServers": {
    "terminal": {
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

Now your AI assistant has access to real terminals. Try asking it to:

```
"Run npm install, then start the dev server and show me the output"
```

Your AI will execute both commands in the same persistent terminal, maintaining state between them. You can attach to watch:

```bash
terminal-mcp attach your-project-root
```

That's it. You're now collaborating with your AI in a shared terminal environment.

## The Future: Open Source and Community

Terminal MCP is MIT-licensed and actively maintained on GitHub. This is just the beginning. Future possibilities include:

- **Multi-user support**: Teams sharing terminals for pair programming with AI
- **Terminal templates**: Pre-configured environments for different project types
- **Recording and replay**: Capture entire AI sessions for debugging or teaching
- **Security plugins**: Extensible authentication and authorization
- **Cloud deployment**: Run Terminal MCP on a remote server with secure access

This is a community project. Whether you want to add features, improve documentation, or integrate with other tools, contributions are welcome. The codebase is clean, modular, and designed for extension.

## Conclusion

AI coding assistants are transforming how we write software, but they've been held back by architectural limitations in how they interact with our development environments. Terminal MCP removes those limitations by giving AI assistants access to real, persistent PTY terminals—the same terminals we use.

The result is a development experience where AI and human collaborate seamlessly. Commands persist. State is shared. Authentication works. Interactive tools are possible. You can watch your AI work in real-time or review what it did later.

This is what AI-assisted development should feel like: not an AI in a sandbox trying to help from outside, but a true collaborator working alongside you in your actual development environment.

Try Terminal MCP in your next project. Watch your AI assistant suddenly become more capable—not because the model got smarter, but because it finally has the tools it needs to work effectively.

**GitHub**: [https://github.com/gokulnathan66/terminal_mcp](https://github.com/gokulnathan66/terminal_mcp)
**npm**: `terminal-mcp`
**License**: MIT

The future of AI-assisted development is shared terminals. Let's build it together.
