---
name: systematic-debugging
description: >-
  Evidence-based root-cause debugging workflow: deterministic reproduction, log and stacktrace
  analysis, hypothesis isolation, git bisect for regressions, minimal root-cause fixes, and
  mandatory regression tests without ever silencing errors. Use for any bug, crash, flaky test,
  or regression.
---

# Systematic Debugging

Find and fix the real root cause — never patch symptoms or silence failures.

## When to use

- Investigating runtime crashes, wrong state/outputs, failing tests, race conditions, or regressions.
- Analyzing stacktraces, Playwright traces, browser console/network errors, or memory leaks.

## Core workflow (6 steps)

1. **Capture exact failure evidence:** read the complete error message, stacktrace, logs, inputs, environment/versions, and recent git history (`git log -n 10`, `git diff`). Never guess from a truncated log.
2. **Reproduce deterministically first:** run the failing test, command, or minimal script and **observe the failure firsthand**. If you cannot reproduce it yet, tighten inputs/seed/state until it reproduces reliably.
3. **Narrow the fault by bisection:**
   - For regressions: use `git bisect` (or inspect commits touching the failing path) to pinpoint the exact introducing commit.
   - For logic/state bugs: trace data flow from input boundary to failure point (check assumptions at each boundary: types, nullability, async ordering, mutation, encoding, timezone, off-by-one).
   - Form one falsifiable hypothesis at a time; test it before jumping to edits.
4. **Prove the root cause:** identify the exact `file:line` and mechanism explaining *why* the failure occurs — including why existing tests did not catch it.
5. **Fix cleanly at the root cause:**
   - Apply the minimal change that resolves the cause without breaking validated rules (`.agents/project-context/decisions-and-rules.md`) or altering unrelated behavior.
   - If the buggy file belongs to another active specialist, hand off the root-cause diagnosis and patch plan via the coordinator instead of editing out-of-scope files.
6. **Lock in a regression test and re-verify:**
   - Write (or update) an automated test that **fails without the fix** and **passes with the fix**.
   - Remove every temporary debug print/log/file.
   - Re-run typecheck, build, and the full affected test suite.

## Non-negotiable prohibitions

- **NEVER** swallow exceptions (`catch {}`), loosen test assertions, skip tests (`test.skip`), add arbitrary `sleep()` hacks, or silence TypeScript with `as any` to turn a red check green.
- **NEVER** claim a bug is fixed without observing reproduction fail before and pass after.

## Verify

- Confirm exact command output for: (a) before-fix reproduction, (b) after-fix pass, (c) full test suite + typecheck/build, and (d) `git diff` clean of debug artifacts.

## Related skills

- `git-advanced-workflows` — `git bisect` and history inspection.
- `playwright-trace` — inspecting E2E browser traces.
- `memory-leak-debugging` / `cookie-debugging` / `chrome-devtools` — live browser/Node diagnostics.
