# Agent Flow v1 Specification (Final Build Plan)

Status: **Finalized v1 scope**

---

## 1) Problem Statement

Teams using Pi can build powerful workflows, but orchestration logic is often duplicated per repository. This causes:

- inconsistent setup
- hardcoded commands and paths
- poor portability across projects
- weak remote/self-hosted operability

**Agent Flow** standardizes this by providing a reusable, config-driven orchestration package that initializes repositories and runs deterministic development loops.

---

## 2) Product Goals

### Primary goals

1. **Portable orchestration** across repositories.
2. **Deterministic execution** with explicit config, timeouts, and iteration budgets.
3. **Agent-readable contracts** so Pi knows what to do via files it auto-loads (`AGENTS.md`).
4. **Empty-repo bootstrap** including spec generation.
5. **First-class local + remote execution** with the same behavior.

### Non-goals (v1)

- Built-in PR creation/merge automation.
- Multi-worker parallel orchestration.
- Long-running queue daemon.
- Rich interactive Pi extension UI.
- Deep language-specific scaffold generators beyond baseline templates.

---

## 3) Core Product Shape

Agent Flow is a CLI package with 3 commands:

1. `agent-flow init`  
   Bootstrap a repo from requirements + repo detection.

2. `agent-flow run`  
   Execute orchestration loop using `agentflow.json`.

3. `agent-flow doctor`  
   Validate environment, config, and required tooling.

### Execution model (run)

```text
gate -> (if fail) fix -> gate -> ... until:
- gate passes, OR
- max iterations reached, OR
- fix fails and stopOnFixFailure=true
```

---

## 4) Architecture

### 4.1 Layers

1. **Engine (reusable, repo-agnostic)**
   - state machine
   - config validation
   - stage execution
   - artifact writing

2. **Adapters**
   - Pi fixer adapter (spawn Pi CLI in v1)
   - future adapters (RPC, other workers)

3. **Repo contract files**
   - `agentflow.json`
   - managed section in `AGENTS.md`
   - optional `SPEC.md`
   - `.agentflow/prompts/*`

### 4.2 Why not extension-first

Pi extensions are ideal for TUI UX, but remote/self-hosted automation needs a standalone binary/CLI. Therefore:

- **Primary:** standalone `agent-flow` CLI
- **Optional later:** Pi extension wrapper for interactive controls

---

## 5) Repository Contract (required outputs of `init`)

After successful `init`, the target repo MUST contain:

- `agentflow.json`
- `AGENTS.md` (with managed block markers)
- `.agentflow/prompts/fix-from-gates.md`
- `.agentflow/bootstrap-report.json`

Conditional:
- `SPEC.md` if repo is empty OR `--with-spec` flag is passed

Recommended:
- scripts entry (`agent:loop`) in project task runner (e.g. package.json)

### Managed AGENTS section

Agent Flow only manages content between markers:

```md
<!-- agent-flow:start -->
... managed by agent-flow ...
<!-- agent-flow:end -->
```

Everything outside markers is preserved.

---

## 6) CLI Contract (v1)

## 6.1 `agent-flow init`

### Purpose
Initialize repo policy and agent instructions from requirements and repo context.

### Inputs
- repo directory (current working directory by default)
- optional requirement text/file
- optional profile override

### Flags
- `--requirements "<text>"`
- `--requirements-file <path>`
- `--profile auto|node|python|go|generic` (default: `auto`)
- `--with-spec`
- `--config <path>` (default: `agentflow.json`)
- `--yes` (non-interactive)

### Behavior
1. Detect repo state/type.
2. Resolve profile.
3. Create/update contract files.
4. Generate `SPEC.md` if required.
5. Write `.agentflow/bootstrap-report.json` (decision trace).

### Exit codes
- `0` success
- `1` failure

---

## 6.2 `agent-flow run`

### Purpose
Run deterministic gate/fix loop from config.

### Flags
- `--config <path>` (default: `agentflow.json`)

### Behavior
1. Validate config.
2. Create artifacts dir.
3. Run loop with stage env injection.
4. Persist logs and summary.

### Exit codes
- `0` converged (gate pass)
- `1` not converged / execution failure

---

## 6.3 `agent-flow doctor`

### Purpose
Preflight validation before automation.

### Checks
- config schema validity
- required binaries for configured stages
- Pi availability if Pi fixer is configured
- optional Docker availability

### Exit codes
- `0` healthy
- `2` validation/preflight failure
- `1` unexpected runtime error

---

## 7) Configuration Schema (v1)

File: `agentflow.json`

```json
{
  "version": 1,
  "name": "my-project-flow",
  "maxIterations": 4,
  "artifactsDir": "artifacts/agent-flow",
  "stopOnFixFailure": true,
  "stages": {
    "gate": {
      "command": "npm run gates",
      "timeoutMs": 720000,
      "env": {}
    },
    "fix": {
      "command": "node .agentflow/fix-worker.mjs",
      "timeoutMs": 1200000,
      "env": {}
    }
  }
}
```

### Rules
- `version` MUST equal `1`
- `maxIterations` integer >= 1
- `stages.gate` REQUIRED
- `stages.fix` OPTIONAL
- `timeoutMs` integer >= 1
- `env` object of string→string coercible values

---

## 8) Stage Runtime Contract

For every stage execution, runner MUST inject:

- `AGENT_LOOP_ITERATION`
- `AGENT_LOOP_STAGE`

Additionally for `fix` stage:
- `AGENT_LOOP_GATE_LOG` (path to current iteration gate log)

The runner MUST persist:

- `iter-XX-gate.log`
- `iter-XX-fix.log` (if run)
- `summary.json`
- `resolved-config.json`

under `artifactsDir`.

---

## 9) Pi Fixer Adapter Contract (v1)

v1 adapter uses spawned Pi CLI (non-interactive).

### Adapter responsibilities
1. Read gate failure context and relevant files.
2. Instruct Pi to patch code to satisfy gates.
3. Apply changes in working tree.
4. Return proper exit code.

### Recommended invocation constraints
- bounded timeout
- explicit tool scope if needed
- deterministic prompt template from `.agentflow/prompts/fix-from-gates.md`

### Why CLI first
Simple, robust, minimal integration risk. RPC/SDK adapter can be added in v1.1+.

---

## 10) Empty Repo + Spec Generation Contract

If target repo is empty (or `--with-spec` is passed), `init` MUST create `SPEC.md` containing:

1. Project overview
2. Goals and non-goals
3. Functional requirements
4. Non-functional requirements
5. Milestones
6. Acceptance criteria
7. Initial gate plan

The source of truth for this spec is user requirements passed via `--requirements` or `--requirements-file`.

---

## 11) Security and Safety Baseline

1. No hidden network behavior beyond stage commands.
2. No secret generation/storage in repo files.
3. All automation decisions are persisted in bootstrap and run artifacts.
4. No mutation of user AGENTS content outside managed markers.
5. Timeouts mandatory on all stages.

---

## 12) Observability & Artifacts

Required artifacts:

- `.agentflow/bootstrap-report.json`
- `<artifactsDir>/resolved-config.json`
- `<artifactsDir>/summary.json`
- `<artifactsDir>/iter-XX-*.log`

`summary.json` MUST include:
- startedAt / finishedAt
- configPath
- converged (boolean)
- stopReason
- finalIteration
- per-iteration stage records

---

## 13) Examples

### 13.1 Existing Node repo

```bash
agent-flow init --profile node --yes
agent-flow doctor
agent-flow run
```

### 13.2 Empty repo with specification-first bootstrap

```bash
agent-flow init \
  --requirements "Build a TypeScript CLI that syncs invoices from Stripe to PostgreSQL." \
  --with-spec \
  --yes
```

Outputs include `SPEC.md` + repo contract files.

### 13.3 Alternate config file

```bash
agent-flow run --config .agentflow/profiles/strict.json
```

---

## 14) Acceptance Criteria (v1 release gate)

1. `init` creates/updates required files with correct markers and idempotency.
2. `run` executes deterministic loop from config only (no legacy ad-hoc flags).
3. `doctor` catches missing prerequisites and invalid config.
4. Empty repo + requirements produces usable `SPEC.md` skeleton.
5. Artifacts are complete and machine-readable.
6. Same config works in local shell and CI runner.

---

## 15) Implementation Milestones

### M1 — Engine + config schema
- config parser/validator
- stage executor
- artifact writer

### M2 — CLI commands
- init
- run
- doctor

### M3 — Pi fixer adapter
- template-based prompt execution
- deterministic exit behavior

### M4 — profile templates
- node
- python
- generic

### M5 — CI smoke
- run in sample repos and verify artifact contract

---

## 16) Open Questions (deferred to v1.1+)

1. Should fixer default to Pi JSON mode for structured event logging?
2. Should worktree isolation be built in or externalized to controller?
3. Should PR creation be adapter-based module (GitHub/GitLab)?

---

## 17) Final Decision Summary

- Build **standalone CLI first**, not extension-first.
- Use **config-driven loop** only.
- Keep **repo-specific policy in files**, engine reusable.
- Use **Pi as pluggable worker adapter**.
- Keep v1 minimal, deterministic, and auditable.
