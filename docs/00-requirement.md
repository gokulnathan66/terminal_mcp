

# ✅ **Final, Authoritative Requirements Definition**

## 1️⃣ Primary Objective (Final Form)

> **Cursor must treat a shared external terminal (via MCP) as its *only execution environment*, automatically infer when to use it from natural language, and always execute commands in the correct project working directory (PWD) without explicit instruction.**

You should **never** have to say:

* “use terminal”
* “use MCP”
* “cd into the project”

---

## 2️⃣ Core Behavioral Requirements

### 🔹 R1 — MCP Terminal as the Default Execution Environment (Hard)

* Cursor must assume:

  * The **shared MCP terminal is the only terminal**
  * Cursor’s internal terminal does not exist
* All execution, diagnostics, builds, installs, tests, logs **must go through MCP**

✔ Terminal is:

* Shared by you + Cursor
* Real, interactive
* Visible in real time

---

### 🔹 R2 — Implicit / Natural Tool Usage (Hard)

Cursor must **automatically invoke the MCP terminal** whenever a request *implies* execution.

Examples:

| User Prompt             | Required Behavior    |
| ----------------------- | -------------------- |
| “Run the app”           | Execute via MCP      |
| “Install dependencies”  | MCP                  |
| “Fix the failing test”  | MCP                  |
| “Why is this crashing?” | Inspect logs via MCP |
| “Build the project”     | MCP                  |
| “Check migrations”      | MCP                  |

❌ No explicit terminal instruction required
✔ Intent-based inference only

---

### 🔹 R3 — Project-Aware Working Directory (PWD) (Critical)

* Cursor must:

  * Automatically determine the **project root**
  * Execute all commands **from that directory**
* No `cd` instructions required from you

✔ PWD must reflect:

* Current project in Cursor
* Active workspace folder
* Correct repo root

---

### 🔹 R4 — Shared PWD Between You and Cursor

* The shared terminal must:

  * Always reflect the same working directory for:

    * You
    * Cursor
* If directory changes:

  * Cursor must be aware
  * Commands must follow that context

✔ One terminal
✔ One PWD
✔ One truth

---

### 🔹 R5 — Continuous Context Synchronization

* Cursor must:

  * Know the current PWD before executing
  * Never assume `/`, `$HOME`, or random paths
* If uncertain:

  * It must resolve or query PWD via MCP
  * Not guess

---

## 3️⃣ Filesystem & Scope Requirements

### 🔹 R6 — Scoped Filesystem Access

* Cursor can:

  * Read / write project files
  * Create / delete files
* Access is limited to:

  * Project directory
  * Explicitly mounted paths

❌ No system files
❌ No personal directories

---

## 4️⃣ Human Control & Safety Requirements

### 🔹 R7 — Shared Visibility (Hard)

* Every command must:

  * Be visible
  * Run in foreground
* No background execution

---

### 🔹 R8 — Human Override Always Wins

* You can:

  * Interrupt (`Ctrl+C`)
  * Edit commands
  * Resume manually
* Cursor must **never fight or retry**

---

## 5️⃣ Explicit Non-Requirements (Rejected by Design)

Cursor must **NOT**:

* Use its internal terminal
* Spawn its own shell
* Change directories silently
* Execute outside project root
* Run commands without visibility
* Act autonomously in background

---

## 6️⃣ Architectural Requirement (Final)

```
Cursor
  │
  ▼
MCP Server (DEFAULT + ONLY execution interface)
  │
  ▼
Shared Terminal (tmux / tmate)
  │   ▲
  │   │ (same PWD)
  ▼   │
Docker / VM ─────────── You
  │
  ▼
Mounted Project Directory (project root)
```

> **The shared terminal is the source of truth for execution and PWD.**

---

## 7️⃣ Enforcement Strategy (Reality-Aware)

Because Cursor cannot be hard-patched internally:

### ✔ Achieved via:

* MCP tool dominance
* Strong tool descriptions
* Single execution tool
* PWD-aware command wrapper
* Project-root resolution logic

### ❌ Not possible:

* 100% engine-level override of Cursor internals

Expected outcome:

* **95–99% correct automatic behavior**
* Zero manual terminal instructions in normal use

---

## 8️⃣ Acceptance Criteria (Final)

This system is correct if:

* [ ] You open a project → PWD is correct automatically
* [ ] You say “run tests” → MCP terminal runs them in project root
* [ ] You never type `cd`
* [ ] Cursor never uses its own terminal
* [ ] You see every command live
* [ ] You can interrupt anytime
* [ ] Both you and Cursor share the same terminal + directory

---

## 9️⃣ Plain-English Summary

You want Cursor to behave like:

> “I’m pair-programming with a human in a **shared terminal**, and that terminal is **the only place execution happens**, always in the **current project directory**, inferred automatically from context.”

That is:

* A valid requirement
* Architecturally sound
* Achievable with MCP + shared terminal
* Used by advanced AI workflows

---

## 🔜 Next Step (Implementation)

Now requirements are **fully frozen**.

Next logical step:

* I design the **exact MCP contract**
* Implement **PWD synchronization**
* Provide:

  * MCP server
  * tmux integration
  * Docker setup
  * Cursor config

