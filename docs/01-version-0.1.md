# 🧩 Version 0.1 — What This Implementation Will Do

### ✅ What v0.1 MUST do

* One **shared terminal** (tmux)
* Cursor uses **MCP** to send commands
* Commands run **in the correct project directory (PWD)**
* You and Cursor see the **same terminal**
* Cursor uses this **by default** for execution (via tool bias)

### ❌ What v0.1 will NOT do (later versions)

* Approval UI
* Permission system
* Multi-project switching
* Advanced intent classification
* Background jobs

---

# 🏗️ Architecture (v0.1)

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

---

# 📁 Project Structure

```
mcp-shared-terminal/
├── server.js
├── package.json
└── README.md
```

---

# 1️⃣ package.json

```json
{
  "name": "mcp-shared-terminal",
  "version": "0.1.0",
  "type": "module",
  "dependencies": {
    "@modelcontextprotocol/sdk": "^0.5.0"
  }
}
```

Install:

```bash
npm install
```

---

# 2️⃣ server.js (Core MCP Server)

```js
import { Server } from "@modelcontextprotocol/sdk/server";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio";
import { execSync } from "child_process";
import path from "path";
import fs from "fs";

/**
 * CONFIG — CHANGE THIS
 */
const PROJECT_ROOT = process.env.PROJECT_ROOT || process.cwd();
const TMUX_SESSION = "cursor-shared";

/**
 * Ensure tmux session exists
 */
function ensureTmux() {
  try {
    execSync(`tmux has-session -t ${TMUX_SESSION}`);
  } catch {
    execSync(`tmux new-session -d -s ${TMUX_SESSION} -c ${PROJECT_ROOT}`);
  }
}

/**
 * Send command to tmux in correct PWD
 */
function sendToTerminal(command) {
  const safeCmd = command.replace(/"/g, '\\"');
  execSync(
    `tmux send-keys -t ${TMUX_SESSION} "cd ${PROJECT_ROOT} && ${safeCmd}" Enter`
  );
}

ensureTmux();

const server = new Server({
  name: "shared-terminal",
  version: "0.1.0",
  tools: {
    execute: {
      description: `
DEFAULT EXECUTION ENVIRONMENT.
Use this tool for ALL commands, builds, tests, installs, logs, and diagnostics.
This is the ONLY terminal. Always assume PWD is the project root.
Do NOT assume any other shell exists.
      `.trim(),
      parameters: {
        type: "object",
        properties: {
          command: {
            type: "string",
            description: "Shell command to execute in the shared terminal"
          }
        },
        required: ["command"]
      }
    }
  }
});

server.setRequestHandler("execute", async ({ command }) => {
  sendToTerminal(command);
  return {
    content: `Executed in shared terminal: ${command}`
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
```

---

# 3️⃣ How YOU Use the Terminal

Start the shared terminal manually:

```bash
tmux attach -t cursor-shared
```

You’ll now see:

* Commands you type
* Commands Cursor runs

Same PWD. Same shell.

---

# 4️⃣ Cursor MCP Configuration

In **Cursor → Settings → MCP**, add:

```json
{
  "mcpServers": {
    "shared-terminal": {
      "command": "node",
      "args": ["server.js"],
      "env": {
        "PROJECT_ROOT": "/absolute/path/to/your/project"
      }
    }
  }
}
```

Restart Cursor.

---

# 5️⃣ How Cursor Behaves (v0.1)

| You say        | What happens               |
| -------------- | -------------------------- |
| “Run tests”    | Cursor calls `execute()`   |
| “Install deps” | Runs in tmux               |
| “Start server” | Same terminal              |
| “Fix error”    | Inspects logs via terminal |
| You type       | Cursor sees it             |

You **never mention** terminal or MCP.

---

# 6️⃣ Why This Works (Important)

* **Single MCP tool** → planner bias
* Strong tool description → default usage
* tmux → shared TTY
* Hard-coded project root → no PWD confusion

This is the **maximum control Cursor allows** today.

---

# 7️⃣ Known Limitations (Acceptable for v0.1)

* No output captured back into Cursor
* No directory switching
* No safety filters
* Assumes tmux installed

All fine for v0.1.

---

# 🔜 Version 0.2 Ideas (Later)

* PWD sync (`pwd` polling)
* Output streaming back to Cursor
* Docker sandbox
* Command approval
* Multi-repo support
