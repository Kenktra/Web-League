---
name: tauri-v2-rust
description: >-
  Builds, secures, tests, and packages cross-platform Desktop applications with Tauri v2, Rust, and
  React + TypeScript + Vite + Zustand: #[tauri::command] IPC bridges, typed Channel streaming,
  Tauri v2 ACL capabilities/permissions, scoped filesystem & SHA-256 game binary verification,
  safe child game process management, signed tauri-plugin-updater updates, and Windows/Linux/macOS
  bundling. Use whenever working on src-tauri/, tauri.conf.json, capabilities/*.json, Rust desktop
  commands, or React-to-Tauri IPC. Not for pure browser React UI (`react-patterns`,
  `react-best-practices`) or Bevy Rust games (`bevy-ecs`).
---

# Tauri v2 & Rust Desktop Engineering (`tauri-v2-rust`)

Production standards for a **Game Launcher Desktop** built on **Tauri v2 + Rust** (`src-tauri/`) paired with a **React + TypeScript + Vite + Zustand** frontend that also runs as a pure Web app.

## Scope & Anti-Duplicate Boundaries

- **This skill owns:** `src-tauri/` Rust architecture, `tauri.conf.json`, `src-tauri/capabilities/*.json` ACLs, typed `invoke` / `Channel` IPC contracts, native filesystem download/integrity checks, launching & monitoring external game executables, OS keyring token storage, signed `tauri-plugin-updater` flows, and Windows/Linux/macOS native installers.
- **Not this skill:** React component/state design (`react-patterns`, `react-best-practices`), Vite bundler config (`vite`), or GitHub Actions YAML matrices (`github-actions-ci`).

---

## 1. Dual Web + Desktop Runtime Abstraction (Critical for Game Launcher)

Because the frontend runs **both** in browsers (Web Launcher) and inside WebView2/WebKitGTK/WKWebView (Tauri v2 Desktop), **never** call `@tauri-apps/api/*` directly inside React components. Isolate native capabilities behind a typed runtime adapter:

```typescript
// src/platform/desktopBridge.ts
import { invoke, Channel, isTauri } from '@tauri-apps/api/core';

export interface DownloadProgressEvent {
  gameId: string;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  phase: 'downloading' | 'verifying' | 'extracting' | 'completed';
}

export interface GameLaunchResult {
  pid: number;
  startedAtUtc: string;
}

export const desktopBridge = {
  isDesktop: (): boolean => isTauri(),

  async installGameBuild(
    gameId: string,
    presignedUrl: string,
    expectedSha256: string,
    onProgress: (ev: DownloadProgressEvent) => void,
  ): Promise<void> {
    if (!isTauri()) {
      throw new Error('Native game installation requires the Desktop Launcher.');
    }
    const channel = new Channel<DownloadProgressEvent>();
    channel.onmessage = onProgress;
    await invoke<void>('install_game_build', {
      gameId,
      presignedUrl,
      expectedSha256,
      onProgress: channel,
    });
  },

  async launchInstalledGame(gameId: string, args: string[] = []): Promise<GameLaunchResult> {
    if (!isTauri()) {
      throw new Error('Launching local executables requires the Desktop Launcher.');
    }
    return invoke<GameLaunchResult>('launch_installed_game', { gameId, args });
  },
};
```

Feed `onProgress` into a **Zustand** store slice using throttled updates (`<= 10 Hz`) rather than firing React re-renders on every TCP chunk.

---

## 2. Rust Command, State & Error Architecture (`src-tauri/src/`)

### Structured Serializable Errors (`thiserror` + `serde::Serialize`)
Never return opaque `Result<T, String>`. Expose a typed, tagged error enum so TypeScript receives a deterministic error code without leaking host paths or secrets:

```rust
// src-tauri/src/error.rs
use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error, Serialize)]
#[serde(tag = "code", content = "detail", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LauncherError {
    #[error("Invalid game identifier")]
    InvalidGameId,
    #[error("Path traversal or unauthorized install directory rejected")]
    PathViolation,
    #[error("Integrity check failed: expected {expected}, got {actual}")]
    ChecksumMismatch { expected: String, actual: String },
    #[error("Game is already running (pid {pid})")]
    AlreadyRunning { pid: u32 },
    #[error("Network download failed: {0}")]
    Network(String),
    #[error("Filesystem I/O error: {0}")]
    Io(String),
}

impl From<std::io::Error> for LauncherError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err.kind().to_string())
    }
}
```

### Streaming Downloads + SHA-256 Verification via `tauri::ipc::Channel`
In Tauri v2, prefer `tauri::ipc::Channel<T>` over global `app.emit(...)` for high-throughput download streams, and **always verify SHA-256 before moving out of `.staging/`**:

```rust
// src-tauri/src/commands/installer.rs
use sha2::{Digest, Sha256};
use std::path::{Component, Path, PathBuf};
use tauri::{ipc::Channel, AppHandle, Manager, State};
use tokio::io::AsyncWriteExt;

use crate::error::LauncherError;
use crate::state::LauncherState;

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub game_id: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub speed_bps: u64,
    pub phase: &'static str,
}

/// Canonicalize & restrict game_id to [a-z0-9-] to block path traversal.
pub fn safe_game_dir(library_root: &Path, game_id: &str) -> Result<PathBuf, LauncherError> {
    if game_id.is_empty()
        || game_id.len() > 64
        || !game_id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    {
        return Err(LauncherError::InvalidGameId);
    }
    let joined = library_root.join(game_id);
    if joined.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err(LauncherError::PathViolation);
    }
    Ok(joined)
}

#[tauri::command]
pub async fn install_game_build(
    _app: AppHandle,
    state: State<'_, LauncherState>,
    game_id: String,
    presigned_url: String,
    expected_sha256: String,
    on_progress: Channel<DownloadProgress>,
) -> Result<(), LauncherError> {
    let install_dir = safe_game_dir(&state.library_root(), &game_id)?;
    let staging_path = install_dir.with_extension("part");
    tokio::fs::create_dir_all(install_dir.parent().ok_or(LauncherError::PathViolation)?).await?;

    let response = state
        .http_client()
        .get(&presigned_url)
        .send()
        .await
        .map_err(|e| LauncherError::Network(e.without_url().to_string()))?
        .error_for_status()
        .map_err(|e| LauncherError::Network(e.status().map(|s| s.to_string()).unwrap_or_default()))?;

    let total_bytes = response.content_length().unwrap_or(0);
    let mut file = tokio::fs::File::create(&staging_path).await?;
    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;
    let mut stream = response.bytes_stream();

    use futures_util::StreamExt;
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| LauncherError::Network(e.to_string()))?;
        hasher.update(&bytes);
        file.write_all(&bytes).await?;
        downloaded += bytes.len() as u64;
        let _ = on_progress.send(DownloadProgress {
            game_id: game_id.clone(),
            downloaded_bytes: downloaded,
            total_bytes,
            speed_bps: 0,
            phase: "downloading",
        });
    }
    file.flush().await?;
    drop(file);

    let actual_hex = hex::encode(hasher.finalize());
    if !actual_hex.eq_ignore_ascii_case(&expected_sha256) {
        let _ = tokio::fs::remove_file(&staging_path).await;
        return Err(LauncherError::ChecksumMismatch {
            expected: expected_sha256,
            actual: actual_hex,
        });
    }
    Ok(())
}
```

### Safe Game Process Spawning
- Never pass unsanitized shell strings to `cmd /C` or `sh -c`.
- Resolve the executable strictly from a signed manifest inside `library_root/<game_id>/`, verify it lies under the canonicalized `library_root`, spawn directly with `tokio::process::Command::new(exe_path).args(&validated_args).current_dir(&game_dir)`, and track active PIDs in `Mutex<HashMap<String, u32>>` so the user cannot double-launch or corrupt an active game during patching.

---

## 3. Tauri v2 Security, Capabilities & Permissions (`src-tauri/capabilities/`)

Tauri v2 replaces Tauri v1's global `allowlist` with fine-grained **Capabilities** (`src-tauri/capabilities/default.json`):

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "main-launcher-capability",
  "description": "Least-privilege capability for the main launcher window",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "updater:default",
    {
      "identifier": "fs:allow-app-local-data-read",
      "allow": [{ "path": "$APPLOCALDATA/games/**" }]
    }
  ]
}
```

### Security Rules
1. **Never** grant `shell:allow-execute` with wildcard arguments to the WebView frontend — expose a dedicated Rust `#[tauri::command] launch_installed_game(game_id)` that looks up the approved binary in Rust state.
2. **Never** store ASP.NET Core Identity refresh tokens in `localStorage` on Desktop — store refresh tokens in the OS credential vault (Windows Credential Manager / macOS Keychain / Linux Secret Service via `keyring` crate or encrypted `tauri-plugin-store`) and keep short-lived JWT access tokens in memory.
3. Enforce a strict **CSP** in `tauri.conf.json` (`default-src 'self'; connect-src 'self' https://api.yourdomain.com wss://api.yourdomain.com https://*.s3.amazonaws.com`).
4. Sign every update artifact (`tauri-plugin-updater` Minisign keypair) — never disable signature verification in `tauri.conf.json`.

---

## 4. Cross-Platform Packaging (Windows, Linux, macOS)

- **Windows:** NSIS (`nsis`) + MSI (`wix`) installers; WebView2 Evergreen bootstrapper; Authenticode signing in release CI.
- **Linux:** `deb`, `rpm`, and `AppImage` (install `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf` on Ubuntu 22.04/24.04 builders).
- **macOS:** Universal (`aarch64-apple-darwin` + `x86_64-apple-darwin`) `.app` and `.dmg`, hardened runtime + Apple notarization for Gatekeeper.

---

## 5. Anti-Patterns to Avoid

- **Blocking the Tokio / main WebView thread:** Never call `std::fs::*` or synchronous SHA-256 hashing on multi-GB archives inside the main thread — use `tokio::fs` or `tokio::task::spawn_blocking`.
- **Leaking presigned S3 query strings in error logs:** Strip URL query parameters (`e.without_url()`) before serializing errors or logging with `tracing` (`X-Amz-Signature` is a bearer credential!).
- **Hardcoding Windows path separators (`\`):** Always construct paths via `PathBuf::join` and `tauri::path::BaseDirectory` (`app_local_data_dir()`).
- **Unbounded IPC progress events:** Throttle `Channel::send` to every `50–100 ms` or `>= 256 KB` delta so the WebView JSON bridge never saturates.

---

## 6. Verification & Testing Procedure

1. **Check toolchain availability first:** verify `cargo --version` and `rustc --version` before running Rust commands (if Rust is not installed locally, state it honestly and validate static contracts + TypeScript mocks).
2. **Rust static checks & unit tests (`src-tauri/`):**
   ```powershell
   cargo fmt --manifest-path src-tauri/Cargo.toml --check
   cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
   cargo test --manifest-path src-tauri/Cargo.toml
   ```
   Include unit tests for `safe_game_dir` (`../` traversal rejection, uppercase/null-byte rejection), SHA-256 mismatch cleanup, and manifest validation using `tempfile::tempdir()`.
3. **Frontend IPC unit tests (Vitest):** use `@tauri-apps/api/mocks` (`mockIPC`, `mockWindows`) to test Zustand download/launch flows deterministically without booting a native window.
4. **Configuration schema check:** validate `src-tauri/tauri.conf.json` and `src-tauri/capabilities/*.json` parse cleanly as JSON and match declared window labels.
