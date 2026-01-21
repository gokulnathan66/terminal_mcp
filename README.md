# 🧩 MCP Shared Terminal (v1.0.0)

A production-grade Model Context Protocol (MCP) server with **tmux-native execution**.

## ✨ Features

- **tmux-native execution** - Commands run directly in tmux (single source of truth)
- **Real environment** - AWS SSO, exports, credentials all work correctly
- **pipe-pane capture** - Output captured without duplicate execution
- **Sentinel protocol** - Deterministic completion detection with exit codes
- **Shared visibility** - You and Cursor see the exact same terminal
- **HTTP transport** - Deploy anywhere, access from any machine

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

2. Start the HTTP server:

```bash
export PROJECT_ROOT=/path/to/your/project
npm start
```

3. Configure Cursor MCP settings (**Cursor → Settings → Features → Model Context Protocol**):

```json
{
  "mcpServers": {
    "shared-terminal": {
      "url": "http://localhost:3333/mcp"
    }
  }
}
```

4. Restart Cursor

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

## 🏗️ Architecture (v1.0.0 - tmux-native)

```
Cursor
  │
  ▼
MCP HTTP Server
  │
  ├─ tmux send-keys      (execution in real shell)
  ├─ tmux pipe-pane      (output capture to file)
  ├─ sentinel protocol   (completion + exit code detection)
  │
  ▼
tmux (interactive shell)
  │
  ▼
Real environment (AWS SSO, exports, credentials)
```

**Single execution path:**
1. Command sent to tmux via `send-keys`
2. Output captured via `pipe-pane` → `/tmp/mcp-tmux-output.log`
3. Sentinel marker `__MCP_DONE__$?` detects completion + exit code
4. Output returned to Cursor

**Why this works:**
- AWS SSO credentials live in the shell → they work
- Manual exports persist → they work
- Token refresh happens naturally → it works
- No environment duplication or guessing

## 📝 How It Works

1. MCP server creates tmux session `cursor-shared` with `pipe-pane` attached
2. Cursor sends commands via the MCP `execute` tool
3. Command wrapped with sentinel: `command; echo "__MCP_DONE__$?"`
4. Command sent to tmux via `send-keys` (executes in real shell)
5. `pipe-pane` captures all output to `/tmp/mcp-tmux-output.log`
6. Server polls file until sentinel detected, extracts exit code
7. Clean output returned to Cursor
8. You can attach to tmux to watch commands execute in real-time

## ⚠️ Known Limitations (v1.0.0)

- No directory switching (always uses PROJECT_ROOT)
- No safety filters or approval UI
- Long-running commands buffer output (not streamed live)
- Sequential execution only (no parallel commands)
- 5-minute timeout on commands

## 🎉 What's New in v1.0.0

### ✅ tmux-native Execution

Before (v0.2):
- Dual execution (spawn + tmux mirror)
- Environment mismatch (AWS SSO didn't work)
- Commands ran twice

Now (v1.0.0):
- ✅ Single execution in tmux
- ✅ AWS SSO, manual exports, all credentials work
- ✅ One command, one execution
- ✅ pipe-pane captures output without re-running
- ✅ Sentinel protocol for deterministic completion
- ✅ Production-grade, industry-correct design

## 🚀 Deployment (HTTP Mode)

The HTTP mode can be deployed to any platform:

### Docker

```dockerfile
FROM node:20
RUN apt-get update && apt-get install -y tmux
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ENV PROJECT_ROOT=/app
ENV PORT=3333
CMD ["node", "server.js"]
```

Build and run:
```bash
docker build -t mcp-terminal .
docker run -p 3333:3333 -e PROJECT_ROOT=/app mcp-terminal
```

**Note:** Docker image must include tmux for the tmux-native architecture to work.

### Cloud Platforms

Works on:
- **AWS EC2** / **GCP VM** / **DigitalOcean**
- **Cloud Run** / **Fly.io** / **Render**
- **Docker Compose** / **Kubernetes**

All support HTTP + SSE transport.

## 🔒 Security Notes (Important)

**Current v1.0.0 has NO security:**
- ❌ No authentication
- ❌ No rate limiting
- ❌ Full command execution access

**For production, add:**
- API key header authentication
- IP allowlist
- Command denylist/filtering
- Read-only mode toggle

## 🔜 Future Versions

- v1.1: Live streaming output via SSE (progressive rendering)
- v1.2: Ctrl+C / cancel support via `tmux send-keys C-c`
- v1.3: Authentication, PWD sync, command approval
- v1.4: Multi-repo support (multiple tmux sessions)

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
