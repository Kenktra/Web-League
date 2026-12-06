---
name: software-architecture
description: >-
  Designs modular, decoupled software architectures for web, backend, desktop, and CLI
  applications: layer boundaries, explicit API/DTO interface contracts, dependency direction,
  ADR documentation, and file-ownership partitioning for parallel development. Use before
  building or refactoring multi-module software systems.
---

# Software Architecture

Design clear, testable, evolvable software boundaries before writing implementation code.

## When to use

- Starting a web app, desktop app, API service, CLI tool, or multi-module refactor.
- Defining Frontend ↔ Backend ↔ Database contracts before parallel implementation.
- Auditing module coupling, circular dependencies, or proposed major third-party dependencies.

## Core workflow

1. **Inspect reality first:** read `package.json`, `tsconfig.json` / `pyproject.toml`, entrypoints, directory tree, existing tests, and `.agents/project-context/decisions-and-rules.md`.
2. **Choose the simplest fitting architecture:**
   - Small utility / single script → flat modules, zero ceremonial abstraction.
   - Web/API service → layered (`routes/controllers → services/domain → repositories/infra`) with domain logic free of HTTP/framework imports.
   - Full-stack / desktop app → shared contract types (`shared/contracts/`) consumed by both client and server without sharing server-only secrets or DB code.
3. **Enforce unidirectional dependencies:**
   - `UI / HTTP Adapters` → `Application / Domain Services` → `Interfaces (Ports)` ← `DB / External Adapters`.
   - Zero circular imports (`A -> B -> A`).
4. **Freeze explicit contracts before parallel work:**
   - Every endpoint specifies: method, path, auth/role requirement, request schema, response schema, pagination format, and exact HTTP error codes (`400`, `401`, `403`, `404`, `409`, `422`, `500`).
   - Every shared event or DTO specifies exact TypeScript/JSON types and versioning strategy.
5. **Map exclusive file ownership:** assign each module/directory to one specialist so `frontend-developer`, `backend-developer`, and `database-specialist` never edit the same file concurrently.
6. **Document structural trade-offs (ADR):** record Context, Decision, Alternatives Considered, and Consequences without mutating validated user rules without approval.

## Architecture quality gates

- [ ] Every original user requirement (Bloc A) maps cleanly to an owning module.
- [ ] Core business logic is unit-testable without booting HTTP servers, browsers, or live databases.
- [ ] External inputs are validated at system boundaries (API controllers, CLI parsers, env loaders).
- [ ] Configuration/secrets come from validated environment variables, never hardcoded constants.
- [ ] No heavyweight third-party dependency introduced without justification and user/director approval.

## Verify

- Check TypeScript contracts compile cleanly: `npx tsc --noEmit`.
- Check for circular imports or boundary leaks (e.g., client importing server modules, domain importing Express/React).
- Cross-check every contract field with `backend-developer`, `frontend-developer`, `database-specialist`, and `security-auditor`.

## Related skills

- `typescript-best-practices` — strict typing and discriminated unions.
- `backend-dev-guidelines` — Node.js/Express layered service standards.
- `react-patterns` — frontend component and state architecture.
- `database-design-sql` — relational schema and migration rules.
- `api-security-best-practices` — auth, input validation, and API hardening.
