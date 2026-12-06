---
name: signalr-realtime
description: >-
  Implements, secures, and tests real-time bidirectional communication with ASP.NET Core SignalR
  (C#) and @microsoft/signalr (React + TypeScript + Zustand + Tauri Desktop): strongly-typed
  Hub<TClient> contracts, JWT WebSocket authentication, presence & group routing, automatic
  reconnect with state resynchronization, backplane readiness, and integration tests. Use whenever
  working on SignalR Hubs, IHubContext, @microsoft/signalr HubConnection, live patch/release push
  notifications, or player/friend presence. Not for REST endpoints (`aspnetcore-csharp`) or local
  Tauri Rust IPC (`tauri-v2-rust`).
---

# ASP.NET Core SignalR + React/TypeScript Real-Time (`signalr-realtime`)

End-to-end standards for real-time communication between an **ASP.NET Core** backend and **React Web + Tauri 2 Desktop** clients in a **Game Launcher** (instant game patch broadcasts, friend/player presence, remote install triggers, maintenance alerts).

## Scope & Anti-Duplicate Boundaries

- **This skill owns:** Strongly-typed `Hub<TClient>` C# contracts, `IHubContext<THub, TClient>` server-initiated pushes, SignalR JWT WebSocket auth (`OnMessageReceived`), `@microsoft/signalr` connection lifecycle + Zustand synchronization, reconnection recovery, rate-limiting hub methods, and SignalR xUnit/Playwright testing.
- **Not this skill:** REST API & ASP.NET Core Identity token issuance (`aspnetcore-csharp`); local Rust-to-WebView download progress channels (`tauri-v2-rust`).

---

## 1. Strongly-Typed Server Hubs (`Hub<ILauncherClient>`)

**Never** use untyped `Clients.All.SendAsync("magicString", payload)`! Define an explicit C# client interface mirrored in TypeScript so typos become compile-time errors:

```csharp
// Launcher.Application/Realtime/ILauncherClient.cs
namespace Launcher.Application.Realtime;

public sealed record GamePatchPublishedEvent(
    Guid GameId,
    string Channel,
    string NewVersion,
    string OsPlatform,
    bool Mandatory,
    DateTimeOffset PublishedAtUtc);

public sealed record FriendPresenceChangedEvent(
    Guid FriendUserId,
    string Status, // "online" | "playing" | "away" | "offline"
    Guid? ActiveGameId);

public interface ILauncherClient
{
    Task GamePatchPublished(GamePatchPublishedEvent payload);
    Task FriendPresenceChanged(FriendPresenceChangedEvent payload);
    Task EntitlementUpdated(Guid gameId, string action);
}
```

```csharp
// Launcher.Api/Hubs/LauncherHub.cs
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

[Authorize]
public sealed class LauncherHub(IPresenceTracker presenceTracker) : Hub<ILauncherClient>
{
    public override async Task OnConnectedAsync()
    {
        var userId = Context.UserIdentifier; // Populated from ClaimTypes.NameIdentifier / "sub"
        if (!string.IsNullOrEmpty(userId))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, $"user:{userId}");
            await presenceTracker.ConnectionOpenedAsync(Guid.Parse(userId), Context.ConnectionId);
        }
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var userId = Context.UserIdentifier;
        if (!string.IsNullOrEmpty(userId))
        {
            await presenceTracker.ConnectionClosedAsync(Guid.Parse(userId), Context.ConnectionId);
        }
        await base.OnDisconnectedAsync(exception);
    }

    public async Task SubscribeGameChannel(Guid gameId, string channel)
    {
        if (channel is not ("stable" or "beta"))
            throw new HubException("Unsupported release channel.");

        await Groups.AddToGroupAsync(Context.ConnectionId, $"game:{gameId}:{channel}");
    }
}
```

### Broadcasting from Domain/Application Services (`IHubContext`)
Keep Hubs thin! Broadcast release or entitlement updates from application handlers via `IHubContext<LauncherHub, ILauncherClient>`:

```csharp
await hubContext.Clients
    .Group($"game:{build.GameId}:{build.Channel}")
    .GamePatchPublished(new GamePatchPublishedEvent(
        build.GameId, build.Channel, build.Version, build.OsPlatform, build.IsMandatory, build.PublishedAtUtc));
```

---

## 2. JWT Authentication over WebSockets (`OnMessageReceived`)

Browser WebSockets cannot send custom `Authorization: Bearer` headers during the WS upgrade handshake, so `@microsoft/signalr` passes the token via `access_token` query string (or header in LongPolling/SSE/Node). Handle this explicitly and **strictly scope it to `/hubs/` paths**:

```csharp
// In JwtBearerOptions configuration (Program.cs)
options.Events = new JwtBearerEvents
{
    OnMessageReceived = context =>
    {
        var accessToken = context.Request.Query["access_token"];
        var path = context.HttpContext.Request.Path;
        if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
        {
            context.Token = accessToken;
        }
        return Task.CompletedTask;
    }
};
```

> **Security Rule:** Configure reverse proxies (Nginx/Traefik/Caddy) and ASP.NET Core request logging **never** to log raw query strings on `/hubs/*`, or enable WebSocket subprotocol/short-lived single-use WS ticket exchange so bearer tokens never persist in access logs.

---

## 3. React + TypeScript + Zustand Client Integration (`@microsoft/signalr`)

Manage **one singleton `HubConnection` per authenticated session** outside React render loops (never instantiate `HubConnectionBuilder` inside a component without singleton lifecycle control):

```typescript
// src/realtime/launcherSignalR.ts
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { useLauncherStore } from '../store/useLauncherStore';

let connection: HubConnection | null = null;

export function startLauncherRealtime(
  apiBaseUrl: string,
  getFreshAccessToken: () => Promise<string>,
): HubConnection {
  if (connection && connection.state !== HubConnectionState.Disconnected) {
    return connection;
  }

  connection = new HubConnectionBuilder()
    .withUrl(`${apiBaseUrl}/hubs/launcher`, {
      accessTokenFactory: getFreshAccessToken, // Invoked on initial connect AND every reconnect!
    })
    .withAutomaticReconnect([0, 1000, 2000, 5000, 10000, 30000])
    .configureLogging(import.meta.env.DEV ? LogLevel.Information : LogLevel.Warning)
    .build();

  connection.on('GamePatchPublished', (event) => {
    useLauncherStore.getState().applyAvailablePatch(event);
  });

  connection.on('FriendPresenceChanged', (event) => {
    useLauncherStore.getState().updateFriendPresence(event);
  });

  // CRITICAL: Groups do NOT survive server-side connection replacement!
  connection.onreconnected(async () => {
    const subscribedGames = useLauncherStore.getState().subscribedGameIds;
    await Promise.all(
      subscribedGames.map((gameId) => connection?.invoke('SubscribeGameChannel', gameId, 'stable')),
    );
    await useLauncherStore.getState().resyncMissedPatches();
  });

  void connection.start();
  return connection;
}

export async function stopLauncherRealtime(): Promise<void> {
  if (connection) {
    const current = connection;
    connection = null;
    await current.stop();
  }
}
```

---

## 4. Multi-Device Presence & Scale-Out Rules

- **Multi-connection per user:** A player can have **both** the Web Launcher and the Tauri Desktop Launcher open simultaneously! Track presence as a set of `ConnectionId`s per `UserId` — mark a user `"offline"` **only** when their active connection count reaches `0` (with a short grace period for transient reconnects).
- **Horizontal scaling:** If running `> 1` ASP.NET Core container replica behind a load balancer, configure Redis backplane (`AddStackExchangeRedis`) + sticky sessions (or `SkipNegotiation = true` with `HttpTransportType.WebSockets` only).
- **Payload discipline:** Keep SignalR messages compact (`< 16 KB` metadata notifications); never push binary patch chunks over SignalR.

---

## 5. Anti-Patterns to Avoid

- **Assuming SignalR groups persist across `onreconnected`:** A reconnect assigns a **new `ConnectionId`**, so all dynamic `Groups.AddToGroupAsync` memberships must be re-subscribed in `onreconnected` AND missed state must be reconciled via REST (`resyncMissedPatches()`).
- **Leaking duplicate `.on(...)` handlers on React StrictMode double-mount:** Register handlers once on the singleton connection or pair every `connection.on(event, fn)` with `connection.off(event, fn)` on cleanup.
- **Injecting `LauncherDbContext` directly into a long-lived singleton presence tracker:** Hubs are transient per invocation, whereas custom `IPresenceTracker` singletons must use `IServiceScopeFactory` or Redis/in-memory concurrent structures.
- **Returning internal C# exception details to clients:** Keep `EnableDetailedErrors = false` in Production (`AddSignalR(o => o.EnableDetailedErrors = builder.Environment.IsDevelopment())`) and throw `HubException("Safe user message")` only for expected domain errors.

---

## 6. Verification & Testing Procedure

1. **Backend SignalR integration test (`xUnit` + `WebApplicationFactory<Program>`):**
   Connect a real `Microsoft.AspNetCore.SignalR.Client.HubConnection` over `server.CreateHandler()` (`HttpMessageHandler`), authenticate with a test JWT, invoke `SubscribeGameChannel`, trigger a publish action, and await a `TaskCompletionSource<GamePatchPublishedEvent>` with a bounded timeout (`TimeSpan.FromSeconds(5)` — never `Thread.Sleep`!).
2. **Unauthenticated rejection test:** Verify connecting to `/hubs/launcher` without a valid JWT fails with `401 Unauthorized`.
3. **Frontend reconnect & store sync unit test (`Vitest`):** Mock `HubConnection` callbacks to verify `onreconnected` re-subscribes active game channels and updates the Zustand store cleanly without duplicate listeners.
