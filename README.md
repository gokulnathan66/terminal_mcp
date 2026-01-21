# 🧩 MCP Shared Terminal (v0.1)

A Model Context Protocol (MCP) server that provides Cursor with access to a shared tmux terminal session.

## ✨ Features

- **Single shared terminal** using tmux
- **Consistent PWD** - all commands run in the project root
- **Shared visibility** - you and Cursor see the same terminal
- **Default execution** - Cursor uses this by default for all commands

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

2. Configure Cursor MCP settings:

Open **Cursor → Settings → Features → Model Context Protocol** and add this configuration:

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

```
Cursor
  │
  ▼
MCP Server (Node.js)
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

## 🔜 Future Versions

- v0.2: PWD sync, output streaming, command approval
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
