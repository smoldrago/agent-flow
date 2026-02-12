# Changelog

## [0.1.1] - 2026-02-12

### Added
- `agent-flow export` command for normalized run report generation.
- Optional workspace isolation via git worktrees (`config.workspace.mode = "worktree"`).
- Pi fixer JSON mode (`PI_FIXER_MODE=json`) with iteration-scoped JSONL event logs.
- Additional CLI and engine test coverage for worktree and export behavior.

## [0.1.0] - 2026-02-12

### Added
- Initial v1 implementation: `init`, `run`, `doctor`.
- Config-driven deterministic loop engine with artifacts.
- Repo bootstrap contracts (`AGENTS.md` managed block, prompts, optional `SPEC.md`).
- Pi fixer shell adapter generation.
