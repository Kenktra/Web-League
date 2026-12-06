---
name: efcore-postgresql
description: >-
  Configures, optimizes, and migrates Entity Framework Core 8/9+ with PostgreSQL
  (Npgsql.EntityFrameworkCore.PostgreSQL) in C#/.NET backends: DbContext & IdentityDbContext setup,
  IEntityTypeConfiguration mappings, PostgreSQL xmin optimistic concurrency, JSONB/indexes,
  AsNoTracking & DTO projections, split queries, safe non-destructive dotnet ef migrations, and
  idempotent production migration bundles. Use whenever editing DbContext, EF Core entities, LINQ
  database queries, or EF migrations. Not for raw SQL/RLS tuning (`postgres-best-practices`) or
  engine-neutral schema modeling (`database-design-sql`).
---

# Entity Framework Core + PostgreSQL (`efcore-postgresql`)

Concrete C# data-access standards for **Entity Framework Core 8/9+** backed by **PostgreSQL (`Npgsql.EntityFrameworkCore.PostgreSQL`)** in a **Game Launcher** backend (users, ASP.NET Core Identity, game catalog, OS builds/patches, library entitlements, download sessions).

## Scope & Anti-Duplicate Boundaries

- **This skill owns:** `DbContext` / `IdentityDbContext` configuration, Npgsql options (`UseSnakeCaseNamingConvention`, retry resilience, enum/JSONB mappings), `IEntityTypeConfiguration<T>`, LINQ query performance, `xmin` optimistic concurrency, `dotnet ef` migration workflow, and integration tests against PostgreSQL.
- **Not this skill:** PostgreSQL engine/SQL-level indexing, `EXPLAIN ANALYZE`, connection poolers, and RLS (`postgres-best-practices`); relational normalization principles (`database-design-sql`); HTTP controllers/auth (`aspnetcore-csharp`).
- **Agent coordination rule:** Coordinate structural table/column/index changes with `database-specialist` before generating migrations, and **stop for explicit user approval** before any destructive migration (`DROP TABLE`, `DROP COLUMN`, narrowing column types).

---

## 1. `DbContext` & Npgsql Registration Best Practices

```csharp
// Launcher.Infrastructure/Persistence/LauncherDbContext.cs
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

public sealed class LauncherDbContext(DbContextOptions<LauncherDbContext> options)
    : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>(options)
{
    public DbSet<Game> Games => Set<Game>();
    public DbSet<GameBuild> GameBuilds => Set<GameBuild>();
    public DbSet<PlayerEntitlement> PlayerEntitlements => Set<PlayerEntitlement>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.HasPostgresExtension("citext");
        builder.ApplyConfigurationsFromAssembly(typeof(LauncherDbContext).Assembly);
    }
}
```

```csharp
// Registration in DependencyInjection.cs
services.AddDbContextPool<LauncherDbContext>(options =>
{
    options.UseNpgsql(
        configuration.GetConnectionString("Postgres"),
        npgsql =>
        {
            npgsql.MigrationsAssembly(typeof(LauncherDbContext).Assembly.FullName);
            npgsql.MigrationsHistoryTable("__ef_migrations_history", "public");
            npgsql.EnableRetryOnFailure(maxRetryCount: 3, maxRetryDelay: TimeSpan.FromSeconds(5), errorCodesToAdd: null);
            npgsql.CommandTimeout(30);
        })
        .UseSnakeCaseNamingConvention(); // e.g., EFCore.NamingConventions -> snake_case Postgres tables/columns
});
```

> **Important (`AddDbContextPool`):** When pooling `DbContext`, `LauncherDbContext` must **not** inject request-scoped services via its constructor (only `DbContextOptions<LauncherDbContext>`).

---

## 2. Explicit Entity Configuration (`IEntityTypeConfiguration<T>`)

Never pollute domain classes with `[Column]` / `[Index]` attributes when `IEntityTypeConfiguration<T>` keeps persistence concerns in `Launcher.Infrastructure`:

```csharp
// Launcher.Infrastructure/Persistence/Configurations/GameBuildConfiguration.cs
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

public sealed class GameBuildConfiguration : IEntityTypeConfiguration<GameBuild>
{
    public void Configure(EntityTypeBuilder<GameBuild> builder)
    {
        builder.ToTable("game_builds");
        builder.HasKey(b => b.Id);

        builder.Property(b => b.Version).HasMaxLength(32).IsRequired();
        builder.Property(b => b.OsPlatform).HasMaxLength(16).IsRequired();
        builder.Property(b => b.S3ObjectKey).HasMaxLength(512).IsRequired();
        builder.Property(b => b.Sha256).HasColumnType("char(64)").IsRequired();
        builder.Property(b => b.CreatedAtUtc).IsRequired();

        // PostgreSQL native system column optimistic concurrency token (zero extra column overhead)
        builder.Property<uint>("xmin").IsRowVersion();

        // Unique build per (game, platform, semver) + covering lookup index for active channel
        builder.HasIndex(b => new { b.GameId, b.OsPlatform, b.Channel, b.PublishedAtUtc })
            .HasDatabaseName("ix_game_builds_lookup");

        builder.HasIndex(b => new { b.GameId, b.OsPlatform, b.Version })
            .IsUnique()
            .HasDatabaseName("uq_game_builds_version");

        builder.HasOne(b => b.Game)
            .WithMany(g => g.Builds)
            .HasForeignKey(b => b.GameId)
            .OnDelete(DeleteBehavior.Restrict); // Never cascade-delete published builds accidentally!
    }
}
```

### PostgreSQL-Specific Type Rules
- **Timestamps:** Always store `DateTimeOffset` in UTC (`DateTimeOffset.UtcNow`) mapped to PostgreSQL `timestamptz`. Npgsql 6+ rejects `DateTimeKind.Local` / `Unspecified` for `timestamptz`!
- **Case-insensitive slugs/usernames:** Use normalized uppercase columns with unique B-tree indexes (Identity default) or PostgreSQL `citext` / deterministic collation — avoid `LOWER(col) = LOWER(@p)` without a functional index.
- **JSONB metadata:** Map structured patch notes or system requirements with `.ToJson()` (EF Core 8+) rather than unvalidated raw JSON strings.

---

## 3. High-Performance Query Rules

1. **Default to `.AsNoTracking()` + `.Select(...)` DTO projection on all read endpoints:**
   ```csharp
   var library = await db.PlayerEntitlements
       .AsNoTracking()
       .Where(e => e.UserId == userId && e.RevokedAtUtc == null)
       .OrderByDescending(e => e.LastPlayedAtUtc)
       .Select(e => new PlayerLibraryItemDto(
           e.GameId,
           e.Game.Title,
           e.Game.CoverImageUrl,
           e.Game.Builds
               .Where(b => b.OsPlatform == osPlatform && b.Channel == "stable")
               .OrderByDescending(b => b.PublishedAtUtc)
               .Select(b => b.Version)
               .FirstOrDefault()))
       .ToListAsync(ct);
   ```
2. **Prevent Cartesian Explosion on multi-collection loads:** When loading an aggregate with multiple 1:N collections for mutation, use `.AsSplitQuery()` (never single-query mega-JOINs across multiple collections).
3. **Pagination:** Use keyset/cursor pagination (`WHERE (published_at_utc, id) < (@lastTs, @lastId) ORDER BY published_at_utc DESC, id DESC LIMIT @take`) for large catalogs or activity feeds instead of large `OFFSET`.
4. **Bulk updates/deletes:** Use `ExecuteUpdateAsync` / `ExecuteDeleteAsync` (wrapped in an explicit transaction if paired with `SaveChangesAsync`) for revoking expired refresh tokens or marking notifications read.

---

## 4. Safe Migration Workflow (`dotnet ef`)

1. **Generate migration & ALWAYS inspect the generated `.cs` file before applying:**
   ```powershell
   dotnet ef migrations add AddGameBuildsTable `
     --project src/Launcher.Infrastructure `
     --startup-project src/Launcher.Api `
     --output-dir Persistence/Migrations
   ```
2. **Review checklist on generated `Up()` / `Down()`:**
   - Did EF Core silently emit `DropColumn` + `AddColumn` instead of `RenameColumn`? Fix it manually to `migrationBuilder.RenameColumn(...)`!
   - Does a new `NOT NULL` column on a populated table have a safe backfill / two-step expand-contract?
   - For large production tables, replace blocking index creation with `CREATE INDEX CONCURRENTLY` (outside a transaction) when needed.
3. **Production deployment:** Prefer **idempotent SQL scripts** (`dotnet ef migrations script --idempotent -o artifacts/migrate.sql`) or **EF Migration Bundles** (`dotnet ef migrations bundle --self-contained`) executed as an explicit pre-deploy CI/CD gate — **never** run `db.Database.MigrateAsync()` concurrently on startup across multiple API replicas without an advisory lock!

---

## 5. Anti-Patterns to Avoid

- **Client-side LINQ evaluation / N+1 loops:** Never execute `await db.GameBuilds.FirstOrDefaultAsync(...)` inside a `foreach` loop over games.
- **Swallowing `DbUpdateConcurrencyException`:** Catch concurrency conflicts explicitly and return `409 Conflict` (`ProblemDetails`) or retry the unit of work cleanly.
- **`EnableRetryOnFailure` + manual `BeginTransactionAsync` without execution strategy:** Wrap manual multi-step transactions inside `var strategy = db.Database.CreateExecutionStrategy(); await strategy.ExecuteAsync(async () => { ... });`.
- **Using SQLite In-Memory to fake PostgreSQL behavior:** SQLite ignores `timestamptz`, `xmin`, `jsonb`, and PostgreSQL unique/FK semantics. Use **Testcontainers for PostgreSQL** (`Testcontainers.PostgreSql`) when Docker is available, or clearly document any local Docker unavailability.

---

## 6. Verification & Testing Procedure

1. **Model & migration drift check (fails if `OnModelCreating` differs from latest migration snapshot):**
   ```powershell
   dotnet build --warnaserror
   dotnet ef migrations has-pending-model-changes `
     --project src/Launcher.Infrastructure `
     --startup-project src/Launcher.Api
   ```
2. **Generate and inspect idempotent SQL output:**
   ```powershell
   dotnet ef migrations script --idempotent `
     --project src/Launcher.Infrastructure `
     --startup-project src/Launcher.Api `
     --output artifacts/verify-migrations.sql
   ```
3. **Execute xUnit repository/integration tests** (`dotnet test`) verifying round-trip persistence, FK constraints, unique constraint violations (`23505` Postgres SqlState handling), and `xmin` concurrency detection.
