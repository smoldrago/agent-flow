# Implementation Plan (v1)

This tracks implementation against `SPEC.md`.

## Phase 1 — Foundations
- [x] Build config schema validator
- [x] Implement stage runner with timeout + env injection
- [x] Implement artifact writer (`summary.json`, logs, resolved-config)
- [x] Add unit tests for validation and stop conditions

## Phase 2 — CLI Surface
- [x] `agent-flow init`
- [x] `agent-flow run`
- [x] `agent-flow doctor`
- [x] Consistent exit codes and error messages

## Phase 3 — Repo Bootstrap Templates
- [x] AGENTS managed block insertion/update
- [x] `agentflow.json` profile generation (`node`, `python`, `generic`)
- [x] `.agentflow/prompts/fix-from-gates.md` generation
- [x] Empty repo `SPEC.md` generation from requirements

## Phase 4 — Pi Fixer Adapter
- [x] CLI wrapper script for Pi worker execution (`.agentflow/fix-worker-pi.sh`)
- [x] Prompt template rendering + variable injection
- [x] Controlled runtime options (tools/model/thinking/timeout env)
- [x] End-to-end contract test for generated adapter script

## Phase 5 — Quality & Release
- [x] Add deterministic tests for `init/run/doctor`
- [x] Add fixture-style coverage via temp repos (empty/node/python)
- [x] Add docs usage examples
- [x] Add CI workflow (`.github/workflows/ci.yml`)

## Definition of Done (met)
1. `agent-flow init --with-spec --requirements "..." --yes` produces expected files.
2. `agent-flow doctor` returns 0 for healthy setup and 2 for validation/preflight failures.
3. `agent-flow run` produces artifact contract and deterministic stop reason.

## v1.1 Extensions (met)
- [x] Add `agent-flow export` for normalized machine-readable run reports.
- [x] Add optional git worktree isolation mode (`workspace.mode = "worktree"`).
- [x] Add Pi fixer JSON event mode (`PI_FIXER_MODE=json`) with iteration-scoped logs.
- [x] Add integration tests for export and worktree failure/success paths.
