# Agent Flow

Reusable autonomous development orchestration for Pi-based coding workflows.

This repository is the **v1 spec and build plan** for a portable, config-driven loop engine that works across projects:

- bootstrap any repo (`init`)
- run deterministic loops (`run`)
- validate environment/config (`doctor`)
- use Pi as a worker (fixer/planner), without hardcoding logic into each target repo

## Why this exists

Pi is intentionally minimal and extensible. Agent Flow provides a reusable orchestration layer on top of Pi primitives so you can run the same development automation in:

- local interactive sessions
- CI
- remote self-hosted runners

## Scope

This repo currently contains the **finalized v1 contract** and templates/examples, not production implementation code yet.

- Full spec: [`SPEC.md`](./SPEC.md)
- Examples: [`examples/`](./examples)

## v1 deliverables

1. `agent-flow init`
2. `agent-flow run`
3. `agent-flow doctor`
4. Repo contract (`agentflow.json`, managed AGENTS block, prompts, artifacts)
5. Pi fixer adapter (CLI mode first)

## Quick visualization

```text
Requirements + Repo state
          |
          v
   agent-flow init
   - writes config/contracts
   - optional SPEC.md
          |
          v
    agent-flow run
  gate -> fix -> gate ...
          |
          v
 artifacts + exit code
```

## Next step

Implement the CLI in this repo following `SPEC.md` acceptance criteria and milestones.
