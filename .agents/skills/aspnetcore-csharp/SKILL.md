---
name: aspnetcore-csharp
description: >-
  Designs, secures, and tests modern C# 12/13 and ASP.NET Core 8/9+ backend APIs: Clean/Vertical
  Slice architecture, REST endpoints with RFC 9457 ProblemDetails, ASP.NET Core Identity with JWT
  access tokens + rotating refresh tokens + RBAC/policy authorization, S3-compatible presigned URL
  workflows for game builds/patches, rate limiting, and xUnit WebApplicationFactory integration
  tests. Use whenever working on .csproj/.sln files, ASP.NET Core controllers/Minimal APIs,
  Identity, or C# services. Not for EF Core/Npgsql specifics (`efcore-postgresql`), SignalR hubs
  (`signalr-realtime`), or Node.js backends (`backend-dev-guidelines`).
---

# Modern C# & ASP.NET Core Backend (`aspnetcore-csharp`)

Production engineering standards for a **Game Launcher Backend** written in **C# 12/13** and **ASP.NET Core 8/9+** serving both a **React Web** client and a **Tauri 2 Desktop** client.

## Scope & Anti-Duplicate Boundaries

- **This skill owns:** `.sln`/`.csproj` layout, DI lifetimes, C# 12/13 idioms, REST controllers/Minimal APIs, input validation, `ProblemDetails` error contracts, **ASP.NET Core Identity** + JWT/refresh-token/cookie auth + policies, S3-compatible object storage (`AWSSDK.S3` for AWS S3 / MinIO / Cloudflare R2) presigned URL delivery, built-in `RateLimiter`, health checks, and **xUnit** unit/integration testing.
- **Not this skill:** Entity Framework Core mappings, Npgsql queries, and migrations (`efcore-postgresql`); real-time SignalR hubs (`signalr-realtime`); generic language-neutral API checklists (`api-security-best-practices`).

---

## 1. Solution Structure & Modern C# Conventions

Organize the backend so domain logic has **zero dependency** on HTTP, EF Core, or AWS SDKs:

```text
backend/
├── src/
│   ├── Launcher.Domain/          # Entities, value objects, domain errors (0 NuGet framework deps)
│   ├── Launcher.Application/     # Use-cases, DTO records, validators, port interfaces (IStorageService)
│   ├── Launcher.Infrastructure/  # Identity, EF Core DbContext, S3 adapter, token/email providers
│   └── Launcher.Api/             # Program.cs, Endpoints/Controllers, SignalR Hubs, Middleware
└── tests/
    ├── Launcher.UnitTests/       # Domain + Application fast xUnit tests
    └── Launcher.IntegrationTests/# WebApplicationFactory<Program> + PostgreSQL tests
```

### Mandatory C# Rules
- Enable `<Nullable>enable</Nullable>`, `<ImplicitUsings>enable</ImplicitUsings>`, and `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` in `Directory.Build.props`.
- Use **immutable `sealed record`** types for all API Request/Response DTOs — **never** expose EF Core or `IdentityUser` entities directly in JSON responses.
- Propagate **`CancellationToken ct`** through every async controller/endpoint, application handler, EF Core query, and S3 call.
- Bind configuration with `builder.Services.AddOptions<JwtOptions>().BindConfiguration("Jwt").ValidateDataAnnotations().ValidateOnStart()` so missing secrets fail immediately at boot.

---

## 2. REST API Contracts & RFC 9457 `ProblemDetails`

Register global exception handling (`AddProblemDetails()` + `IExceptionHandler`) so 100% of `4xx`/`5xx` responses share one predictable JSON schema consumed by React/Tauri without leaking stack traces:

```csharp
// Launcher.Api/Contracts/GameReleaseDtos.cs
namespace Launcher.Api.Contracts;

public sealed record GameBuildManifestDto(
    Guid GameId,
    string Version,
    string OsPlatform, // "windows" | "linux" | "macos"
    long SizeBytes,
    string Sha256,
    Uri PresignedDownloadUrl,
    DateTimeOffset ExpiresAtUtc);
```

```csharp
// Minimal API group or [ApiController] with explicit TypedResults for OpenAPI generation
var gamesGroup = app.MapGroup("/api/v1/games")
    .RequireAuthorization("AuthenticatedPlayer")
    .RequireRateLimiting("api-per-user");

gamesGroup.MapGet("/{gameId:guid}/builds/{osPlatform}/download", async Task<Results<Ok<GameBuildManifestDto>, NotFound, ForbidHttpResult>> (
    Guid gameId,
    string osPlatform,
    ClaimsPrincipal user,
    IGameDistributionService distribution,
    CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (userId is null) return TypedResults.Forbid();

    var result = await distribution.CreateDownloadTicketAsync(Guid.Parse(userId), gameId, osPlatform, ct);
    return result.Match<Results<Ok<GameBuildManifestDto>, NotFound, ForbidHttpResult>>(
        manifest => TypedResults.Ok(manifest),
        notFound => TypedResults.NotFound(),
        forbidden => TypedResults.Forbid());
});
```

---

## 3. ASP.NET Core Identity + Hybrid Web & Tauri Auth Architecture

A Game Launcher serves **both** browser sessions and native Tauri Desktop sessions:
1. **Password hashing & lockout:** Use `AddIdentityCore<ApplicationUser>` with ASP.NET Core Identity's PBKDF2/Argon2 password hasher, `RequireUniqueEmail = true`, and account lockout (`MaxFailedAccessAttempts = 5`, `DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15)`).
2. **Short-lived JWT Access Tokens (`10–15 min`) + Rotating Refresh Tokens (`7–30 days`):**
   - Store only the **SHA-256 hash** of the refresh token in PostgreSQL (`RefreshTokens` table with `TokenHash`, `FamilyId`, `ExpiresAtUtc`, `RevokedAtUtc`, `ReplacedByTokenHash`).
   - On refresh reuse of an already-rotated token, **revoke the entire `FamilyId`** immediately (compromise detection).
   - **Web client:** deliver the refresh token via `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` cookie; keep the access token in memory.
   - **Tauri Desktop client:** return the refresh token only when requested over the explicit desktop auth flow so Rust stores it in the OS credential vault (never `localStorage`).
3. **Policy-Based Authorization:** Define named policies (`RequireAdminPublisher`, `OwnsGameEntitlement`) via `IAuthorizationHandler` rather than scattering role string checks across endpoints.

---

## 4. S3-Compatible Storage (`AWSSDK.S3`) for Game Builds & Patches

Never stream multi-gigabyte game archives through the ASP.NET Core process! Authenticate ownership in ASP.NET Core, then issue a **short-lived S3 presigned `GET` (or multipart `PUT` for publishers) URL**:

```csharp
// Launcher.Infrastructure/Storage/S3BuildStorageService.cs
using Amazon.S3;
using Amazon.S3.Model;

public sealed class S3BuildStorageService(IAmazonS3 s3, IOptions<S3StorageOptions> options) : IBuildStorageService
{
    public Uri GeneratePresignedDownloadUrl(string objectKey, string fileName, TimeSpan ttl)
    {
        // Force ForcePathStyle = true in AmazonS3Config when using MinIO / local Docker S3!
        var request = new GetPreSignedUrlRequest
        {
            BucketName = options.Value.BuildsBucket,
            Key = objectKey,
            Verb = HttpVerb.GET,
            Expires = DateTime.UtcNow.Add(ttl), // Keep short: 5 to 15 minutes
            ResponseHeaderOverrides = new ResponseHeaderOverrides
            {
                ContentDisposition = $"attachment; filename=\"{Path.GetFileName(fileName)}\""
            }
        };
        return new Uri(s3.GetPreSignedURL(request));
    }
}
```

---

## 5. Security & Performance Hardening

- **CORS:** Never combine `.AllowAnyOrigin()` with `.AllowCredentials()`. Configure an explicit allowlist from config (`http://localhost:5173`, `tauri://localhost`, `http://tauri.localhost`, production HTTPS web origin).
- **Rate Limiting (`Microsoft.AspNetCore.RateLimiting`):** Apply a strict fixed/sliding window policy on `/api/v1/auth/*` (e.g., 5 attempts / minute / IP) and a token-bucket policy keyed on authenticated `userId` for API/download-ticket endpoints.
- **Async & Memory:** Never call `.Result` or `.Wait()` (thread-pool starvation). Use `System.Text.Json` source generators or pooled buffers on hot endpoints.

---

## 6. Anti-Patterns to Avoid

- **Captive Dependencies:** Injecting a `Scoped` service (`AppDbContext`, `UserManager<T>`) into a `Singleton` service crashes or corrupts state across requests — inject `IServiceScopeFactory` inside singletons/background `BackgroundService` workers.
- **Returning `IdentityResult.Errors` raw on login failure:** Never reveal whether an email exists on login (`401 ProblemDetails` with generic `"Invalid credentials"`).
- **Hardcoding secrets in `appsettings.json`:** Keep `appsettings.json` secret-free; use `dotnet user-secrets` in local dev and environment variables (`Jwt__SigningKey`, `ConnectionStrings__Postgres`, `S3__SecretKey`) in Docker/CI.
- **Missing `ForcePathStyle = true` for S3-compatible stores:** MinIO and self-hosted S3 containers fail DNS virtual-host resolution inside Docker Compose unless `ForcePathStyle = true` is configured on `AmazonS3Config`.

---

## 7. Verification & Testing Procedure (`xUnit` + `WebApplicationFactory`)

1. **Restore, build & static analysis (zero warnings):**
   ```powershell
   dotnet restore
   dotnet build --no-restore -warnaserror
   ```
2. **Unit & Integration test suite (`xUnit`):**
   ```powershell
   dotnet test --no-build --verbosity normal
   ```
3. **Mandatory xUnit test coverage for new endpoints:**
   - Happy path (`200 OK` / `201 Created` matching DTO contract).
   - Unauthenticated (`401 Unauthorized`) and unauthorized/unowned game (`403 Forbidden`).
   - Invalid payload (`400 Bad Request` returning `ValidationProblemDetails`).
   - Refresh token rotation & replay revocation test.
