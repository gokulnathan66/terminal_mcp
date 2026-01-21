Here's how to run it:

## **Option 1: stdio Mode (Simplest)**

1. **Install tmux first:**
```bash
brew install tmux
```

2. **Install dependencies:**
```bash
cd /Users/gokulnathanb/Projects/mine/terminal_mcp
npm install
```

3. **Configure Cursor MCP settings** (Cursor → Settings → Features → Model Context Protocol):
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

4. **Restart Cursor**

5. **Attach to terminal to watch:**
```bash
tmux attach -t cursor-shared
```

Now ask Cursor to run commands like "npm install" or "ls" and watch them execute.

---

## **Option 2: HTTP Mode (Deployable)**

1. **Install tmux and dependencies:**
```bash
brew install tmux
npm install
```

2. **Start the HTTP server:**
```bash
export PROJECT_ROOT=/Users/gokulnathanb/Projects/mine/terminal_mcp
npm run start:http
```

Server runs on `http://localhost:3333`

3. **Test it (in another terminal):**
```bash
npm run test:http
```

4. **Configure Cursor MCP settings:**
```json
{
  "mcpServers": {
    "shared-terminal": {
      "url": "http://localhost:3333/sse"
    }
  }
}
```

5. **Restart Cursor**

6. **Attach to terminal:**
```bash
tmux attach -t cursor-shared
```

---

**Either way works.** stdio is simpler for local dev. HTTP can be deployed to AWS/GCP/Docker if you need remote access.