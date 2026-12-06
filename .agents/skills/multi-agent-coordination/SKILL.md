---
name: multi-agent-coordination
description: >-
  Operational playbook for Antigravity's hierarchical multi-agent organization: task
  decomposition, 7-status lifecycle, DAG dependencies, exclusive file ownership, inter-director
  handoffs, parallel execution (invoke_subagent, run_workflow, swarm), Antigravity depth/budget
  mitigation, structured 8-field reports, and reusable .agents/coordination/ templates.
---

# Multi-Agent Coordination Protocol

Run a disciplined, conflict-free, traceable multi-agent organization across game development, software/web, 2D art, 3D production, audio/VFX, and transversal quality teams.

## Bundled References & Templates

Read on demand relative to `~/.gemini/config/skills/multi-agent-coordination/`:
- `references/architecture-hierarchy.md` — full 48 custom + 4 native agent registry, boundaries, and routing matrix.
- `references/production-pipelines.md` — adaptive 2D, 3D, Software, Audio/VFX, and Mixed pipelines.
- `templates/coordination/` — reusable templates for `<workspace>/.agents/coordination/`:
  - `project-overview.md`, `agent-responsibilities.md`, `task-registry.md`, `dependency-map.md`, `integration-contracts.md`, `asset-inventory.md`, `production-pipelines.md`.
- `templates/reports/` — reusable templates for `<workspace>/.agents/reports/`:
  - `agent-report-template.md`, `quality-report-template.md`, `integration-report-template.md`.
- `scripts/validate_ecosystem.py` — automated integrity check for all `~/.gemini/config/agents/*.md` and referenced skills.

## 1. Task Schema & 7 Mandatory Statuses

Every coordinator decomposes complex missions into independent tasks tracked in `.agents/coordination/task-registry.md`. Every task MUST specify:
1. `ID` (e.g., `T-001`)
2. `Objectif`
3. `Description`
4. `Agent responsable` (single owner)
5. `Agents collaborateurs`
6. `Fichiers autorisés` (exclusive write ownership)
7. `Fichiers en lecture seule`
8. `Dépendances` (upstream task IDs / gates)
9. `Livrables attendus`
10. `Critères de réussite`
11. `Tests nécessaires`
12. `Statut` — **strictly one of:**
    - `pending` (waiting on upstream dependency)
    - `ready` (all dependencies met; eligible for dispatch/parallel run)
    - `in_progress` (currently assigned and executing)
    - `blocked` (stopped on missing prerequisite, contradiction, or tool/permission gate)
    - `review` (deliverable submitted; awaiting director/code-review/security/QA gate)
    - `completed` (deliverable verified independently and accepted)
    - `failed` (verification failed; triggers targeted fix or escalation)

## 2. Exclusive File Ownership (Zero Conflict Rule)

- **Two agents MUST NEVER edit the same file simultaneously.**
- Before dispatching parallel workers:
  1. Partition write paths so every file/directory belongs to at most one active agent.
  2. For shared contract files (`package.json`, `src/types/api.ts`, main entrypoints), assign a single owner (architect or coordinator during integration) or serialize edits.
  3. Whenever parallel authors edit or build in the same repository, use `Workspace: "share"` or `"branch"` (in `invoke_subagent`, `run_workflow`, or `swarm`) and land changes cleanly through `integration-specialist` / coordinator.

## 3. Inter-Director Collaboration & Handoffs

- Any director (`game-director`, `software-director`, `art-director`, `3d-director`) may request work from another director when a deliverable crosses domains (e.g., `game-director` requesting a 3D character from `3d-director`, or a web launcher from `software-director`).
- Every cross-director request specifies: Bloc A requirements, technical constraints (engine, dimensions, formats, contracts), target output paths, validation gates, and delivery handoff point.
- Whenever >= 2 directors deliver interacting outputs, involve `integration-specialist` before `qa-tester` sign-off.
- **Scale proportionally:** never mobilize the whole roster for a small single-domain task.

## 4. Real Antigravity Delegation Capabilities & Workarounds

Respect actual Antigravity runtime limits empirically verified in this environment (never fake unsupported behavior):
1. **Session-Start Agent Discovery:** Antigravity scans `~/.gemini/config/agents/*.md` at conversation startup. Newly created `.md` agent files become auto-mounted on the next new conversation; within the same session, load them immediately with `define_subagent` after reading `~/.gemini/config/agents/<name>.md`.
2. **Custom-Agent YAML `tools:` Registry Rule:** Only list proven built-in component tool names in `tools:` frontmatter (`read_file`, `edit_file`, `write_file`, `run_command`, `manage_task`, `search_web`, `ask_question`, `invoke_subagent`, `send_message`, `manage_subagents`, `define_subagent`, `schedule`, `run_workflow`).
   - **Never list `swarm` in custom-agent YAML `tools:`** — it crashes subagent construction with `unknown component: tool "swarm" not found in registry`.
   - **Do not list `call_mcp_tool`, `list_resources`, `read_resource` in YAML `tools:`** — Antigravity automatically injects MCP access (`call_mcp_tool`, `list_resources`, `read_resource`) into subagents when MCP servers are active.
3. **Context Budget Truncation:** with 48+ agents and 100+ skills, Antigravity's auto-injected `<subagents>` and `<skills>` lists may exclude some entries due to prompt budget caps.
   - *Mitigation for Skills:* every agent ALWAYS reads required skills directly by path via `read_file("~/.gemini/config/skills/<skill>/SKILL.md")`.
   - *Mitigation for Subagents:* if a target agent is absent from `<subagents>`, read `~/.gemini/config/agents/<agent>.md` and register it via `define_subagent` (setting `EnableWriteTools: false` for read-only auditors `code-reviewer` and `security-auditor`, `true` for authors/testers).
4. **Subagent Nesting Depth (`max_subagent_depth`):** in standard interactive Antigravity sessions, subagents spawned at depth 1 may or may not have nested `invoke_subagent` enabled depending on session config.
   - *Compatible Solution A (Direct Director Launch):* run the relevant director as `mainAgent` (`mainAgent: true`), placing all its specialists at depth 1.
   - *Compatible Solution B (Hub-and-Spoke Return):* when `prompt-engineer` or the root session invokes `project-router` or a director at depth 1 and depth-2 delegation is unavailable, the director returns an explicit, ready-to-execute Dispatch Plan (task IDs, target agent names, file scopes, contracts) to the root orchestrator, which dispatches specialists in parallel at depth 1.
   - *Compatible Solution C (`run_workflow` & `swarm`):* `run_workflow` executes Python-orchestrated `agent(type_name=...)` calls as **main agents** (supporting `parallel()` and `pipeline()` with `workspace="share"`/`"branch"`), and `swarm` (when available on the main agent) lets workers collaborate on a shared message board and spawn their own helpers.

## 5. Mandatory 8-Field Agent Report & 6-Step Blocker Protocol

- **Never assume an upstream agent finished** without receiving and verifying its concrete deliverable on disk.
- Every specialist returns all 8 sections:
  1. `Travail réalisé`
  2. `Fichiers créés`
  3. `Fichiers modifiés`
  4. `Décisions techniques`
  5. `Dépendances`
  6. `Problèmes`
  7. `Résultats des tests`
  8. `Travail restant`
- **Blocker protocol (6 steps):** (1) Identify exact issue, (2) Name affected task ID, (3) List missing dependencies, (4) Propose concrete options, (5) Escalate to coordinator (who respects user decisions / `.agents/project-context/decisions-and-rules.md`), (6) Never silently bypass a dependency or failing test.

## 6. Project Memory Coexistence (Zero Competing Memory Systems)

- Keep `.agents/project-context/` (`features.md`, `decisions-and-rules.md`, `changelog-and-issues.md`) as the **single source of truth** for validated user requirements and rules (owned by `prompt-engineer` governance).
- Use `.agents/coordination/` purely for operational execution state (tasks, dependencies, contracts, inventory) and `.agents/reports/` for agent/QA/integration reports.
- Never promote an unapproved agent suggestion (Bloc C) into `decisions-and-rules.md`.
