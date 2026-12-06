---
name: playwright-e2e
description: >-
  Designs, writes, and maintains automated End-to-End (E2E) test suites with @playwright/test in
  TypeScript for full-stack Web + Game Launcher applications (React, Vite, Tailwind, Framer Motion,
  Zustand, React Router, ASP.NET Core REST API, SignalR WebSockets): playwright.config.ts, fast API
  storageState authentication, Page Object Model, accessible locators, deterministic WebSocket/API
  assertions, and CI sharding. Use when authoring or running *.spec.ts E2E tests or configuring
  @playwright/test. Not for interactive CLI exploration (`playwright-cli`), isolated component
  galleries (`playwright-component-testing`), or trace file CLI inspection (`playwright-trace`).
---

# Automated Full-Stack E2E Testing with `@playwright/test` (`playwright-e2e`)

Engineering standards for deterministic, flake-free **End-to-End (`@playwright/test`)** suites testing a **Game Launcher** across **React + Vite + Zustand + React Router + Framer Motion** and **ASP.NET Core + SignalR + PostgreSQL**.

## Scope & Anti-Duplicate Boundaries

- **This skill owns:** `playwright.config.ts`, `e2e/**/*.spec.ts` test architecture, fixture-driven `storageState` auth against ASP.NET Core Identity, Page Object Models (POM), WebSocket/SignalR & REST assertions, Tauri Web-mode vs Desktop-bridge mocking in browser E2E, and CI artifact/retry configuration.
- **Not this skill:** Interactive ad-hoc shell browsing (`playwright-cli`), isolated component mounting (`playwright-component-testing`), raw `.zip` trace CLI commands (`playwright-trace`), or Phaser canvas simulation testing (`game-testing`).

---

## 1. Production-Grade `playwright.config.ts`

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: './e2e/specs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/e2e-junit.xml' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    // Stabilize Framer Motion transitions when asserting layout/visibility
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/player.json',
      },
      dependencies: ['setup'],
    },
  ],
  webServer: process.env.E2E_EXTERNAL_SERVER
    ? undefined
    : {
        command: 'npm run dev -- --port 5173 --strictPort',
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
```

> **Add `e2e/.auth/`, `test-results/`, and `playwright-report/` to `.gitignore` immediately** so session cookies/JWTs are never committed.

---

## 2. Fast API Authentication Setup (`auth.setup.ts`)

Log in via the UI **once** in dedicated auth specs (`auth.spec.ts`), and authenticate all other specs in `< 200 ms` via a `setup` project hitting ASP.NET Core Identity directly:

```typescript
// e2e/specs/auth.setup.ts
import { test as setup, expect } from '@playwright/test';

const authFile = 'e2e/.auth/player.json';

setup('authenticate seeded player via API', async ({ page, request }) => {
  const apiUrl = process.env.E2E_API_URL ?? 'http://localhost:5000';
  const response = await request.post(`${apiUrl}/api/v1/auth/login`, {
    data: {
      email: process.env.E2E_PLAYER_EMAIL ?? 'player.e2e@example.test',
      password: process.env.E2E_PLAYER_PASSWORD ?? 'TestOnly_Pass#2026!',
    },
  });
  expect(response.ok()).toBeTruthy();

  // Navigate once to persist HttpOnly refresh cookies / session state cleanly
  await page.goto('/library');
  await expect(page.getByRole('heading', { name: /library|bibliothèque/i })).toBeVisible();
  await page.context().storageState({ path: authFile });
});
```

---

## 3. Resilient Locators, Framer Motion & SignalR Assertions

### Locator Priority Hierarchy (Strict)
1. `page.getByRole('button', { name: 'Install' })` / `getByLabel(...)` (validates accessibility simultaneously!).
2. `page.getByText(...)` / `getByPlaceholder(...)` for user-visible copy.
3. `page.getByTestId('game-card-bat-quest')` **only** when multiple identical controls need disambiguation.
4. **Never** bind specs to Tailwind utility classes (`.bg-zinc-900.px-4`) or deeply nested DOM XPaths.

### Asserting Real-Time SignalR Updates Deterministically
Never use `page.waitForTimeout(3000)`! Coordinate WebSocket readiness + server API trigger + auto-retrying web-first `expect(...)`:

```typescript
// e2e/specs/realtime-patch-banner.spec.ts
import { test, expect } from '@playwright/test';

test('displays live update badge when ASP.NET SignalR broadcasts a new game patch', async ({
  page,
  request,
}) => {
  const wsConnected = page.waitForEvent('websocket', (ws) => ws.url().includes('/hubs/launcher'));
  await page.goto('/library');
  await wsConnected;

  // Trigger patch publication via admin/test endpoint in ASP.NET Core
  const publishRes = await request.post(
    `${process.env.E2E_API_URL ?? 'http://localhost:5000'}/api/v1/admin/games/00000000-0000-0000-0000-000000000001/patches`,
    {
      headers: { Authorization: `Bearer ${process.env.E2E_ADMIN_TOKEN ?? ''}` },
      data: { version: '1.4.2', osPlatform: 'windows', channel: 'stable', mandatory: true },
    },
  );
  expect(publishRes.ok()).toBeTruthy();

  // Web-first assertion auto-waits for SignalR frame -> Zustand update -> React render
  const updateButton = page.getByRole('button', { name: /update to 1\.4\.2/i });
  await expect(updateButton).toBeVisible();
});
```

### Testing Desktop-Specific UI Flows in Browser E2E
For components that invoke `desktopBridge` (Tauri v2 IPC), inject `@tauri-apps/api/mocks` or `page.addInitScript(...)` in a dedicated Playwright fixture to simulate native download progress & OS errors while keeping shared Web+Desktop flows tested against the real ASP.NET Core backend.

---

## 4. Console & Uncaught Error Guardrail

Attach an automatic fixture in `e2e/fixtures.ts` that fails any test emitting unexpected `pageerror` exceptions or `500` API responses unless explicitly expected by a negative-path spec:

```typescript
page.on('pageerror', (err) => {
  throw new Error(`Uncaught browser exception during E2E: ${err.message}`);
});
```

---

## 5. Anti-Patterns to Avoid

- **Arbitrary sleeps (`waitForTimeout`):** Primary source of slow, flaky CI runs. Always await network responses (`page.waitForResponse`), WebSocket frames, or web-first `expect(locator).toBeVisible()`.
- **Shared mutable database state across parallel workers:** Give each test/worker isolated entities (unique user/game slug per test) so `fullyParallel: true` never causes race conditions.
- **Mocking your own backend in every E2E spec:** Mock external third-party outages or edge-case `503` errors via `page.route(...)`, but keep core user journeys running against the real ASP.NET Core + PostgreSQL stack!
- **Framer Motion exit animations blocking clicks:** Setting `reducedMotion: 'reduce'` in `playwright.config.ts` prevents long exit transitions from intercepting subsequent pointer actions (while keeping dedicated animation specs in a separate project with `reducedMotion: 'no-preference'`).

---

## 6. Verification & Testing Procedure

1. **Typecheck E2E specs alongside app code:**
   ```powershell
   npx tsc -p tsconfig.e2e.json --noEmit
   ```
2. **Execute headless E2E suite & confirm exit code `0`:**
   ```powershell
   npx playwright test
   ```
3. **Flake stress-check on newly added specs (especially SignalR/async flows):**
   ```powershell
   npx playwright test e2e/specs/realtime-patch-banner.spec.ts --repeat-each=3
   ```
4. **On failure:** inspect `test-results/**/trace.zip` (pair with `playwright-trace` skill) before changing production or test code.
