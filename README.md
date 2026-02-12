# Agent Flow

Reusable autonomous development orchestration for Pi-based coding workflows.

Agent Flow gives repositories a deterministic, agent-readable automation contract:

- `agent-flow init` → bootstrap repo policy and contracts
- `agent-flow doctor` → validate readiness
- `agent-flow run` → execute gate/fix loop with artifacts

## Status

v1 CLI is implemented in this repository according to `SPEC.md`.

## Install (local dev)

```bash
npm install
```

Use via Node directly during development:

```bash
node src/cli.mjs --help
```

Or from package bin after linking/installing:

```bash
agent-flow --help
```

## Commands

### `agent-flow init`

Bootstraps a repository with:

- `agentflow.json`
- managed block in `AGENTS.md`
- `.agentflow/prompts/fix-from-gates.md`
- `.agentflow/fix-worker-pi.sh`
- `.agentflow/bootstrap-report.json`
- `SPEC.md` (when repo is empty or `--with-spec`)

Example:

```bash
agent-flow init --requirements "Build a billing sync CLI" --with-spec --yes
```

### `agent-flow doctor`

Runs preflight checks:

- config validity
- required stage binaries
- Pi availability for Pi-based fixer
- Docker availability (warning only)

Example:

```bash
agent-flow doctor
```

### `agent-flow run`

Runs deterministic loop from config:

```text
gate -> fix -> gate -> ...
```

Artifacts are written to `artifacts/agent-flow` by default.

Example:

```bash
agent-flow run
agent-flow run --config .agentflow/profiles/strict.json
```

## Test

```bash
npm test
```

The test suite covers config validation, run loop behavior, init idempotency/contracts, doctor exit-code behavior, and CLI integration paths.

## Specification and Plan

- Final v1 contract: [`SPEC.md`](./SPEC.md)
- Implementation checklist: [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)
- Examples/templates: [`examples/`](./examples)
