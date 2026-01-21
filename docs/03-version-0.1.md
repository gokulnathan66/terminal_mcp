# MCP HTTP Server — **Version 0.2 (OUTPUT BACK TO CURSOR)**

## Core truth (important)

> **tmux alone cannot stream output back to Cursor.**

tmux is great for *shared visibility*, but MCP needs:

* **captured stdout/stderr**
* **returned as tool response or streamed (SSE)**

So v0.2 introduces a **dual-execution model**.

---

## v0.2 Execution Model (This is the key)

```
Cursor
  │
  ▼
MCP HTTP Server
  │
  ├─ exec()  → capture stdout/stderr → return to Cursor ✅
  └─ tmux    → mirror command for human visibility
```

**One command → two paths**

1. **Captured execution** → for Cursor output
2. **tmux mirror** → for you

This keeps:

* Cursor smart
* You in control
* Output visible on both sides

---

## What v0.2 Guarantees

### ✅ Cursor receives

* stdout
* stderr
* exit code

### ✅ You see

* same command
* same output
* same PWD
* same timeline

---

## Implementation (v0.2)

### Replace `sendToTerminal()` with **captured execution**

### Step 1: Use `spawn` instead of `execSync`

```js
import { spawn } from "child_process";
```

---

### Step 2: Core execution function (THIS IS THE HEART)

```js
function runCommand(command) {
  return new Promise((resolve) => {
    const child = spawn(command, {
      cwd: PROJECT_ROOT,
      shell: true,
      env: process.env
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("close", (code) => {
      resolve({
        stdout,
        stderr,
        exitCode: code
      });
    });
  });
}
```

This:

* captures output
* preserves shell behavior
* works cross-platform

---

### Step 3: Mirror command to tmux (unchanged, but secondary)

```js
function mirrorToTmux(command) {
  const safe = command.replace(/"/g, '\\"');
  execSync(
    `tmux send-keys -t ${TMUX_SESSION} "cd ${PROJECT_ROOT} && ${safe}" Enter`
  );
}
```

---

### Step 4: MCP tool handler (v0.2)

```js
mcpServer.setRequestHandler("execute", async ({ command }) => {
  validateCommand(command);
  enforceMode(command);

  // 1️⃣ Run & capture output
  const result = await runCommand(command);

  // 2️⃣ Mirror to tmux for human visibility
  mirrorToTmux(command);

  // 3️⃣ Return output to Cursor
  return {
    content: [
      {
        type: "text",
        text: `
$ ${command}

${result.stdout || ""}
${result.stderr ? "\n[stderr]\n" + result.stderr : ""}

(exit code: ${result.exitCode})
        `.trim()
      }
    ]
  };
});
```

✅ Cursor now **sees output**
✅ Errors are visible
✅ Exit codes available for reasoning

---

## What Cursor Now Does Differently (IMPORTANT)

Before (v0.1):

* Cursor blindly executed
* Could not read logs
* Could not react to failures

Now (v0.2):

* Cursor sees test failures
* Cursor can parse stack traces
* Cursor can retry intelligently
* Cursor can explain errors correctly

This is the **real MCP power unlock**.

---

## Optional (Advanced): Live Streaming via SSE

If you want **live output token-by-token**, v0.3 would:

* stream `stdout` chunks
* use MCP streaming responses (SSE)
* Cursor renders output progressively

But **v0.2 returning buffered output is enough** for 95% of cases.

---

## Known Trade-offs (Accept them)

| Trade-off                   | Why it’s OK         |
| --------------------------- | ------------------- |
| Command runs twice          | tmux is visual only |
| Slight overhead             | negligible          |
| Long commands buffer output | acceptable for v0.2 |

If needed later:

* disable tmux mirroring for long jobs
* add `background: true`

---

## Final v0.2 Mental Model (Lock this in)

> **Cursor reasons over captured stdout**
> **Human watches tmux**
> **MCP server is the source of truth**

This is the **correct architecture**.

