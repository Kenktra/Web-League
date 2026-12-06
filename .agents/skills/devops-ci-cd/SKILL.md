---
name: devops-ci-cd
description: >-
  Reproducible builds, CI/CD pipelines (GitHub Actions), environment configuration, secrets
  hygiene, containerization (Dockerfile/Compose), and safe release/rollback checklists. Use
  when automating tests, builds, scripts, containers, or deployment preparations.
---

# DevOps, CI/CD & Reproducible Environments

Build deterministic automation pipelines that fail fast on real defects and never leak secrets or deploy without explicit approval.

## When to use

- Creating or fixing GitHub Actions / CI workflows, build/test scripts, or release checklists.
- Writing `Dockerfile`, `.dockerignore`, `docker-compose.yml`, or `.env.example` templates.
- Designing safe rollback and environment separation (`dev` / `staging` / `prod`).

## Core workflow

1. **Audit existing tooling and scripts:** check `package.json`, lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `requirements.txt`), `.gitignore`, `.github/workflows/`, and verify which local CLIs exist (`git`, `gh`, `node`, `python`, `docker`).
2. **Make builds deterministic:**
   - Use lockfile-strict installs (`npm ci`, `pnpm install --frozen-lockfile`, pinned Python versions).
   - Pin base container images (avoid unpinned `:latest` in production) and pin GitHub Actions versions.
   - Ensure scripts work cleanly on the team's OS (watch Windows PowerShell vs POSIX shell differences).
3. **Structure CI pipelines cleanly:**
   - Minimal token scope: set `permissions: contents: read` at workflow top level and elevate only per job if explicitly required.
   - Fail-fast order: `install -> typecheck / lint -> unit & integration tests -> build -> security audit`.
   - Cache dependencies properly keyed on lockfile hashes.
4. **Enforce strict secrets & environment hygiene:**
   - Never commit `.env`, API keys, private keys, or credentials. Verify `.gitignore` excludes them.
   - Maintain a documented `.env.example` with placeholder values and comments explaining every variable.
   - Validate required environment variables at application startup.
5. **Containerization best practices (when requested):**
   - Multi-stage builds (build stage separate from slim runtime stage).
   - Non-root runtime `USER`, comprehensive `.dockerignore` (exclude `node_modules`, `.git`, `.env`, build caches).
   - Explicit `HEALTHCHECK` when running long-lived services.
6. **Human approval gate for releases/deployments:**
   - Prepare and validate everything up to dry-run / staging artifact locally.
   - **STOP** before any `git push`, public release tag, package publish, or production deployment and obtain explicit user authorization.

## Verify

- Validate YAML/JSON syntax (e.g., Python `json.loads` / YAML check).
- Run the exact CI build, typecheck, and test commands locally and observe exit code `0`.
- Scan modified files to verify zero real secrets/tokens are present.
- If `docker` is not installed locally, state explicitly that `docker build` / container runtime validation remains to be executed on a Docker-enabled host/runner.

## Related skills

- `git-advanced-workflows` — branching, rebasing, worktrees, bisect, and safe recovery.
- `api-security-best-practices` — secrets and runtime hardening.
- `itch-publish` / `steam-publish` — game store publishing (only with explicit authorization).
