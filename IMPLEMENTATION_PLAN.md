# Implementation Plan (v1)

This plan turns `SPEC.md` into executable work.

## Phase 1 — Foundations
- [ ] Build config schema validator
- [ ] Implement stage runner with timeout + env injection
- [ ] Implement artifact writer (`summary.json`, logs, resolved-config)
- [ ] Add unit tests for validation and stop conditions

## Phase 2 — CLI Surface
- [ ] `agent-flow init`
- [ ] `agent-flow run`
- [ ] `agent-flow doctor`
- [ ] Consistent exit codes and error messages

## Phase 3 — Repo Bootstrap Templates
- [ ] AGENTS managed block insertion/update
- [ ] `agentflow.json` profile generation (`node`, `python`, `generic`)
- [ ] `.agentflow/prompts/fix-from-gates.md` generation
- [ ] Empty repo `SPEC.md` generation from requirements

## Phase 4 — Pi Fixer Adapter
- [ ] CLI wrapper for Pi worker execution
- [ ] Prompt template rendering + variable injection
- [ ] Controlled runtime options (timeouts, tool scopes)
- [ ] End-to-end run test in fixture repo

## Phase 5 — Quality & Release
- [ ] Add deterministic tests for `init/run/doctor`
- [ ] Add fixtures: empty repo, node repo, python repo
- [ ] Add docs examples verification
- [ ] Tag v0.1.0

## Example Definition of Done
1. `agent-flow init --with-spec --requirements "..." --yes` produces expected files.
2. `agent-flow doctor` returns 0 with healthy setup.
3. `agent-flow run` produces artifact contract and deterministic stop reason.
