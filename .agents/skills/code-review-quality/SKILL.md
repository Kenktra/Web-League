---
name: code-review-quality
description: >-
  Structured read-only code review methodology covering requirement fidelity, correctness,
  edge cases, maintainability, conventions, typing, resource cleanup, and prioritized actionable
  feedback. Use when reviewing pull requests, diffs, or completed specialist modules.
---

# Code Review & Quality Audit

Deliver independent, high-signal, read-only code reviews that catch real defects without nitpicking or overriding author ownership.

## When to use

- Reviewing completed code from `frontend-developer`, `backend-developer`, `gameplay-developer`, `game-systems-developer`, `technical-artist`, or `database-specialist` before final QA sign-off.

## Six-axis review checklist

1. **Requirement Fidelity (Bloc A):** does the implementation match every requested behavior without silently dropping, altering, or replacing features? Are `.agents/project-context/decisions-and-rules.md` invariants intact?
2. **Correctness & Edge Cases:**
   - Null/undefined/empty collections, boundary values (`0`, negative, max), division by zero.
   - Async error propagation, race conditions, stale closures, unawaited promises.
   - State mutations leaking across callers or retries.
3. **Architecture & Contracts:**
   - Respects module boundaries, unidirectional dependencies, and `integration-contracts.md`.
   - Zero accidental cross-layer leakage (UI containing business rules, routes containing SQL).
4. **Type Safety & Error Handling:**
   - No unjustified `any`, unsafe casts, or swallowed errors (`catch {}`).
   - Actionable, non-leaking error messages at boundaries.
5. **Resource Hygiene & Performance:**
   - Event listeners, timers, subscriptions, file handles, and DB connections cleaned up properly.
   - No obvious O(n²) hot loops, N+1 DB queries, or per-frame heap allocations in game loops.
6. **Readability, Conventions & Testability:**
   - Matches repository naming, formatting, and patterns.
   - Clear function boundaries; no dead code, commented-out blocks, or leftover debug logs.
   - Tests assert real behavior (not mocked tautologies or skipped cases).

## Severity classification

- **`[BLOQUANT]`** — Correctness bug, regression, requirement gap, contract break, security flaw, resource leak, or build failure. Must be fixed and re-reviewed before merge/delivery.
- **`[IMPORTANT]`** — Maintainability risk, missing edge-case test, brittle coupling, or convention violation that should be addressed now unless explicitly deferred by the coordinator.
- **`[SUGGESTION]`** — Non-blocking readability or optional refactoring idea (never blocks approval).

## Review output format

Every finding MUST include:
- Severity tag (`[BLOQUANT]` / `[IMPORTANT]` / `[SUGGESTION]`)
- Exact `file:line` verified via `read_file`
- Concrete problem and impact
- Minimal recommended fix
- Owning specialist who should apply the change

## Verify

- Confirm every cited file path and line number directly against disk.
- Run read-only static checks if available (`npx tsc --noEmit`, linter without `--fix`) and report exact outputs.
- Never edit production code yourself during a read-only review; re-review the updated diff after the responsible developer fixes `[BLOQUANT]` items.

## Related skills

- `typescript-best-practices` — strict TS patterns.
- `software-architecture` — coupling and boundary checks.
- `api-security-best-practices` / `frontend-security-coder` — security handoff triggers for `security-auditor`.
