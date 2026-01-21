# 🧩 MCP Shared Terminal (v0.2)

A Model Context Protocol (MCP) server that provides Cursor with access to a shared tmux terminal session with **captured output**.

**Available in two modes:**
- **stdio mode** - Local-only, process-based (simple setup)
- **HTTP mode** - Network-based, deployable, universal access

## ✨ Features

- **Single shared terminal** using tmux
- **Consistent PWD** - all commands run in the project root
- **Shared visibility** - you and Cursor see the same terminal
- **Default execution** - Cursor uses this by default for all commands
- **HTTP mode** - Deploy anywhere, access from any machine
- **✨ NEW in v0.2:** Output captured back to Cursor (stdout, stderr, exit codes)

## 📋 Prerequisites

- Node.js (v16 or higher)
- tmux installed on your system
  - macOS: `brew install tmux`
  - Linux: `sudo apt install tmux` or `sudo yum install tmux`

## 🚀 Installation

1. Install dependencies:

```bash
npm install
```

2. Choose your mode and configure Cursor:

### Option A: stdio Mode (Local Only)

Open **Cursor → Settings → Features → Model Context Protocol** and add:

```json
{
  "mcpServers": {
    "shared-terminal": {
      "command": "node",
      "args": ["/Users/gokulnathanb/Projects/mine/terminal_mcp/server.js"],
      "env": {
        "PROJECT_ROOT": "/Users/gokulnathanb/Projects/mine/terminal_mcp"
      }
    }
  }
}
```

**Important:** Replace the paths above with your actual project path.

### Option B: HTTP Mode (Universal Access)

1. Start the HTTP server:

```bash
export PROJECT_ROOT=/Users/gokulnathanb/Projects/mine/terminal_mcp
npm run start:http
```

2. Configure Cursor MCP settings:

```json
{
  "mcpServers": {
    "shared-terminal": {
      "url": "http://localhost:3333/sse"
    }
  }
}
```

**For deployment:** Replace `localhost:3333` with your server's URL.

3. Restart Cursor

## 🎯 Usage

### For You (Manual Terminal Access)

Attach to the shared terminal to see what Cursor is doing:

```bash
tmux attach -t cursor-shared
```

Detach from tmux: Press `Ctrl+B` then `D`

### For Cursor (Automatic)

Cursor will automatically use this terminal for all commands. Just ask it to:

- "Run tests"
- "Install dependencies"
- "Start the server"
- "Check the logs"

You'll see the commands execute in your tmux session in real-time.

## 🏗️ Architecture

### v0.2 Dual-Execution Model

```
Cursor
  │
  ▼
MCP HTTP Server
  │
  ├─ spawn() → capture stdout/stderr → return to Cursor ✅
  └─ tmux    → mirror command for human visibility
```

**One command → two paths:**
1. **Captured execution** → Cursor receives stdout, stderr, exit codes
2. **tmux mirror** → You see the same command in your terminal

This keeps:
- Cursor smart (can read output, parse errors, react to failures)
- You in control (watch commands in real-time)
- Output visible on both sides

### stdio Mode (Local)
```
Cursor
  │
  ▼
MCP Server (Node.js process)
  │
  ├─ spawn() → capture & return
  └─ tmux    → mirror
  │
  ▼
Project directory (PWD)
```

### HTTP Mode (Universal)
```
Cursor (anywhere)
  │
  ▼ HTTP/SSE
MCP Server (HTTP service)
  │
  ├─ spawn() → capture & return
  └─ tmux    → mirror
  │
  ▼
Project directory (PWD)
```

## 📝 How It Works

1. The MCP server creates a tmux session named `cursor-shared`
2. Cursor sends commands via the MCP `execute` tool
3. **v0.2:** Commands are executed using `spawn()` to capture output
4. Output (stdout, stderr, exit code) is returned to Cursor
5. The same command is mirrored to tmux for human visibility
6. You can attach to the same tmux session to watch or interact manually

## ⚠️ Known Limitations (v0.2)

- No directory switching (always uses PROJECT_ROOT)
- No safety filters or approval UI
- Long-running commands buffer output (not streamed live)
- Command runs twice (once for capture, once mirrored to tmux)

These are acceptable for v0.2 and will be addressed in future versions.

## 🎉 What's New in v0.2

### ✅ Cursor Now Receives Output

Before (v0.1):
- Cursor blindly executed commands
- Could not read logs or test results
- Could not react to failures

Now (v0.2):
- ✅ Cursor sees test failures
- ✅ Cursor can parse stack traces
- ✅ Cursor can retry intelligently
- ✅ Cursor can explain errors correctly
- ✅ Exit codes available for reasoning

This is the **real MCP power unlock**.

## 🚀 Deployment (HTTP Mode)

The HTTP mode can be deployed to any platform:

### Docker

```dockerfile
FROM node:20
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ENV PROJECT_ROOT=/app
ENV PORT=3333
CMD ["node", "server-http.js"]
```

Build and run:
```bash
docker build -t mcp-terminal .
docker run -p 3333:3333 -e PROJECT_ROOT=/app mcp-terminal
```

### Cloud Platforms

Works on:
- **AWS EC2** / **GCP VM** / **DigitalOcean**
- **Cloud Run** / **Fly.io** / **Render**
- **Docker Compose** / **Kubernetes**

All support HTTP + SSE transport.

## 🔒 Security Notes (Important)

**Current v0.2 has NO security:**
- ❌ No authentication
- ❌ No rate limiting
- ❌ Full command execution access

**For production, add:**
- API key authentication
- IP allowlist
- Command filtering/validation
- Read-only mode option

## 🔜 Future Versions

- v0.3: Live streaming output via SSE (progressive rendering)
- v0.4: Authentication, PWD sync, command approval
- v0.5: Multi-repo support, Docker sandbox, permission system

## 🛠️ Troubleshooting

### tmux session not found

If you get "session not found", the MCP server will automatically create it. Just restart Cursor.

### Commands not appearing

Make sure:
1. The MCP server is configured correctly in Cursor settings
2. The PROJECT_ROOT path is absolute and correct
3. You've restarted Cursor after configuration

### Check if tmux session exists

```bash
tmux list-sessions
```

You should see `cursor-shared` in the list.

## 📄 License

MIT
