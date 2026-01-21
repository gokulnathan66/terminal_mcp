# 🧩 MCP Shared Terminal (v0.1)

A Model Context Protocol (MCP) server that provides Cursor with access to a shared tmux terminal session.

**Available in two modes:**
- **stdio mode** - Local-only, process-based (simple setup)
- **HTTP mode** - Network-based, deployable, universal access

## ✨ Features

- **Single shared terminal** using tmux
- **Consistent PWD** - all commands run in the project root
- **Shared visibility** - you and Cursor see the same terminal
- **Default execution** - Cursor uses this by default for all commands
- **HTTP mode** - Deploy anywhere, access from any machine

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

### stdio Mode (Local)
```
Cursor
  │
  ▼
MCP Server (Node.js process)
  │
  ▼
tmux (shared session)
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
  ▼
tmux (shared session)
  │
  ▼
Project directory (PWD)
```

## 📝 How It Works

1. The MCP server creates a tmux session named `cursor-shared`
2. Cursor sends commands via the MCP `execute` tool
3. Commands are executed in the tmux session with PWD set to project root
4. You can attach to the same tmux session to watch or interact manually

## ⚠️ Known Limitations (v0.1)

- No output captured back into Cursor's context
- No directory switching (always uses PROJECT_ROOT)
- No safety filters or approval UI
- Assumes tmux is installed and available

These are acceptable for v0.1 and will be addressed in future versions.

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

**Current v0.1 has NO security:**
- ❌ No authentication
- ❌ No rate limiting
- ❌ Full command execution access

**For production (v0.2), add:**
- API key authentication
- IP allowlist
- Command filtering/validation
- Read-only mode option

## 🔜 Future Versions

- v0.2: Authentication, PWD sync, output streaming, command approval
- v0.3: Multi-repo support, Docker sandbox, permission system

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
