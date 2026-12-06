---
name: database-design-sql
description: >-
  Engine-aware relational database design and SQL workflow for PostgreSQL, MySQL, and SQLite:
  entity modeling, referential integrity, indexing, safe transactions, query tuning, and
  non-destructive versioned migrations. Use before creating or changing database schemas,
  writing migrations, or optimizing slow SQL queries.
---

# Database Design & SQL (PostgreSQL, MySQL, SQLite)

Design durable relational schemas and safe, reversible migrations without risking data loss.

## When to use

- Designing tables, relationships (1:1, 1:N, N:N), constraints, and indexes.
- Writing schema migrations, seed scripts, or transactional repository queries.
- Diagnosing N+1 queries, deadlocks, lock contention, or missing indexes.
- Pair with `postgres-best-practices` whenever the target engine is PostgreSQL/Supabase.

## Core workflow

1. **Confirm the exact target RDBMS and version** (PostgreSQL, MySQL/MariaDB, or SQLite) and migration tool (raw SQL, Prisma, Drizzle, Knex, Flyway, Alembic). Never mix SQL dialects.
2. **Coordinate with `backend-developer` first** to capture real read/write access patterns, uniqueness rules, pagination needs, and deletion semantics (hard delete vs soft delete/audit).
3. **Model integrity in the database, not only in app code:**
   - Explicit primary keys (`BIGINT GENERATED ALWAYS AS IDENTITY` / `UUID` / `INTEGER PRIMARY KEY`).
   - Foreign keys with explicit `ON DELETE` / `ON UPDATE` actions (and `PRAGMA foreign_keys = ON;` per connection in SQLite!).
   - `NOT NULL`, `UNIQUE`, `CHECK` constraints, and exact numeric types (`NUMERIC`/`DECIMAL` or integer minor units for money — never `FLOAT`/`DOUBLE`).
   - Store timestamps in UTC (`TIMESTAMPTZ` in Postgres, ISO-8601 UTC or epoch ms in SQLite).
4. **Index for real query shapes:**
   - Always index foreign-key columns used in joins/deletes.
   - Order composite index columns by equality predicates first, range/sort columns second.
   - Avoid redundant indexes that slow down writes without serving queries.
5. **Design transactions safely:**
   - Keep transactions short; never hold DB locks across external HTTP/network calls.
   - Lock rows in a deterministic order to prevent deadlocks.
   - Always use parameterized queries (`$1`, `?`) — zero string concatenation with untrusted inputs.
6. **Follow Expand-and-Contract for zero-data-loss migrations:**
   - **Additive (safe):** new tables, nullable columns or columns with safe defaults, new indexes (`CONCURRENTLY` in Postgres when supported).
   - **Destructive (STOP — explicit user authorization mandatory):** `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, irreversible type narrowing, or bulk data deletion. Never edit an already-applied migration; always add a new versioned migration.

## Dialect quick gotchas

| Concern | PostgreSQL | MySQL | SQLite |
| :--- | :--- | :--- | :--- |
| Foreign keys | Enforced by default | Requires InnoDB | Must enable `PRAGMA foreign_keys = ON` per connection |
| Money / exact decimals | `NUMERIC(12,2)` or integer cents | `DECIMAL(12,2)` or integer cents | Integer cents (`INTEGER`) |
| Concurrency | MVCC row locks | InnoDB row locks | Enable `PRAGMA journal_mode = WAL;` for concurrent reads |
| Case-insensitive search | `CITEXT` or functional index `LOWER(col)` | Collation-dependent (`utf8mb4_0900_ai_ci`) | `COLLATE NOCASE` or `LOWER(col)` index |

## Verify

- **SQLite (verified available via Python 3.12 stdlib `sqlite3`):** apply full DDL from scratch in an in-memory or temp DB, run `PRAGMA foreign_keys = ON; PRAGMA integrity_check;`, test constraint violations and `EXPLAIN QUERY PLAN`.
- **PostgreSQL / MySQL:** run the project's migration validator or `EXPLAIN` if a local server exists; if no local server is installed, perform static dialect validation and explicitly report that live execution against the target DB remains pending.

## Related skills

- `postgres-best-practices` — deep PostgreSQL/Supabase tuning, RLS, vacuum, locking, and JSONB indexing.
- `backend-dev-guidelines` — repository/service integration.
- `api-security-best-practices` — SQL injection prevention and least-privilege access.
