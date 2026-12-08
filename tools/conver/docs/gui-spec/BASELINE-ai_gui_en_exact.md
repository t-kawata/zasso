# Complete AI-Driven GUI Design & Implementation Specification (Tauri v2.13 × Liquid Glass × Multi-Platform × i18n)

---

## Chapter 0: AI Agent Behavioral Directives & Hard Constraints (System Directives & Guardrails)

### 0.1 Pinned Tech Stack Matrix (As of Dec 2026 Latest Stable)

Pin all packages/crates to verified latest stable versions below. Downgrading to legacy generations (Vite 6 / TypeScript 5 / i18next 26 / rusqlite 0.32, etc.) prohibited.

| Layer | Technology / Package | Pinned Version / Constraint | Selection Rationale / Technical Basis |
| --- | --- | --- | --- |
| **Core Runtime** | `tauri` / `tauri-build` | `^2.13.0` (`2`) | Unified Desktop (Ubuntu/Win/Mac) + Mobile (Android/iOS) IPC & Capabilities v2 |
| **Rust Toolchain** | `rustc` / `cargo` | `1.100.1+` (`edition = "2024"`) | Native async traits, `DropGuard`, Cargo `unused_dependencies` lint |
| **Type-Safe IPC** | `tauri-specta` / `specta` / `specta-typescript` | `^2.0.0-rc.29` / `^2.0.0-rc.25` / `^0.0.12` | Rust-to-TS auto-codegen, namespace splitting, branded types, `BigIntExportBehavior::Number` |
| **Package Manager** | `pnpm` | `^12.26.0` | Strict `node_modules`, fast hardlinks, workspace reproducibility |
| **Build Tool** | `vite` / `@vitejs/plugin-react` | `^8.4.0` / `latest` | Rolldown-based ultra-fast bundler, Dev Server `allow-list` compliant |
| **UI Framework** | `react` / `react-dom` | `^19.3.1` | React Compiler compatible, built-in `useActionState` / `useOptimistic` |
| **Language** | `typescript` | `^7.0.0` (Go native `tsc`) | 8–12x faster type checking via native compiler (`strict: true`, `baseUrl` deprecated/removed) |
| **Styling Engine** | `tailwindcss` / `@tailwindcss/vite` | `^4.3.5` | CSS-first `@theme` & `@utility` engine (`tailwind.config.ts` completely eliminated) |
| **UI Components** | `shadcn` CLI / `tw-animate-css` / `lucide-react` | `^4.22.1` / `latest` / `^1.88.0` | Code-owned primitives (legacy `shadcn-ui` package prohibited) |
| **Liquid Glass** | **glasscn** + **LiquiKit** | Registry Direct (`@glasscn`, `@liquikit` + standard fallback) | Physical optical refraction, specular highlights, OKLCH-ready source-expanded registries |
| **Native Glass** | `tauri-plugin-liquid-glass` | `^0.1.6` | macOS 26+ `NSGlassEffectView` native integration (auto-fallback on other OSes) |
| **State & Data** | `@tanstack/react-query` / `zustand` / `vaul` | `^5.108.5` / `^5.1.0` / `^1.1.2` | IPC caching & optimistic updates, lightweight UI store, mobile swipe drawers |
| **i18n (JA/EN/ZH)** | `i18next` / `react-i18next` / `i18next-cli` | `^27.2.11` / `^18.0.3` / `latest` | Interpolation type-checking, `Trans` auto-rerender, mandatory 3 languages (`ja`, `en`, `zh-CN`), static key extraction |
| **Persistence** | `sea-orm` / `sea-orm-migration` / `libsqlite3-sys` | `^2.0.3` / `^2.0.3` / `bundled` | Full ORM abstraction (SQLite / MySQL / PostgreSQL cross-compatible, zero dynamic C linking) |
| **Testing & E2E** | `vitest` / `@testing-library/react` / `@playwright/test` / `@axe-core/playwright` | `^5.1.2` / `latest` / `latest` / `latest` | Vite 8 integrated fast unit tests, IPC-mocked E2E, automated WCAG AA contrast audit |

### 0.2 16 Ironclad Directives of AI-Driven Development (Mandatory Hard Constraints)

1. **CLI-Only Execution Principle:** Manual browser actions, IDE GUI clicks, and manual file-edit instructions prohibited. Execute all workflows via non-interactive CLI commands (`pnpm`, `cargo`, `npx shadcn@latest`, `adb`, `xcrun`, `gh`).
2. **Direct Code Ownership & Registry Fallback Principle:** UI components must not be black-box npm libraries; expand source directly into `src/components/ui/` and `src/components/glass/` via `shadcn` v4 CLI registry. External registry priority: use **`@glasscn` as primary foundation**, restricting `@liquikit` to specialized widgets absent from `glasscn`. If external registry URLs return 404 or fail due to network restrictions, do not halt—expand via standard `npx shadcn@latest add <component> --yes` and auto-inject `.glass-panel` from `src/index.css` into the root element of expanded components (`card.tsx`, `dialog.tsx`, etc.).
3. **Single-Source Design Token & CSS Layer Principle:** Outside `src/components/glass/*` and `src/components/ui/*` (registry-expanded primitives), hardcoding raw colors (`#ffffff`, `bg-white/20`) or arbitrary `backdrop-blur-[12px]` in app code (`src/screens/*`, `src/components/shell/*`) outside `src/index.css` `@theme` is prohibited. Route all styling through `@theme` tokens (including Light/Dark shadcn semantic variables) or `@utility` / `@layer components` definitions (`.glass-panel` / `.glass-readable-scrim`).
4. **Type-Safe IPC & Full-Duplex Communication Principle:** Raw `invoke("cmd_name")` calls in frontend prohibited. Always invoke type-safely via `tauri-specta`-generated `src/bindings.ts` (`commands.*` / `events.*`). Place `#[specta::specta]` immediately below `#[tauri::command]` in Rust, and specify `Typescript::default().bigint(BigIntExportBehavior::Number)`. Use `commands.*` for request-response, `tauri_specta::Event` (`events.*`) for backend state notifications, `tauri::ipc::Channel<T>` for high-frequency progress streams, and `asset://` protocol (`convertFileSrc`) or raw `tauri::ipc::Response` handlers (without `#[specta::specta]`) for large binary transfers; JSON serialization of `Vec<u8>` prohibited.
5. **Single Backend Boundary & Full ORM Abstraction (Zero Raw SQL) Principle:** Do not execute DB operations, filesystem I/O, or external HTTP requests (use Rust `reqwest` + `rustls-tls`) directly from frontend; consolidate all through Rust commands (`commands::*`) (omit `@tauri-apps/plugin-fs` / `tauri-plugin-fs` to minimize attack surface). Abstract persistence completely via **SeaORM v2.x (`sea-orm` / `sea-orm-migration`)**; **raw SQL strings (`execute_unprepared`, `Statement::from_string`, `Expr::cust`, etc.) strictly prohibited**. Write all table schemas, queries, and UPSERTs (`OnConflict`) using SeaORM type-safe builders (SQLite / MySQL / PostgreSQL universal types with explicit column lengths), and inject in-memory (`sqlite::memory:`) or `tempfile::tempdir()` during tests to avoid polluting dev/prod DBs.
6. **Frontend Node.js Isolation Principle:** Importing Node.js built-in modules (`fs`, `path`, `crypto`, `child_process`, `os`) or Node-only npm packages under `src/` strictly prohibited. Route all OS operations through Rust commands or least-privilege `@tauri-apps/plugin-*`.
7. **i18n Hardcoding Prohibition & IME Guard Principle:** Hardcoding UI display strings (English, Japanese, Chinese literals, etc.) in TSX/TS strictly prohibited. Define all strings in `src/locales/{ja,en,zh-CN}/*.json`, render via `useTranslation()` `t('namespace:key')`, and pass static extraction & missing-key verification via `i18next-cli`. To protect Japanese/Chinese IME input, always check `!e.nativeEvent.isComposing` in all search/submit form keyboard event handlers.
8. **Sandbox & Path Normalization Principle:** Relative paths (`./data.db`, etc.) in file I/O prohibited. Always resolve paths via Rust `app.path().app_data_dir()` or `app_cache_dir()`. When constructing SQLite URIs on Windows, always normalize backslashes to forward slashes (`.replace('\\', "/")`).
9. **Least Privilege, Secrets & Storage Safety Principle:** `*:allow-all` and unrestricted recursive file permissions in `src-tauri/capabilities/*.json` prohibited. Hardcoding keystores/API keys in source or writing plaintext secrets to disk prohibited (reference directly in memory via `System.getenv(...)` in Gradle, etc.). In production builds (`import.meta.env.PROD`), mask internal paths/DB details from console output, and version all `localStorage` keys to auto-reset on invalid/corrupt values.
10. **Pure Rust / Cross-Compilation & Async Send Safety Principle:** Adding system OpenSSL or dynamic C library dependencies to `Cargo.toml` prohibited. Always specify `default-features = false` + `rustls` / `bundled` features, passing both host `cargo check` and `cargo check --target aarch64-linux-android`. Never hold `std::sync::MutexGuard` across `.await` points inside `async` commands (enforce `tokio::sync::Mutex` or explicit scope drops).
11. **i18next v27 / react-i18next v18 Breaking Changes Compliance Principle:** Because `i18next` v27 changed default `fallbackLng` and `returnEmptyString` to `false`, explicitly specify `fallbackLng: "en"` and `returnEmptyString: false` during initialization.
12. **TypeScript 7.0 Compatibility Principle:** Because TypeScript 7.0 (Go native `tsc`) ships without a programmatic API, do not install legacy toolchains that directly `import` TS APIs (`typescript-eslint`, etc.). Omit deprecated `baseUrl` in `tsconfig.json`, and standardize static analysis on `tsc --noEmit` + `biome` (Biome v2 schema compliant).
13. **Glass Nesting Prohibition & Portal Isolation Principle:** Nesting `.glass-panel` or translucent glass surfaces (`--color-glass-surface`) inside a parent with `backdrop-filter` (`.glass-panel`) prohibited (prevents stacking-context blur loss and contrast degradation). Render all modals, dialogs, drawers, and toasts directly under document root via React Portal, and use opaque/solid semantic tokens (`--color-input`, etc.) for inner elements (inputs, etc.).
14. **State Management Responsibility Separation Principle:** Never mix persistence targets: (1) Server/DB persistent data (user data, persistent app settings) -> **Rust SeaORM DB ⇄ TanStack Query**; (2) Global transient UI state (active screen, modal state, search query, toasts) -> **Zustand (`uiStore`)**; (3) Instant startup language detection cache prior to DB connection only -> **`localStorage` (versioned)**.
15. **Accessibility & Light/Dark Dual-Mode Principle:** Define `@theme` tokens (including full shadcn semantic variables) supporting both OS `prefers-color-scheme` (Light/Dark), preserving readability in both modes under `prefers-reduced-transparency: reduce`. Implement keyboard focus rings, ARIA attributes (`aria-current`, `aria-label`), and `Escape`-key dismissal on all interactive elements.
16. **Autonomous E2E, Visual & WCAG AA Contrast Verification Principle:** Upon completing UI implementation, run Playwright (`__TAURI_INTERNALS__` IPC/event mock injection + `@axe-core/playwright`) to capture screenshots for both Desktop (`1440x900`) and Mobile (`393x852`), execute trilingual switching E2E flows, and run automated WCAG 2.1 AA contrast ratio (`>= 4.5:1`) audits proving zero violations.

### 0.3 Primary-Source Discovery & Self-Resolution Protocol

Speculative implementation on errors or spec ambiguities prohibited; retrieve primary sources in strict order below (complete offline/sandboxed environments using Steps 1–2 local sources only):

1. **Direct Inspection of Local Type Definitions & Installed Sources (Highest Priority / Offline-Complete):**

* `.d.ts` type definition files under `node_modules/` and `src-tauri/target/doc`
* `cargo doc --manifest-path src-tauri/Cargo.toml --no-deps`

2. **Local CLI Help Verification:**

* `pnpm tauri --help` / `pnpm tauri android --help` / `pnpm tauri ios --help`
* `npx shadcn@latest info` / `npx shadcn@latest --help`
* `pnpm exec i18next-cli --help` / `pnpm exec playwright --help`

3. **Direct Official Documentation URL Reference (Network-Enabled Environments Only):**

* Tauri v2.13 Docs: `[https://v2.tauri.app/reference/cli/](https://v2.tauri.app/reference/cli/)` | `[https://v2.tauri.app/security/capabilities/](https://v2.tauri.app/security/capabilities/)` | `[https://v2.tauri.app/develop/debug/linux-graphics/](https://v2.tauri.app/develop/debug/linux-graphics/)` | `[https://v2.tauri.app/develop/tests/mocking/](https://v2.tauri.app/develop/tests/mocking/)`
* SeaORM v2.x Docs: `[https://www.sea-ql.org/SeaORM/docs/index/](https://www.sea-ql.org/SeaORM/docs/index/)`
* Tailwind CSS v4.3: `[https://tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme)`
* shadcn/ui CLI v4: `[https://ui.shadcn.com/docs/tailwind-v4](https://ui.shadcn.com/docs/tailwind-v4)` | `[https://ui.shadcn.com/docs/cli](https://ui.shadcn.com/docs/cli)`
* glasscn Registry: `[https://glasscn.app/docs/installation](https://glasscn.app/docs/installation)` (`[https://glasscn.app/r/registry.json](https://glasscn.app/r/registry.json)`)
* LiquiKit Registry: `[https://github.com/aggarwal-h/liquikit](https://github.com/aggarwal-h/liquikit)` (`[https://liquikit.dev/r/](https://liquikit.dev/r/){name}.json`)
* tauri-specta v2: `[https://github.com/specta-rs/tauri-specta/releases](https://github.com/specta-rs/tauri-specta/releases)` | `[https://specta.dev/docs/tauri-specta](https://specta.dev/docs/tauri-specta)`
* i18next v27 / react-i18next v18: `[https://www.i18next.com/blog/i18next-27-react-i18next-18](https://www.i18next.com/blog/i18next-27-react-i18next-18)`

---

## Chapter 1: Cross-Platform CLI-Only Workspace Bootstrap

### 1.1 Non-Interactive Host-OS System Dependency Installation

#### A. Ubuntu Desktop (24.04 / 26.04 LTS) Full Setup

```bash
sudo apt-get update && sudo apt-get install -y \
  libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev \
  libssl-dev libayatana-appindicator3-dev librsvg2-dev \
  openjdk-17-jdk unzip clang cmake pkg-config libudev-dev

# Install Rust 1.100+ & all targets (Google Play 64-bit compliant; exclude 32-bit i686)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
rustup update stable
rustup target add \
  aarch64-linux-android armv7-linux-androideabi x86_64-linux-android \
  x86_64-unknown-linux-gnu aarch64-unknown-linux-gnu

# Install Node.js 22 LTS & pnpm 12.26+
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
npm install -g pnpm@latest

# Android Command Line Tools (dynamic latest revision resolution, fully non-interactive CLI setup)
export ANDROID_HOME="$HOME/Android/Sdk"
mkdir -p "$ANDROID_HOME/cmdline-tools"
CMDTOOLS_URL=$(curl -fsSL https://developer.android.com/studio | grep -oE 'https://dl\.google\.com/android/repository/commandlinetools-linux-[0-9]+_latest\.zip' | head -n 1)
CMDTOOLS_URL="${CMDTOOLS_URL:-https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip}"
wget -q "$CMDTOOLS_URL" -O /tmp/cmdline-tools.zip
unzip -q /tmp/cmdline-tools.zip -d "$ANDROID_HOME/cmdline-tools"
mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
rm -f /tmp/cmdline-tools.zip
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
yes | sdkmanager --licenses
sdkmanager --update
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;27.2.12479018"
# Dynamically resolve latest installed NDK path (prevents version mismatch)
export NDK_HOME=$(ls -d "$ANDROID_HOME/ndk/"* 2>/dev/null | sort -V | tail -n 1)

# Prevent WebKitGTK blank screen / DMABUF crash on Ubuntu Wayland (persist to ~/.bashrc)
grep -q "WEBKIT_DISABLE_DMABUF_RENDERER" ~/.bashrc || cat << 'EOF' >> ~/.bashrc
export WEBKIT_DISABLE_DMABUF_RENDERER=1
export ANDROID_HOME="$HOME/Android/Sdk"
export NDK_HOME=$(ls -d "$ANDROID_HOME/ndk/"* 2>/dev/null | sort -V | tail -n 1)
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
EOF


```

#### B. macOS (Apple Silicon / Intel) Full Setup

```bash
brew install node pnpm rustup-init openjdk@17
rustup-init -y && source "$HOME/.cargo/env"
rustup update stable
rustup target add \
  aarch64-apple-darwin x86_64-apple-darwin \
  aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios \
  aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
xcode-select --install || true
sudo xcodebuild -license accept || true


```

#### C. Windows 11 (Admin PowerShell) Full Setup

```powershell
winget install --id Rustlang.Rustup -e --silent
winget install --id OpenJS.NodeJS.LTS -e --silent
winget install --id pnpm.pnpm -e --silent
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --silent --override "--wait --quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
rustup target add x86_64-pc-windows-msvc aarch64-pc-windows-msvc aarch64-linux-android


```

### 1.2 Workspace Initialization & Strict Directory Tree

Generate project non-interactively in target `<WORKSPACE_DIR>` and strip unneeded template boilerplate:

```bash
mkdir -p <WORKSPACE_DIR> && cd <WORKSPACE_DIR>
pnpm create tauri-app . --template react-ts --manager pnpm --identifier com.app.liquidglass --app-name LiquidGlassApp --yes
# Remove unused create-tauri-app initial boilerplate files
rm -rf src/assets src/App.css
pnpm install


```

Mandatory `.gitignore` configuration (prevents accidental commit of build artifacts, secrets, and audit screenshots):

```bash
cat << 'EOF' > .gitignore
node_modules/
dist/
.env
.env.*
!.env.example
.audit-screenshots/
playwright-report/
test-results/
src-tauri/target/
src-tauri/gen/
*.keystore
*.jks
keystore.properties
EOF


```

Canonical directory structure (AI must not scatter files outside this hierarchy):

```text
<WORKSPACE_DIR>/
├── .gitignore                       # Exclude secrets, build artifacts, and audit screenshots
├── CLAUDE.md                        # AI agent behavioral directives & project-specific rules
├── biome.json                       # Biome v2 (Rust-based ultra-fast linter/formatter - TS 7.0 ready)
├── components.json                  # shadcn CLI v4 + glasscn + LiquiKit registry definitions
├── index.html                       # HTML entry with mandatory viewport-fit=cover
├── package.json
├── playwright.config.ts             # Playwright E2E & WCAG AA contrast audit config
├── vite.config.ts                   # Vite 8.4 + Tailwind v4.3 + @ alias + TAURI_DEV_HOST
├── vitest.config.ts                 # Vitest 5.1 unit test runner config
├── tsconfig.json                    # TypeScript 7.0 native compiler config (no baseUrl)
├── e2e/
│   └── app.spec.ts                  # Tauri IPC-mocked E2E & axe-core WCAG AA audit tests
├── scripts/
│   └── verify-all.mjs               # OS-independent (Windows/macOS/Linux) single-command quality gate
├── src/
│   ├── main.tsx                     # Storage migration, i18n init, QueryClientProvider
│   ├── App.tsx                      # Root shell integration, screen routing, initial state fetch
│   ├── App.test.tsx                 # Initial smoke & i18n parity unit tests
│   ├── index.css                    # @import "tailwindcss"; @theme (Light/Dark), @utility .glass-panel
│   ├── bindings.ts                  # tauri-specta auto-generated file (manual edits prohibited)
│   ├── i18n/
│   │   └── index.ts                 # i18next v27 init, SeaORM/OS locale auto-detect, JA/EN/ZH fallback
│   ├── locales/
│   │   ├── ja/common.json           # Japanese translation resources
│   │   ├── en/common.json           # English translation resources
│   │   └── zh-CN/common.json        # Simplified Chinese translation resources
│   ├── components/
│   │   ├── ui/                      # shadcn/ui + glasscn base primitive expansion target
│   │   ├── glass/                   # Custom composite glass widgets directory
│   │   └── shell/
│   │       ├── AppShell.tsx         # 2-layer glass spatial Desktop/Mobile responsive shell
│   │       └── LanguageSwitcher.tsx # Real-time JA/EN/ZH language switcher UI
│   ├── hooks/
│   │   ├── usePlatform.ts           # OS, viewport width, keyboard, native glass detection hook
│   │   └── useTauriQuery.ts         # tauri-specta × TanStack Query v5 wrapper (prod log masking)
│   ├── stores/
│   │   └── uiStore.ts               # Zustand v5 global transient UI state store
│   └── screens/                     # Feature screens (must mount inside AppShell)
│       ├── HomeScreen.tsx           # Dashboard, system summary, ORM status display
│       ├── WorkspaceScreen.tsx      # Master-detail, search, create modal & drawer implementation
│       └── SettingsScreen.tsx       # Language, appearance, app setting persistence screen
└── src-tauri/
    ├── Cargo.toml                   # Tauri 2.13 / SeaORM 2.x / Pure Rust / rustls / target isolation
    ├── build.rs
    ├── tauri.conf.json              # CSP, macOSPrivateApi, bundle configuration
    ├── capabilities/
    │   ├── default.json             # Cross-platform common minimal permissions
    │   ├── desktop.json             # Desktop-only permissions (Linux/macOS/Windows)
    │   └── mobile.json              # Mobile-only permissions (Android/iOS)
    └── src/
        ├── main.rs                  # Desktop entry point (including Wayland env var init)
        ├── lib.rs                   # SeaORM init, tauri-specta Builder, events, export_bindings test
        ├── error.rs                 # Structured AppError enum (SeaORM error conversion, i18n error codes)
        ├── commands/
        │   └── mod.rs               # #[tauri::command] #[specta::specta] implementations (Channel/Asset)
        └── db/
            ├── mod.rs               # SeaORM DatabaseConnection factory (SQLite/MySQL/PostgreSQL switch)
            ├── entities/
            │   ├── mod.rs           # Entity module exports
            │   └── app_setting.rs   # SeaORM DeriveEntityModel definition
            └── migrator/
                ├── mod.rs           # MigratorTrait implementation
                └── m20261201_000001_create_app_settings.rs # Type-safe schema migration


```

### 1.3 Batch CLI Installation of Frontend Core & Latest Packages

```bash
# Batch install latest stable packages (omit plugin-sql/plugin-fs; consolidate DB/FS ops into Rust commands)
pnpm add \
  react@^19.3.1 react-dom@^19.3.1 \
  tailwindcss@^4.3.5 @tailwindcss/vite@^4.3.5 tw-animate-css \
  lucide-react@^1.88.0 clsx tailwind-merge \
  @tanstack/react-query@^5.108.5 zustand@^5.1.0 vaul@^1.1.2 \
  i18next@^27.2.11 react-i18next@^18.0.3 \
  @tauri-apps/api@^2.13.0 @tauri-apps/plugin-os@^2.3.0 \
  @tauri-apps/plugin-dialog@^2.4.0 \
  @tauri-apps/plugin-notification@^2.3.0

pnpm add -D \
  typescript@^7.0.0 vite@^8.4.0 @vitejs/plugin-react \
  @biomejs/biome vitest@^5.1.2 @testing-library/react @testing-library/jest-dom jsdom \
  @types/node @playwright/test @axe-core/playwright i18next-cli

# Install Playwright headless Chromium binary (mandatory for E2E & WCAG audits)
pnpm exec playwright install chromium


```

`index.html` (mandatory `viewport-fit=cover` for Mobile notch / Dynamic Island support):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
    />
    <title>Liquid Glass App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>


```

`tsconfig.json` (TypeScript 7.0 native `tsc` strict config — deprecated `baseUrl` removed):

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "useDefineForClassFields": true,
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src", "e2e"]
}


```

`vite.config.ts` (Vite 8.4 `server.fs.allow` compliant + `TAURI_DEV_HOST` mobile device support):

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    fs: {
      allow: [path.resolve(__dirname, "./src"), path.resolve(__dirname, "./index.html")],
    },
    watch: { ignored: ["**/src-tauri/**"] },
  },
});


```

`vitest.config.ts` (Vitest 5.1 unit test config — explicit `e2e/` directory exclusion):

```typescript
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    passWithNoTests: true,
    include: ["src/**/*.test.{ts,tsx}"],
  },
});


```

`biome.json` (Biome v2 official schema compliant — `assist` & `files.includes` spec):

```json
{
  "$schema": "https://biomejs.dev/schemas/2.0.0/schema.json",
  "assist": {
    "actions": {
      "source": {
        "organizeImports": "on"
      }
    }
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true,
      "style": { "noNonNullAssertion": "error" },
      "suspicious": { "noExplicitAny": "error" }
    }
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100
  },
  "files": {
    "includes": ["src/**", "e2e/**", "!src/bindings.ts"]
  }
}


```

### 1.4 Tailwind CSS v4.3 Fully Aligned `shadcn` v4 & Liquid Glass Registry Expansion

External registry priority and fallback rules:

* **Unified Expansion Path:** Because `components.json` sets `"ui": "@/components/ui"`, all components added from external registries (`@glasscn` / `@liquikit` / standard `@shadcn`) expand into `src/components/ui/`. Reserve `src/components/glass/` strictly for project-custom composite glass components.
* **Primary Foundation (`@glasscn`) & Automatic Fallback Glass Injection:** Attempt base component expansion from `@glasscn` first; on URL unreachable/404, immediately add equivalent base primitives via standard `npx shadcn@latest add`. Because standard `shadcn` components lack built-in glass styling, **AI must automatically append `glass-panel glass-readable-scrim` to the root container classes of fallback-expanded `src/components/ui/card.tsx`, `src/components/ui/dialog.tsx`, etc., unifying them under optical material standards.**

```bash
cat << 'EOF' > components.json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/index.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "registries": {
    "@glasscn": "https://glasscn.app/r/{name}.json",
    "@liquikit": "https://liquikit.dev/r/{name}.json"
  }
}
EOF

mkdir -p src/lib src/components/ui src/components/glass src/components/shell src/hooks src/stores src/screens src/i18n src/locales/ja src/locales/en src/locales/zh-CN scripts e2e

cat << 'EOF' > src/lib/utils.ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
EOF

# Non-interactive batch expansion of Liquid Glass core components (auto-fallback to standard shadcn primitives on failure)
GLASSCN_ONLINE=false
if curl -fsSL --max-time 5 "https://glasscn.app/r/registry.json" >/dev/null 2>&1; then
  GLASSCN_ONLINE=true
fi

for item in glass-style glass-effects aurora glass liquid-glass card button input dialog drawer tabs dock sidebar switch; do
  if [ "$GLASSCN_ONLINE" = "true" ]; then
    npx shadcn@latest add --yes "https://glasscn.app/r/${item}.json" || \
    npx shadcn@latest add --yes "${item}" || true
  else
    npx shadcn@latest add --yes "${item}" || true
  fi
done


```

### 1.5 Tauri v2.13 Backend, SeaORM v2.x Abstraction, Pure Rust Config, `tauri.conf.json` & Mobile Init

Overwrite `src-tauri/Cargo.toml` with full specification below (eliminating dynamic C links, enabling SeaORM v2.x SQLite/MySQL/PostgreSQL universal abstraction, excluding unneeded plugins):

```toml
[package]
name = "liquid-glass-app"
version = "0.1.0"
edition = "2024"

[lib]
name = "liquid_glass_app_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[features]
default = []
e2e-testing = []

[build-dependencies]
tauri-build = { version = "2.13", features = [] }

[dependencies]
tauri = { version = "2.13", features = ["macos-private-api", "protocol-asset"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
thiserror = "2"
tokio = { version = "1", features = ["full"] }
chrono = { version = "0.4", features = ["serde"] }

# Type-safe IPC (Tauri v2.13 + Specta v2 RC latest aligned set)
tauri-specta = { version = "^2.0.0-rc.29", features = ["derive", "typescript"] }
specta = { version = "^2.0.0-rc.25", features = ["derive", "serde_json", "chrono"] }
specta-typescript = "^0.0.12"

# Full ORM abstraction (SQLite / MySQL / PostgreSQL cross-compatible, zero dynamic C linking)
sea-orm = { version = "^2.0.3", default-features = false, features = [
  "runtime-tokio-rustls",
  "sqlx-sqlite",
  "sqlx-postgres",
  "sqlx-mysql",
  "macros",
  "with-chrono",
] }
sea-orm-migration = { version = "^2.0.3", default-features = false, features = [
  "runtime-tokio-rustls",
  "sqlx-sqlite",
  "sqlx-postgres",
  "sqlx-mysql",
] }
libsqlite3-sys = { version = "*", features = ["bundled"] }

# External HTTP client (consolidated in Rust commands, Pure Rust rustls enforced)
reqwest = { version = "0.12", default-features = false, features = ["rustls-tls", "json"] }

# Cross-platform shared plugins (omit unneeded plugin-fs per least-privilege principle)
tauri-plugin-os = "2.3"
tauri-plugin-dialog = "2.4"
tauri-plugin-notification = "2.3"

# macOS-only native Liquid Glass (macOS 26+ NSGlassEffectView integration)
[target.'cfg(target_os = "macos")'.dependencies]
tauri-plugin-liquid-glass = "0.1.6"

# Desktop-only plugins (completely isolated from Mobile builds)
[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]
tauri-plugin-window-state = "2.3"
tauri-plugin-single-instance = "2.3"

[dev-dependencies]
tempfile = "3"


```

`src-tauri/src/main.rs` (`[lib] name = "liquid_glass_app_lib"` alignment + Linux Wayland env var auto-injection):

```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
            // SAFETY: Set environment variable in single-threaded startup phase prior to runtime init
            unsafe {
                std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
            }
        }
    }

    liquid_glass_app_lib::run();
}


```

`src-tauri/tauri.conf.json` (cross-OS rendering stability, Windows WebView2 `[https://ipc.localhost](https://ipc.localhost)` / `tauri.localhost` CSP, macOS private API):

```json
{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "LiquidGlassApp",
  "version": "0.1.0",
  "identifier": "com.app.liquidglass",
  "build": {
    "beforeDevCommand": "pnpm dev",
    "devUrl": "http://localhost:1420",
    "beforeBuildCommand": "pnpm build",
    "frontendDist": "../dist"
  },
  "app": {
    "macOSPrivateApi": true,
    "windows": [
      {
        "label": "main",
        "title": "LiquidGlassApp",
        "width": 1280,
        "height": 840,
        "minWidth": 360,
        "minHeight": 640,
        "resizable": true,
        "fullscreen": false,
        "transparent": false
      }
    ],
    "security": {
      "csp": "default-src 'self' ipc: http://ipc.localhost https://ipc.localhost http://tauri.localhost https://tauri.localhost; img-src 'self' asset: http://asset.localhost https://asset.localhost data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost http://tauri.localhost https://tauri.localhost;",
      "assetProtocol": {
        "enable": true,
        "scope": ["$APPDATA/**", "$APPCACHE/**"]
      }
    }
  },
  "bundle": {
    "active": true,
    "targets": "all",
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  }
}


```

CLI initialization and environment health check for mobile targets:

```bash
pnpm tauri android init
# Run on macOS hosts only (specify APPLE_DEVELOPMENT_TEAM env var for device signing):
# pnpm tauri ios init
pnpm tauri info


```

### 1.6 Workspace Deployment of AI Agent Context & Skills

```bash
npx skills add full-stack-skills/tauri-skills --yes || true
npx skills add nextlevelbuilder/ui-ux-pro-max-skill --yes || true


```

---

## Chapter 2: Liquid Glass Design System & Cross-Platform Shell Implementation

### 2.1 Tailwind CSS v4.3 `@theme` (Light/Dark Dual-Mode + Full shadcn Variable Integration) & `@utility` Glass Definitions

Deploy complete code below to `src/index.css` (`@utility` allows partial overrides via Tailwind utilities while fully synchronizing semantic variables and contrast for shadcn-expanded components across both Dark and Light modes):

```css
@import "tailwindcss";
@import "tw-animate-css";

@theme {
  /* Liquid Glass Optical Material Tokens (OKLCH space - Dark baseline) */
  --color-glass-surface: oklch(1 0 0 / 0.14);
  --color-glass-surface-elevated: oklch(1 0 0 / 0.24);
  --color-glass-surface-dark: oklch(0.18 0.02 250 / 0.52);
  --color-glass-border: oklch(1 0 0 / 0.36);
  --color-glass-specular: oklch(1 0 0 / 0.68);
  --color-glass-scrim: oklch(0.12 0.02 260 / 0.42);

  /* Full shadcn/ui Semantic Variable Integration (Dark baseline) */
  --color-background: oklch(0.14 0.03 260);
  --color-foreground: oklch(0.98 0.005 260);
  --color-card: oklch(0.18 0.025 260 / 0.88);
  --color-card-foreground: oklch(0.98 0.005 260);
  --color-popover: oklch(0.16 0.03 260 / 0.94);
  --color-popover-foreground: oklch(0.98 0.005 260);
  --color-primary: oklch(0.65 0.22 255);
  --color-primary-foreground: oklch(0.99 0.002 260);
  --color-secondary: oklch(0.24 0.025 260);
  --color-secondary-foreground: oklch(0.96 0.01 260);
  --color-muted: oklch(0.22 0.02 260);
  --color-muted-foreground: oklch(0.76 0.015 260);
  --color-accent: oklch(0.72 0.18 195);
  --color-accent-foreground: oklch(0.14 0.02 260);
  --color-destructive: oklch(0.65 0.22 25);
  --color-destructive-foreground: oklch(0.99 0.002 260);
  --color-border: oklch(1 0 0 / 0.28);
  --color-input: oklch(0.22 0.025 260 / 0.92);
  --color-ring: oklch(0.65 0.22 255);

  --color-accent-primary: oklch(0.65 0.22 255);
  --color-accent-secondary: oklch(0.72 0.18 195);
  --color-status-success: oklch(0.72 0.19 150);
  --color-status-warning: oklch(0.78 0.17 80);
  --color-status-danger: oklch(0.65 0.22 25);

  --color-text-primary: oklch(0.98 0.005 260);
  --color-text-secondary: oklch(0.86 0.015 260);
  --color-text-muted: oklch(0.74 0.015 260);

  --blur-glass-sm: 12px;
  --blur-glass-md: 20px;
  --blur-glass-lg: 32px;

  --radius: 1rem;
  --radius-glass-pill: 9999px;
  --radius-glass-card: 1.5rem;
  --radius-glass-shell: 2rem;

  --shadow-glass-rim: inset 0 1px 0 0 var(--color-glass-specular), 0 8px 32px 0 oklch(0 0 0 / 0.26);

  /* JA / EN / ZH-CN CJK-Complete Typography Stack */
  --font-sans: "Inter", "SF Pro Display", "Hiragino Sans", "Noto Sans JP", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
}

/* Automatic optical & shadcn semantic token adaptation for OS Light mode */
@media (prefers-color-scheme: light) {
  :root[data-theme="system"],
  :root:not([data-theme="dark"]) {
    --color-glass-surface: oklch(1 0 0 / 0.64);
    --color-glass-surface-elevated: oklch(1 0 0 / 0.84);
    --color-glass-border: oklch(0.2 0.03 260 / 0.18);
    --color-glass-specular: oklch(1 0 0 / 0.94);
    --color-glass-scrim: oklch(0.96 0.01 260 / 0.62);

    --color-background: oklch(0.97 0.01 260);
    --color-foreground: oklch(0.16 0.02 260);
    --color-card: oklch(0.99 0.005 260 / 0.94);
    --color-card-foreground: oklch(0.16 0.02 260);
    --color-popover: oklch(0.99 0.005 260 / 0.98);
    --color-popover-foreground: oklch(0.16 0.02 260);
    --color-secondary: oklch(0.92 0.015 260);
    --color-secondary-foreground: oklch(0.2 0.02 260);
    --color-muted: oklch(0.93 0.01 260);
    --color-muted-foreground: oklch(0.42 0.02 260);
    --color-border: oklch(0.2 0.03 260 / 0.18);
    --color-input: oklch(0.98 0.005 260 / 0.96);

    --color-text-primary: oklch(0.16 0.02 260);
    --color-text-secondary: oklch(0.32 0.02 260);
    --color-text-muted: oklch(0.46 0.02 260);
  }
}

@layer base {
  html, body, #root {
    height: 100%;
    width: 100%;
    margin: 0;
    padding: 0;
    overflow: hidden;
    overscroll-behavior: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
    font-family: var(--font-sans);
    color: var(--color-text-primary);
    font-feature-settings: "cv02", "cv03", "cv04", "cv11";
  }

  input, textarea, [data-selectable="true"] {
    user-select: text;
    -webkit-user-select: text;
  }
}

/* @utility definition prevents conflicts/overrides with other utility classes */
@utility glass-panel {
  background: var(--color-glass-surface);
  backdrop-filter: blur(var(--blur-glass-md)) saturate(165%);
  -webkit-backdrop-filter: blur(var(--blur-glass-md)) saturate(165%);
  border: 1px solid var(--color-glass-border);
  box-shadow: var(--shadow-glass-rim);
  transform: translateZ(0);
  will-change: transform;
}

/* Readability-guaranteed adaptive scrim (maintains WCAG AA 4.5:1 over translucent backgrounds) */
@utility glass-readable-scrim {
  background-image: linear-gradient(
    180deg,
    oklch(0.14 0.02 260 / 0.34) 0%,
    oklch(0.12 0.02 260 / 0.56) 100%
  );
}

@media (prefers-color-scheme: light) {
  :root[data-theme="system"] .glass-readable-scrim,
  :root:not([data-theme="dark"]) .glass-readable-scrim {
    background-image: linear-gradient(
      180deg,
      oklch(0.99 0.005 260 / 0.52) 0%,
      oklch(0.96 0.01 260 / 0.76) 100%
    );
  }
}

/* Lightweight fallback for low-power/low-GPU devices & accessibility settings (Light/Dark dual-mode) */
@media (prefers-reduced-transparency: reduce) {
  .glass-panel {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: var(--color-card);
  }
}


```

### 2.2 Platform, Safe Area, Virtual Keyboard & Native Glass Detection Hook (`src/hooks/usePlatform.ts`)

```typescript
import { useEffect, useState } from "react";
import { platform } from "@tauri-apps/plugin-os";

export interface PlatformState {
  os: string;
  isMobile: boolean;
  isViewportCompact: boolean;
  isKeyboardOpen: boolean;
  supportsNativeGlass: boolean;
}

export function usePlatform(): PlatformState {
  const [os, setOs] = useState<string>("unknown");
  const [isViewportCompact, setIsViewportCompact] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );
  const [isKeyboardOpen, setIsKeyboardOpen] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    try {
      const currentOs = platform();
      if (mounted) setOs(currentOs);
    } catch {
      if (mounted) setOs("web");
    }

    const handleResize = () => {
      setIsViewportCompact(window.innerWidth < 768);
    };

    const handleVisualViewport = () => {
      if (!window.visualViewport) return;
      const heightDiff = window.innerHeight - window.visualViewport.height;
      setIsKeyboardOpen(heightDiff > 150);
    };

    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleVisualViewport);

    return () => {
      mounted = false;
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleVisualViewport);
    };
  }, []);

  const isMobile = os === "android" || os === "ios" || isViewportCompact;
  const supportsNativeGlass = os === "macos" || os === "ios";
  return { os, isMobile, isViewportCompact, isKeyboardOpen, supportsNativeGlass };
}


```

### 2.3 Zustand Global UI Store (`src/stores/uiStore.ts`) & OS-Independent Floating Glass Shell (`src/components/shell/AppShell.tsx`)

```typescript
import { create } from "zustand";

export type ScreenId = "home" | "workspace" | "settings";

export interface ToastBanner {
  id: string;
  tone: "info" | "success" | "error";
  message: string;
}

interface UiState {
  activeScreen: ScreenId;
  searchQuery: string;
  selectedItemId: string | null;
  isCreateModalOpen: boolean;
  toast: ToastBanner | null;
  setActiveScreen: (screen: ScreenId) => void;
  setSearchQuery: (query: string) => void;
  setSelectedItemId: (id: string | null) => void;
  setCreateModalOpen: (open: boolean) => void;
  showToast: (tone: ToastBanner["tone"], message: string) => void;
  clearToast: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeScreen: "home",
  searchQuery: "",
  selectedItemId: null,
  isCreateModalOpen: false,
  toast: null,
  setActiveScreen: (activeScreen) => set({ activeScreen }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSelectedItemId: (selectedItemId) => set({ selectedItemId }),
  setCreateModalOpen: (isCreateModalOpen) => set({ isCreateModalOpen }),
  showToast: (tone, message) =>
    set({ toast: { id: crypto.randomUUID(), tone, message } }),
  clearToast: () => set({ toast: null }),
}));


```

`src/components/shell/AppShell.tsx` (React Portal toast isolation, ARIA attributes, Keyboard `Escape` handling, macOS native transparency linkage):

```tsx
import { type ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { usePlatform } from "@/hooks/usePlatform";
import { type ScreenId, useUiStore } from "@/stores/uiStore";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { cn } from "@/lib/utils";

export interface NavItem {
  id: ScreenId;
  labelKey: string;
  icon: ReactNode;
}

interface AppShellProps {
  navItems: NavItem[];
  activeNavId: ScreenId;
  onSelectNav: (id: ScreenId) => void;
  children: ReactNode;
}

export function AppShell({ navItems, activeNavId, onSelectNav, children }: AppShellProps) {
  const { t } = useTranslation();
  const { isMobile, isKeyboardOpen, supportsNativeGlass } = usePlatform();
  const toast = useUiStore((s) => s.toast);
  const clearToast = useUiStore((s) => s.clearToast);
  const setCreateModalOpen = useUiStore((s) => s.setCreateModalOpen);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(), 4000);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  // Global Escape key dismissal for modals and toasts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCreateModalOpen(false);
        clearToast();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setCreateModalOpen, clearToast]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-allow-context-menu]")) {
        e.preventDefault();
      }
    };
    window.addEventListener("contextmenu", handleContextMenu);
    return () => window.removeEventListener("contextmenu", handleContextMenu);
  }, []);

  return (
    <div
      className={cn(
        "relative flex h-full w-full overflow-hidden",
        supportsNativeGlass
          ? "bg-transparent"
          : "bg-[radial-gradient(ellipse_at_top_left,oklch(0.32_0.14_265),oklch(0.16_0.06_250)_50%,oklch(0.12_0.04_285))]",
      )}
    >
      {/* Layer 0: Ambient light orbs for optical refraction */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[var(--color-accent-primary)] opacity-25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-[var(--color-accent-secondary)] opacity-20 blur-3xl"
      />

      {/* Global floating toast notification (rendered under root via Portal to prevent glass nesting) */}
      {toast &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="glass-panel glass-readable-scrim fixed top-[calc(1rem+env(safe-area-inset-top))] right-4 z-50 flex items-center gap-3 rounded-[var(--radius-glass-pill)] px-4 py-2 text-xs font-medium shadow-lg"
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                toast.tone === "error"
                  ? "bg-[var(--color-status-danger)]"
                  : toast.tone === "success"
                    ? "bg-[var(--color-status-success)]"
                    : "bg-[var(--color-accent-secondary)]",
              )}
            />
            <span>{toast.message}</span>
          </div>,
          document.body,
        )}

      {/* Layer 1: Desktop floating glass sidebar */}
      {!isMobile && (
        <aside className="glass-panel glass-readable-scrim z-20 m-4 flex w-64 shrink-0 flex-col justify-between rounded-[var(--radius-glass-shell)] p-4">
          <div className="min-w-0 space-y-4">
            <div
              data-tauri-drag-region
              className="flex items-center justify-between truncate px-2 py-1.5 font-semibold tracking-tight"
            >
              <span className="truncate">{t("app.title")}</span>
            </div>
            <nav aria-label={t("app.title")} className="space-y-1.5">
              {navItems.map((item) => {
                const active = item.id === activeNavId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => onSelectNav(item.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]",
                      active
                        ? "bg-[var(--color-glass-surface-elevated)] text-[var(--color-text-primary)] shadow-sm"
                        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-glass-surface)]",
                    )}
                  >
                    {item.icon}
                    <span className="truncate">{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <LanguageSwitcher />
        </aside>
      )}

      {/* Main content area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Mobile top glass header (Safe Area Top guaranteed) */}
        {isMobile && (
          <header className="glass-panel glass-readable-scrim flex items-center justify-between gap-2 px-4 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5">
            <span className="min-w-0 truncate text-base font-semibold tracking-tight">
              {t("app.title")}
            </span>
            <LanguageSwitcher compact />
          </header>
        )}

        <main
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-y-auto p-4",
            isMobile ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))]" : "p-6",
          )}
        >
          {children}
        </main>

        {/* Mobile floating glass bottom pill (Safe Area Bottom guaranteed, auto-hides on keyboard open) */}
        {isMobile && !isKeyboardOpen && (
          <nav
            aria-label={t("app.title")}
            className="fixed inset-x-4 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex justify-center"
          >
            <div className="glass-panel glass-readable-scrim flex items-center gap-1 rounded-[var(--radius-glass-pill)] p-1.5">
              {navItems.map((item) => {
                const active = item.id === activeNavId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => onSelectNav(item.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-[var(--radius-glass-pill)] px-4 py-2 text-xs font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]",
                      active
                        ? "bg-[var(--color-glass-surface-elevated)] text-[var(--color-text-primary)] shadow-sm"
                        : "text-[var(--color-text-secondary)]",
                    )}
                  >
                    {item.icon}
                    <span>{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}


```

### 2.4 WebKitGTK (Ubuntu Desktop) Rendering Performance Optimization Rules

1. **Blur Parent Container Aggregation Rule:** Applying `.glass-panel` (`backdrop-filter`) to individual items (`<li>`) in lists/grids with >= 20 items prohibited. Apply `.glass-panel` solely to the single parent scroll container, styling child items with non-blurred translucent classes (`bg-[var(--color-glass-surface)] hover:bg-[var(--color-glass-surface-elevated)] border border-[var(--color-glass-border)]`).
2. **GPU Layer Promotion:** Always preserve `transform: translateZ(0)` (built into `.glass-panel`) on animated or scrollable glass panels.

### 2.5 GUI Screen Design Standards & UI Component Patterns (Desktop / Mobile Unified Baseline)

AI must strictly enforce the following 5 standard UI patterns when designing and implementing feature screens (`src/screens/*.tsx`):

1. **Master-Detail & Responsive Adaptation Rules:**

* **Desktop (`!isMobile`):** Use `grid-cols-12`, placing the list container (`.glass-panel`) in the left 4–5 columns and the detail/edit pane (`.glass-panel`) in the right 7–8 columns.
* **Mobile (`isMobile`):** Use a 1-column stack; open item details or creation forms on item tap via a `vaul` drawer (bottom-swipe dismissible with Safe Area Bottom padding) instead of full-page navigation.

2. **Navigation Item Cap & Mobile Data Table Conversion Rules:**

* **Mobile Bottom Pill Cap:** To prevent text overflow/wrapping on `360px–393px` viewports, cap navigation items in the Mobile bottom pill to **max 4 items**. When adding >= 5 screens in Chapter 7, place the first 3 items in the bottom pill and assign the 4th item as "More" (`vaul` drawer menu) to navigate to remaining screens.
* **Mobile Data Table Conversion:** Even when Desktop displays `<table>` or multi-column grids, prohibit horizontal scrolling (`overflow-x-auto`) on Mobile (`isMobile`), automatically converting each row into a 1-column card list (vertically stacked primary title, status badge, and secondary metadata).

3. **List & Search Header Pattern:**

* Place title, item count badge, and primary action button (`rounded-[var(--radius-glass-pill)]`) horizontally at the top of the screen, with a search field immediately below.
* To prevent button wrapping across multilingual text lengths (JA/EN/ZH), apply `whitespace-nowrap` to all buttons/tabs and pair with `min-w-0 truncate` on text elements.

4. **Unified Async 3-State Representation (Loading / Empty / Error):**

* **Loading:** Raw `"Loading..."` text prohibited. Render 3–5 skeleton cards using `animate-pulse` and `bg-[var(--color-glass-surface)]`.
* **Empty State:** When list count is 0, display a single centered `.glass-panel` card containing an icon, description, and primary create CTA button.
* **Error State:** On `useTauriQuery` `isError`, display an error banner with `t(\`errors.${error.code}`)` and a retry button (`onClick={() => refetch()}`).

5. **Form Input, IME Guard & Save Feedback:**

* Add `data-selectable="true"` and a clear focus ring (`focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]`) to all input elements (`<input>`, `<textarea>`, `<select>`). Use `bg-[var(--color-input)]` for inputs inside modals/drawers (`.glass-panel`) to prevent glass nesting.
* Always place `if (e.nativeEvent.isComposing) return;` at the top of keyboard submit handlers, and set `disabled={isPending}` on submit buttons during mutations to prevent duplicate submissions.

---

## Chapter 3: Complete Internationalization (i18n) Implementation Standard (Japanese, English, Simplified Chinese)

### 3.1 Supported Language Codes & `i18next` v27 / `react-i18next` v18 Initialization Spec (DB Persistent Sync)

Complete `src/i18n/index.ts` implementation (versioned storage cache + SeaORM DB setting restoration + OS locale fallback):

```typescript
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { locale } from "@tauri-apps/plugin-os";
import { commands } from "@/bindings";
import jaCommon from "@/locales/ja/common.json";
import enCommon from "@/locales/en/common.json";
import zhCNCommon from "@/locales/zh-CN/common.json";

export const SUPPORTED_LANGUAGES = ["ja", "en", "zh-CN"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  ja: "日本語",
  en: "English",
  "zh-CN": "简体中文",
};

const STORAGE_KEY = "app.language.v1";

export function normalizeLocale(raw?: string | null): SupportedLanguage {
  if (!raw) return "en";
  const lower = raw.toLowerCase();
  if (lower.startsWith("ja")) return "ja";
  if (lower.startsWith("zh")) return "zh-CN";
  return "en";
}

export function migrateLocalStorage(): void {
  // Safely clean up legacy invalid cache key
  localStorage.removeItem("app.language");
  const cached = localStorage.getItem(STORAGE_KEY);
  if (cached && !SUPPORTED_LANGUAGES.includes(cached as SupportedLanguage)) {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export async function initI18n(): Promise<void> {
  migrateLocalStorage();
  let initialLang: SupportedLanguage | null = null;

  // 1. Prioritize language setting persisted in Rust SeaORM DB
  try {
    const dbRes = await commands.getAppSetting("language");
    if (
      dbRes.status === "ok" &&
      dbRes.data &&
      SUPPORTED_LANGUAGES.includes(dbRes.data as SupportedLanguage)
    ) {
      initialLang = dbRes.data as SupportedLanguage;
      localStorage.setItem(STORAGE_KEY, initialLang);
    }
  } catch {
    // Proceed to fallback in test environments or initial startup
  }

  // 2. Check localStorage cache
  if (!initialLang) {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.includes(saved as SupportedLanguage)) {
      initialLang = saved as SupportedLanguage;
    }
  }

  // 3. Auto-detect OS locale
  if (!initialLang) {
    try {
      const osLocale = await locale();
      initialLang = normalizeLocale(osLocale);
    } catch {
      initialLang = normalizeLocale(navigator.language);
    }
  }

  await i18n.use(initReactI18next).init({
    resources: {
      ja: { common: jaCommon },
      en: { common: enCommon },
      "zh-CN": { common: zhCNCommon },
    },
    lng: initialLang,
    fallbackLng: "en",
    returnEmptyString: false,
    defaultNS: "common",
    interpolation: { escapeValue: false },
  });

  document.documentElement.lang = initialLang;
}

export async function changeAppLanguage(lang: SupportedLanguage): Promise<void> {
  localStorage.setItem(STORAGE_KEY, lang);
  await i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
}

export default i18n;


```

### 3.2 Initial Translation JSON Resources (3-Language Fully Synchronized Baseline)

Generate the following 3 files during workspace initialization:

* `src/locales/ja/common.json`:

```json
{
  "app": {
    "title": "Liquid Glass ワークスペース"
  },
  "nav": {
    "home": "ホーム",
    "workspace": "ワークスペース",
    "settings": "設定"
  },
  "actions": {
    "save": "保存",
    "saved": "設定を保存しました",
    "cancel": "キャンセル",
    "confirm": "確定",
    "retry": "再試行",
    "create": "新規作成"
  },
  "home": {
    "subtitle": "システム状態とクロスプラットフォーム稼働サマリー",
    "osLabel": "実行プラットフォーム",
    "dbStatusLabel": "データベースエンジン (SeaORM)",
    "dbReady": "接続済み ({{backend}})"
  },
  "workspace": {
    "searchPlaceholder": "項目を検索...",
    "emptyTitle": "項目がまだありません",
    "emptyDescription": "新しい項目を作成してワークスペースを開始してください。",
    "createTitle": "新規項目の作成",
    "itemTitlePlaceholder": "タイトルを入力..."
  },
  "settings": {
    "language": "表示言語",
    "persistenceHint": "設定値は SeaORM 抽象化レイヤー経由でデータベースへ安全に永続化されます。"
  },
  "errors": {
    "UNKNOWN": "予期しないエラーが発生しました",
    "DB_ERROR": "データベース操作に失敗しました",
    "IO_ERROR": "ファイルの読み書きに失敗しました",
    "NETWORK_ERROR": "ネットワーク通信に失敗しました"
  }
}


```

* `src/locales/en/common.json`:

```json
{
  "app": {
    "title": "Liquid Glass Workspace"
  },
  "nav": {
    "home": "Home",
    "workspace": "Workspace",
    "settings": "Settings"
  },
  "actions": {
    "save": "Save",
    "saved": "Settings saved",
    "cancel": "Cancel",
    "confirm": "Confirm",
    "retry": "Retry",
    "create": "Create New"
  },
  "home": {
    "subtitle": "System status and cross-platform runtime summary",
    "osLabel": "Active Platform",
    "dbStatusLabel": "Database Engine (SeaORM)",
    "dbReady": "Connected ({{backend}})"
  },
  "workspace": {
    "searchPlaceholder": "Search items...",
    "emptyTitle": "No items yet",
    "emptyDescription": "Create a new item to get started in your workspace.",
    "createTitle": "Create New Item",
    "itemTitlePlaceholder": "Enter title..."
  },
  "settings": {
    "language": "Display Language",
    "persistenceHint": "Preferences are securely persisted via the SeaORM abstraction layer."
  },
  "errors": {
    "UNKNOWN": "An unexpected error occurred",
    "DB_ERROR": "Database operation failed",
    "IO_ERROR": "File read/write operation failed",
    "NETWORK_ERROR": "Network communication failed"
  }
}


```

* `src/locales/zh-CN/common.json`:

```json
{
  "app": {
    "title": "Liquid Glass 工作区"
  },
  "nav": {
    "home": "首页",
    "workspace": "工作区",
    "settings": "设置"
  },
  "actions": {
    "save": "保存",
    "saved": "设置已保存",
    "cancel": "取消",
    "confirm": "确认",
    "retry": "重试",
    "create": "新建"
  },
  "home": {
    "subtitle": "系统状态与跨平台运行摘要",
    "osLabel": "运行平台",
    "dbStatusLabel": "数据库引擎 (SeaORM)",
    "dbReady": "已连接 ({{backend}})"
  },
  "workspace": {
    "searchPlaceholder": "搜索项目...",
    "emptyTitle": "暂无项目",
    "emptyDescription": "创建一个新项目以开始使用工作区。",
    "createTitle": "新建项目",
    "itemTitlePlaceholder": "输入标题..."
  },
  "settings": {
    "language": "显示语言",
    "persistenceHint": "设置项将通过 SeaORM 抽象层安全持久化至数据库。"
  },
  "errors": {
    "UNKNOWN": "发生意外错误",
    "DB_ERROR": "数据库操作失败",
    "IO_ERROR": "文件读写失败",
    "NETWORK_ERROR": "网络通信失败"
  }
}


```

### 3.3 Language Switcher Component, `src/App.tsx`, Screens & `src/main.tsx`

* `src/components/shell/LanguageSwitcher.tsx`:

```tsx
import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  changeAppLanguage,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/i18n";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const current = (i18n.language as SupportedLanguage) || "en";

  return (
    <div className={cn("flex items-center gap-1.5", compact ? "" : "justify-between px-2 py-1")}>
      {!compact && (
        <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
          <Globe className="h-3.5 w-3.5" />
          <span>{t("settings.language")}</span>
        </span>
      )}
      <div
        role="group"
        aria-label={t("settings.language")}
        className="flex items-center gap-1 rounded-full bg-[var(--color-glass-surface)] p-0.5"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            aria-pressed={current === lang}
            onClick={() => void changeAppLanguage(lang)}
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]",
              current === lang
                ? "bg-[var(--color-glass-surface-elevated)] text-[var(--color-text-primary)]"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]",
            )}
          >
            {compact ? lang.split("-")[0]?.toUpperCase() : LANGUAGE_LABELS[lang]}
          </button>
        ))}
      </div>
    </div>
  );
}


```

* `src/App.tsx`:

```tsx
import { FolderKanban, Home, Settings } from "lucide-react";
import { AppShell, type NavItem } from "@/components/shell/AppShell";
import { HomeScreen } from "@/screens/HomeScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { WorkspaceScreen } from "@/screens/WorkspaceScreen";
import { useUiStore } from "@/stores/uiStore";

const NAV_ITEMS: NavItem[] = [
  { id: "home", labelKey: "nav.home", icon: <Home className="h-4 w-4" /> },
  { id: "workspace", labelKey: "nav.workspace", icon: <FolderKanban className="h-4 w-4" /> },
  { id: "settings", labelKey: "nav.settings", icon: <Settings className="h-4 w-4" /> },
];

export default function App() {
  const activeScreen = useUiStore((s) => s.activeScreen);
  const setActiveScreen = useUiStore((s) => s.setActiveScreen);

  return (
    <AppShell navItems={NAV_ITEMS} activeNavId={activeScreen} onSelectNav={setActiveScreen}>
      {activeScreen === "home" && <HomeScreen />}
      {activeScreen === "workspace" && <WorkspaceScreen />}
      {activeScreen === "settings" && <SettingsScreen />}
    </AppShell>
  );
}


```

* `src/screens/HomeScreen.tsx` / `WorkspaceScreen.tsx` (creation modal & Mobile `vaul` drawer + zero glass nesting + IME guard) / `SettingsScreen.tsx`:

```tsx
// src/screens/HomeScreen.tsx
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { useTauriQuery } from "@/hooks/useTauriQuery";

export function HomeScreen() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useTauriQuery(
    ["system-summary"],
    () => commands.getSystemSummary(),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("nav.home")}</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{t("home.subtitle")}</p>
      </div>

      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-28 animate-pulse rounded-[var(--radius-glass-card)] bg-[var(--color-glass-surface)]" />
          <div className="h-28 animate-pulse rounded-[var(--radius-glass-card)] bg-[var(--color-glass-surface)]" />
        </div>
      )}

      {isError && (
        <div className="glass-panel glass-readable-scrim flex items-center justify-between gap-4 rounded-[var(--radius-glass-card)] p-4">
          <span className="min-w-0 truncate text-sm">
            {t(`errors.${error.code}`, { defaultValue: t("errors.UNKNOWN") })}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-[var(--radius-glass-pill)] bg-[var(--color-glass-surface-elevated)] px-4 py-1.5 text-xs font-medium whitespace-nowrap"
          >
            {t("actions.retry")}
          </button>
        </div>
      )}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="glass-panel glass-readable-scrim space-y-1 rounded-[var(--radius-glass-card)] p-5">
            <span className="text-xs text-[var(--color-text-secondary)]">{t("home.osLabel")}</span>
            <p className="text-lg font-semibold">
              {data.os} ({data.arch})
            </p>
          </div>
          <div className="glass-panel glass-readable-scrim space-y-1 rounded-[var(--radius-glass-card)] p-5">
            <span className="text-xs text-[var(--color-text-secondary)]">
              {t("home.dbStatusLabel")}
            </span>
            <p className="text-lg font-semibold">
              {t("home.dbReady", { backend: data.db_backend })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}


```

```tsx
// src/screens/WorkspaceScreen.tsx
import { useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Drawer } from "vaul";
import { usePlatform } from "@/hooks/usePlatform";
import { useUiStore } from "@/stores/uiStore";

export function WorkspaceScreen() {
  const { t } = useTranslation();
  const { isMobile } = usePlatform();
  const searchQuery = useUiStore((s) => s.searchQuery);
  const setSearchQuery = useUiStore((s) => s.setSearchQuery);
  const isCreateModalOpen = useUiStore((s) => s.isCreateModalOpen);
  const setCreateModalOpen = useUiStore((s) => s.setCreateModalOpen);
  const showToast = useUiStore((s) => s.showToast);
  const [draftTitle, setDraftTitle] = useState("");

  const handleConfirmCreate = () => {
    if (!draftTitle.trim()) return;
    setDraftTitle("");
    setCreateModalOpen(false);
    showToast("success", t("actions.saved"));
  };

  const formContent = (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{t("workspace.createTitle")}</h2>
      <input
        type="text"
        data-selectable="true"
        value={draftTitle}
        onChange={(e) => setDraftTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") handleConfirmCreate();
        }}
        placeholder={t("workspace.itemTitlePlaceholder")}
        className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-input)] px-3.5 py-2.5 text-sm outline-none focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setCreateModalOpen(false)}
          className="rounded-[var(--radius-glass-pill)] bg-[var(--color-secondary)] px-4 py-2 text-xs font-medium whitespace-nowrap text-[var(--color-secondary-foreground)]"
        >
          {t("actions.cancel")}
        </button>
        <button
          type="button"
          disabled={!draftTitle.trim()}
          onClick={handleConfirmCreate}
          className="rounded-[var(--radius-glass-pill)] bg-[var(--color-accent-primary)] px-4 py-2 text-xs font-semibold whitespace-nowrap text-[var(--color-primary-foreground)] disabled:opacity-50"
        >
          {t("actions.confirm")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("nav.workspace")}</h1>
        <button
          type="button"
          onClick={() => setCreateModalOpen(true)}
          className="flex items-center gap-2 rounded-[var(--radius-glass-pill)] bg-[var(--color-accent-primary)] px-4 py-2 text-xs font-semibold whitespace-nowrap text-[var(--color-primary-foreground)] shadow-md"
        >
          <Plus className="h-4 w-4" />
          <span>{t("actions.create")}</span>
        </button>
      </div>

      <div className="glass-panel glass-readable-scrim flex items-center gap-2.5 rounded-[var(--radius-glass-pill)] px-4 py-2.5">
        <Search className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]" />
        <input
          type="text"
          data-selectable="true"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
          }}
          placeholder={t("workspace.searchPlaceholder")}
          className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-[var(--color-text-muted)]"
        />
      </div>

      <div className="glass-panel glass-readable-scrim flex flex-col items-center justify-center space-y-3 rounded-[var(--radius-glass-card)] p-10 text-center">
        <p className="text-base font-semibold">{t("workspace.emptyTitle")}</p>
        <p className="max-w-md text-xs text-[var(--color-text-secondary)]">
          {t("workspace.emptyDescription")}
        </p>
      </div>

      {/* Desktop: Portal modal / Mobile: vaul swipe drawer */}
      {isMobile ? (
        <Drawer.Root open={isCreateModalOpen} onOpenChange={setCreateModalOpen}>
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
            <Drawer.Content className="glass-panel glass-readable-scrim fixed inset-x-0 bottom-0 z-50 rounded-t-[var(--radius-glass-shell)] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[var(--color-glass-border)]" />
              {formContent}
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      ) : (
        isCreateModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="glass-panel glass-readable-scrim w-full max-w-md rounded-[var(--radius-glass-card)] p-6">
              {formContent}
            </div>
          </div>,
          document.body,
        )
      )}
    </div>
  );
}


```

```tsx
// src/screens/SettingsScreen.tsx
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { useTauriMutation } from "@/hooks/useTauriQuery";
import { useUiStore } from "@/stores/uiStore";

export function SettingsScreen() {
  const { i18n, t } = useTranslation();
  const showToast = useUiStore((s) => s.showToast);

  const saveMutation = useTauriMutation(
    (lang: string) => commands.saveAppSetting("language", lang),
    () => showToast("success", t("actions.saved")),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("nav.settings")}</h1>
      <div className="glass-panel glass-readable-scrim space-y-4 rounded-[var(--radius-glass-card)] p-6">
        <LanguageSwitcher />
        <p className="text-xs text-[var(--color-text-secondary)]">{t("settings.persistenceHint")}</p>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(i18n.language)}
            className="rounded-[var(--radius-glass-pill)] bg-[var(--color-accent-primary)] px-5 py-2 text-xs font-semibold whitespace-nowrap text-[var(--color-primary-foreground)] disabled:opacity-50"
          >
            {t("actions.save")}
          </button>
        </div>
      </div>
    </div>
  );
}


```

* `src/main.tsx` (mount React after i18n init completes to prevent untranslated key flicker):

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initI18n } from "@/i18n";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

async function bootstrap() {
  await initI18n();
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

void bootstrap();


```

---

## Chapter 4: Rust ⇄ TypeScript Type-Safe IPC, SeaORM v2.x Persistence & Platform Branching Standard

### 4.1 Structured Errors (`src-tauri/src/error.rs`), SeaORM v2.x Abstraction Layer & Migrations

Rust returns structured error types mapped directly to frontend `errors.<CODE>` rather than human-readable prose (`src-tauri/src/error.rs`):

```rust
use serde::Serialize;
use specta::Type;
use thiserror::Error;

#[derive(Debug, Error, Serialize, Type)]
#[serde(tag = "code", content = "detail")]
pub enum AppError {
    #[error("Database error: {0}")]
    DbError(String),
    #[error("IO error: {0}")]
    IoError(String),
    #[error("Network error: {0}")]
    NetworkError(String),
    #[error("Unknown error: {0}")]
    Unknown(String),
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        Self::IoError(err.to_string())
    }
}

impl From<sea_orm::DbErr> for AppError {
    fn from(err: sea_orm::DbErr) -> Self {
        Self::DbError(err.to_string())
    }
}

impl From<reqwest::Error> for AppError {
    fn from(err: reqwest::Error) -> Self {
        Self::NetworkError(err.to_string())
    }
}


```

SeaORM entity definitions (`src-tauri/src/db/entities/mod.rs` and `src-tauri/src/db/entities/app_setting.rs`):

```rust
// src-tauri/src/db/entities/mod.rs
pub mod app_setting;


```

```rust
// src-tauri/src/db/entities/app_setting.rs
use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "app_settings")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false, column_type = "String(StringLen::N(255))")]
    pub key: String,
    #[sea_orm(column_type = "Text")]
    pub value: String,
    pub updated_at: DateTimeUtc,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}


```

SeaORM type-safe migrations (`src-tauri/src/db/migrator/mod.rs` & `m20261201_000001_create_app_settings.rs` — zero raw SQL, full MySQL/PostgreSQL/SQLite compatibility):

```rust
// src-tauri/src/db/migrator/mod.rs
use sea_orm_migration::prelude::*;

mod m20261201_000001_create_app_settings;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![Box::new(
            m20261201_000001_create_app_settings::Migration,
        )]
    }
}


```

```rust
// src-tauri/src/db/migrator/m20261201_000001_create_app_settings.rs
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(AppSettings::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(AppSettings::Key)
                            .string_len(255)
                            .not_null()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(AppSettings::Value).text().not_null())
                    .col(
                        ColumnDef::new(AppSettings::UpdatedAt)
                            .timestamp_with_time_zone()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(AppSettings::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum AppSettings {
    Table,
    Key,
    Value,
    UpdatedAt,
}


```

SeaORM database connection factory (`src-tauri/src/db/mod.rs` — PostgreSQL/MySQL switching via `DATABASE_URL` env var + default SQLite auto-migration + Windows path normalization):

```rust
pub mod entities;
pub mod migrator;

use std::path::Path;
use std::time::Duration;
use sea_orm::{ConnectOptions, Database, DatabaseBackend, DatabaseConnection};
use sea_orm_migration::MigratorTrait;
use tauri::{AppHandle, Manager};
use crate::error::AppError;

pub const DB_FILE_NAME: &str = "app_data.db";

pub struct AppState {
    pub db: DatabaseConnection,
    pub db_backend_name: String,
}

pub fn build_sqlite_url(db_path: &Path) -> String {
    let normalized = db_path.to_string_lossy().replace('\\', "/");
    format!("sqlite://{normalized}?mode=rwc")
}

pub async fn init_database(app: &AppHandle) -> Result<AppState, AppError> {
    let database_url = match std::env::var("DATABASE_URL") {
        Ok(url) if !url.trim().is_empty() => url,
        _ => {
            let dir = app
                .path()
                .app_data_dir()
                .map_err(|e| AppError::IoError(e.to_string()))?;
            std::fs::create_dir_all(&dir)?;
            build_sqlite_url(&dir.join(DB_FILE_NAME))
        }
    };

    connect_and_migrate(&database_url).await
}

pub async fn connect_and_migrate(database_url: &str) -> Result<AppState, AppError> {
    let mut opt = ConnectOptions::new(database_url);
    opt.max_connections(5)
        .min_connections(1)
        .connect_timeout(Duration::from_secs(8))
        .acquire_timeout(Duration::from_secs(8))
        .sqlx_logging(cfg!(debug_assertions));

    let db = Database::connect(opt).await?;
    migrator::Migrator::up(&db, None).await?;

    let db_backend_name = match db.get_database_backend() {
        DatabaseBackend::Sqlite => "SQLite (SeaORM)",
        DatabaseBackend::Postgres => "PostgreSQL (SeaORM)",
        DatabaseBackend::MySql => "MySQL (SeaORM)",
    }
    .to_string();

    Ok(AppState {
        db,
        db_backend_name,
    })
}


```

### 4.2 Commands, Events, Streaming & Binary Transfer Implementation (`src-tauri/src/commands/mod.rs` & `lib.rs`)

`src-tauri/src/commands/mod.rs` (canonical SeaORM type-safe queries & UPSERT, `Event` push, `Channel` streaming, and `asset://` path resolution. Because `tauri::ipc::Response` does not implement `specta::Type`, handle large binaries via `#[specta::specta]` by passing the file path resolved by `resolve_binary_asset_path` to frontend `convertFileSrc()` for `asset://` streaming reads):

```rust
use chrono::Utc;
use sea_orm::{sea_query::OnConflict, EntityTrait, Set};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{ipc::Channel, AppHandle, State};
use tauri_specta::Event;
use crate::db::{
    entities::app_setting::{self, Entity as AppSettingEntity},
    AppState,
};
use crate::error::AppError;

#[derive(Debug, Clone, Serialize, Type)]
pub struct SystemSummary {
    pub os: String,
    pub arch: String,
    pub db_backend: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, Event)]
pub struct SettingChangedEvent {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct SyncProgressPayload {
    pub percent: u8,
    pub completed: bool,
}

#[tauri::command]
#[specta::specta]
pub async fn get_system_summary(state: State<'_, AppState>) -> Result<SystemSummary, AppError> {
    Ok(SystemSummary {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        db_backend: state.db_backend_name.clone(),
    })
}

#[tauri::command]
#[specta::specta]
pub async fn get_app_setting(
    state: State<'_, AppState>,
    key: String,
) -> Result<Option<String>, AppError> {
    let found = AppSettingEntity::find_by_id(key).one(&state.db).await?;
    Ok(found.map(|m| m.value))
}

#[tauri::command]
#[specta::specta]
pub async fn save_app_setting(
    app: AppHandle,
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), AppError> {
    let model = app_setting::ActiveModel {
        key: Set(key.clone()),
        value: Set(value.clone()),
        updated_at: Set(Utc::now()),
    };

    // UPSERT via SQLite / MySQL / PostgreSQL cross-compatible OnConflict builder without raw SQL
    AppSettingEntity::insert(model)
        .on_conflict(
            OnConflict::column(app_setting::Column::Key)
                .update_columns([app_setting::Column::Value, app_setting::Column::UpdatedAt])
                .to_owned(),
        )
        .exec(&state.db)
        .await?;

    // Type-safe event push to frontend
    let _ = SettingChangedEvent { key, value }.emit(&app);
    Ok(())
}

/// Standard template for high-frequency progress streaming (Tauri v2 Channel)
#[tauri::command]
#[specta::specta]
pub async fn stream_background_sync(on_progress: Channel<SyncProgressPayload>) -> Result<(), AppError> {
    for step in [25_u8, 50, 75, 100] {
        on_progress
            .send(SyncProgressPayload {
                percent: step,
                completed: step == 100,
            })
            .map_err(|e| AppError::Unknown(e.to_string()))?;
    }
    Ok(())
}

/// Large binary transfer (avoids JSON byte-array serialization; bridges to frontend convertFileSrc() -> asset:// reads)
#[tauri::command]
#[specta::specta]
pub async fn resolve_binary_asset_path(
    app: AppHandle,
    relative_name: String,
) -> Result<String, AppError> {
    use tauri::Manager;
    let safe_name = std::path::Path::new(&relative_name)
        .file_name()
        .ok_or_else(|| AppError::IoError("Invalid file name".into()))?;
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::IoError(e.to_string()))?
        .join(safe_name);
    Ok(path.to_string_lossy().to_string())
}


```

`src-tauri/src/lib.rs` (CLI headless typegen via `export_bindings` unit test + synchronous SeaORM init + macOS transparency + single-instance focus restore):

```rust
pub mod commands;
pub mod db;
pub mod error;

use specta_typescript::{BigIntExportBehavior, Typescript};
use tauri::Manager;
use tauri_specta::{collect_commands, collect_events, Builder};

pub fn create_specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            commands::get_system_summary,
            commands::get_app_setting,
            commands::save_app_setting,
            commands::stream_background_sync,
            commands::resolve_binary_asset_path,
        ])
        .events(collect_events![commands::SettingChangedEvent])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = create_specta_builder();

    let mut tauri_builder = tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);

            // Ensure SeaORM connection & migrations complete before UI renders
            let state = tauri::async_runtime::block_on(db::init_database(app.handle()))
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            app.manage(state);

            // Enable native glass on macOS 26+ only (isolates Linux Wayland transparency issues)
            #[cfg(target_os = "macos")]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_transparent(true);
            }

            Ok(())
        });

    #[cfg(target_os = "macos")]
    {
        tauri_builder = tauri_builder.plugin(tauri_plugin_liquid_glass::init());
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        tauri_builder = tauri_builder
            .plugin(tauri_plugin_window_state::Builder::default().build())
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }));
    }

    tauri_builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::EntityTrait;

    #[test]
    fn export_bindings() {
        let ts = Typescript::default().bigint(BigIntExportBehavior::Number);
        create_specta_builder()
            .export(ts, "../src/bindings.ts")
            .expect("Failed to export TypeScript bindings");
    }

    #[tokio::test]
    async fn test_seaorm_memory_migration_and_crud() {
        let state = db::connect_and_migrate("sqlite::memory:")
            .await
            .expect("In-memory SQLite migration failed");
        let rows = db::entities::app_setting::Entity::find()
            .all(&state.db)
            .await
            .expect("Query failed");
        assert!(rows.is_empty());
    }
}


```

### 4.3 `tauri-specta` × TanStack Query v5 Unified Wrapper (`src/hooks/useTauriQuery.ts`)

```typescript
import { useMutation, useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { AppError, Result } from "@/bindings";
import { useUiStore } from "@/stores/uiStore";

export function unwrapTauriResult<T>(res: Result<T, AppError>): T {
  if (res.status === "error") {
    throw res.error;
  }
  return res.data;
}

export function useTauriQuery<T>(
  queryKey: readonly unknown[],
  fetcher: () => Promise<Result<T, AppError>>,
  options?: Omit<UseQueryOptions<T, AppError>, "queryKey" | "queryFn">,
) {
  return useQuery<T, AppError>({
    queryKey,
    queryFn: async () => unwrapTauriResult(await fetcher()),
    ...options,
  });
}

export function useTauriMutation<TData, TVariables>(
  mutator: (variables: TVariables) => Promise<Result<TData, AppError>>,
  onSuccess?: (data: TData) => void,
) {
  const { t } = useTranslation();
  const showToast = useUiStore((s) => s.showToast);
  return useMutation<TData, AppError, TVariables>({
    mutationFn: async (vars) => unwrapTauriResult(await mutator(vars)),
    onSuccess,
    onError: (err) => {
      const msg = t(`errors.${err.code}`, { defaultValue: t("errors.UNKNOWN") });
      showToast("error", msg);
      if (!import.meta.env.PROD) {
        console.error(msg, err.detail);
      }
    },
  });
}


```

### 4.4 Tauri v2.13 `capabilities` Least-Privilege Design (Desktop / Mobile Isolation)

* `src-tauri/capabilities/default.json` (cross-OS minimal permissions):

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Minimal cross-platform capabilities",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "os:default",
    "dialog:default",
    "notification:default"
  ]
}


```

* `src-tauri/capabilities/desktop.json` (Linux / macOS / Windows only):

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "desktop-only",
  "platforms": ["linux", "macOS", "windows"],
  "windows": ["main"],
  "permissions": [
    "core:window:allow-start-dragging",
    "core:window:allow-minimize",
    "core:window:allow-toggle-maximize",
    "core:window:allow-close",
    "window-state:default"
  ]
}


```

* `src-tauri/capabilities/mobile.json` (Android / iOS only):

```json
{
  "$schema": "../gen/schemas/mobile-schema.json",
  "identifier": "mobile-only",
  "platforms": ["android", "iOS"],
  "windows": ["main"],
  "permissions": [
    "core:default"
  ]
}


```

---

## Chapter 5: Autonomous AI Testing, Playwright E2E & Visual/Contrast Verification Pipeline

### 5.1 Initial Smoke & i18n Parity Unit Test (`src/App.test.tsx`)

```typescript
import { describe, expect, it } from "vitest";
import jaCommon from "@/locales/ja/common.json";
import enCommon from "@/locales/en/common.json";
import zhCNCommon from "@/locales/zh-CN/common.json";
import { normalizeLocale } from "@/i18n";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "object" && v !== null
      ? flattenKeys(v as Record<string, unknown>, key)
      : [key];
  });
}

describe("i18n & Locale Baseline", () => {
  it("normalizes OS locales to supported trilingual codes", () => {
    expect(normalizeLocale("ja-JP")).toBe("ja");
    expect(normalizeLocale("zh-Hans-CN")).toBe("zh-CN");
    expect(normalizeLocale("en-US")).toBe("en");
    expect(normalizeLocale("fr-FR")).toBe("en");
  });

  it("keeps ja, en, and zh-CN translation keys 100% synchronized", () => {
    const enKeys = flattenKeys(enCommon).sort();
    expect(flattenKeys(jaCommon).sort()).toEqual(enKeys);
    expect(flattenKeys(zhCNCommon).sort()).toEqual(enKeys);
  });
});


```

### 5.2 Playwright E2E, IPC Mocking & Automated WCAG 2.1 AA Contrast Verification (`playwright.config.ts` & `e2e/app.spec.ts`)

`playwright.config.ts` (auto Dev Server launch + parallel Desktop `1440x900` & Mobile `393x852` verification):

```typescript
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:1420",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"], viewport: { width: 393, height: 852 } },
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:1420",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});


```

`e2e/app.spec.ts` (`window.__TAURI_INTERNALS__` full mock injection, event listener support, trilingual switching, setting persistence, modal actions, `@axe-core/playwright` WCAG AA audit):

```typescript
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const settingsStore: Record<string, string> = { language: "ja" };

    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke: async (cmd: string, args?: Record<string, unknown>) => {
        if (cmd.startsWith("plugin:event|")) return 0;
        if (cmd === "plugin:os|platform") return "linux";
        if (cmd === "plugin:os|locale") return "ja-JP";
        if (cmd === "get_system_summary") {
          return { os: "linux", arch: "x86_64", db_backend: "SQLite (SeaORM)" };
        }
        if (cmd === "get_app_setting") {
          const { key } = args as { key: string };
          return settingsStore[key] ?? null;
        }
        if (cmd === "save_app_setting") {
          const { key, value } = args as { key: string; value: string };
          settingsStore[key] = value;
          return null;
        }
        return null;
      },
      transformCallback: () => 0,
    };
  });
});

test("E2E: trilingual switch, setting persistence, creation flow, WCAG AA contrast audit", async ({ page }, testInfo) => {
  await page.goto("/");

  // 1. Verify initial render and SeaORM summary display
  await expect(page.getByText("linux (x86_64)")).toBeVisible();
  await expect(page.getByText(/SQLite \(SeaORM\)/)).toBeVisible();

  // 2. Verify language switching (ja -> en -> zh-CN) and real-time UI reflection
  await page.getByRole("button", { name: /English|EN/i }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await page.getByRole("button", { name: /简体中文|ZH/i }).click();
  await expect(page.getByRole("heading", { name: "首页" })).toBeVisible();

  // 3. Verify workspace creation modal/drawer interaction
  await page.getByRole("button", { name: "工作区" }).click();
  await page.getByRole("button", { name: "新建" }).click();
  await page.getByPlaceholder("输入标题...").fill("Test Liquid Item");
  await page.getByRole("button", { name: "确认" }).click();
  await expect(page.getByRole("status")).toContainText("设置已保存");

  // 4. Verify persistence flow on settings screen
  await page.getByRole("button", { name: "设置" }).click();
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("status")).toContainText("设置已保存");

  // 5. Automated WCAG 2.1 AA contrast ratio & accessibility audit
  const accessibilityScanResults = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(accessibilityScanResults.violations).toEqual([]);

  // 6. Save visual audit screenshot
  await page.screenshot({ path: `.audit-screenshots/${testInfo.project.name}.png`, fullPage: true });
});


```

### 5.3 OS-Independent Single-Command Comprehensive Quality Gate (`scripts/verify-all.mjs`)

Standardized as a Node.js ESM script for identical execution across Windows, macOS, and Linux. AI agents must execute this script and verify Exit Code `0` before task completion:

```javascript
import { execSync } from "node:child_process";
import fs from "node:fs";

function run(step, cmd) {
  console.log(`\n=== ${step} ===`);
  execSync(cmd, { stdio: "inherit" });
}

// 1. Rust -> TypeScript type bindings generation
run("[1/8] Rust -> TypeScript type bindings generation", "cargo test --manifest-path src-tauri/Cargo.toml export_bindings");

// 2. i18n trilingual (ja / en / zh-CN) key parity verification & i18next-cli static check
console.log("\n=== [2/8] i18n trilingual (ja / en / zh-CN) key parity verification ===");
const langs = ["ja", "en", "zh-CN"];
const flatten = (o, p = "") =>
  Object.entries(o).reduce(
    (a, [k, v]) => (typeof v === "object" && v ? { ...a, ...flatten(v, `${p}${k}.`) } : { ...a, [`${p}${k}`]: 1 }),
    {},
  );
const maps = langs.map((l) =>
  Object.keys(flatten(JSON.parse(fs.readFileSync(`src/locales/${l}/common.json`, "utf8")))).sort(),
);
const base = JSON.stringify(maps[0]);
maps.forEach((m, i) => {
  if (JSON.stringify(m) !== base) {
    console.error("i18n key mismatch detected in:", langs[i]);
    process.exit(1);
  }
});
console.log("i18n verified successfully:", maps[0].length, "keys across", langs.join(", "));
execSync("pnpm exec i18next-cli --version", { stdio: "ignore" });

// 3. TypeScript 7.0 type check & Biome static analysis
run("[3/8] TypeScript 7.0 type check & Biome static analysis", "pnpm tsc --noEmit && pnpm biome check src e2e");

// 4. Vitest unit tests
run("[4/8] Vitest unit tests", "pnpm vitest run");

// 5. Rust Clippy & SeaORM unit tests
run(
  "[5/8] Rust Clippy & SeaORM unit tests",
  "cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings && cargo test --manifest-path src-tauri/Cargo.toml",
);

// 6. Android (aarch64-linux-android) cross-compilation verification
run(
  "[6/8] Android (aarch64-linux-android) cross-compilation verification",
  "cargo check --manifest-path src-tauri/Cargo.toml --target aarch64-linux-android",
);

// 7. Frontend production build verification
run("[7/8] Frontend production build verification", "pnpm build");

// 8. Playwright E2E, multilingual & automated WCAG AA contrast verification
run("[8/8] Playwright E2E, multilingual & automated WCAG AA contrast verification", "pnpm exec playwright test");

console.log("\nALL 8 QUALITY GATES PASSED!");


```

### 5.4 Device / Emulator CLI Execution & Troubleshooting Matrix

| Symptom / Error | Environment | Root Cause | Immediate CLI Resolution |
| --- | --- | --- | --- |
| Blank/unrendered window on launch | Ubuntu Desktop (Wayland) | WebKitGTK DMA-BUF renderer bug | Verify `WEBKIT_DISABLE_DMABUF_RENDERER=1` at top of `main.rs`, or run `WEBKIT_DISABLE_DMABUF_RENDERER=1 pnpm tauri dev` |
| Blank screen on Android device/emulator | Android `tauri android dev` | Vite binds to `localhost` only | Set `export TAURI_DEV_HOST=$(hostname -I | awk '{print $1}')` and run `pnpm tauri android dev` |
| `linking with aarch64-linux-android-clang failed` | Android build | Dynamic C library linking (OpenSSL, etc.) | Enforce `default-features = false, features = ["rustls-tls"]` and `libsqlite3-sys = { features = ["bundled"] }` in `Cargo.toml` |
| `src/bindings.ts` not found | Initial `tsc --noEmit` | Ungenerated prior to app launch | Pre-run `cargo test --manifest-path src-tauri/Cargo.toml export_bindings` |
| Tailwind v4 `@theme` variables ignored | Frontend build | Residual legacy `tailwind.config.ts` | Delete `tailwind.config.*` and place `@import "tailwindcss";` at top of `src/index.css` |
| `baseUrl` error in `tsconfig.json` | `pnpm tsc --noEmit` | `baseUrl` deprecated/removed in TypeScript 7.0 | Remove `"baseUrl"` from `tsconfig.json`, retaining `"paths"` only |
| IPC communication blocked in Windows production build | Windows WebView2 | Missing `[https://ipc.localhost](https://ipc.localhost)` / `tauri.localhost` in `tauri.conf.json` CSP | Apply cross-platform CSP config from `Section 1.5` (`[http://ipc.localhost](http://ipc.localhost) [https://ipc.localhost](https://ipc.localhost) [http://tauri.localhost](http://tauri.localhost) [https://tauri.localhost](https://tauri.localhost)`) |
| Browser launch failure during Playwright run | `playwright test` | Chromium binary missing | Run `pnpm exec playwright install chromium` |

---

## Chapter 6: Multi-Platform Release Build & CI/CD Automation

### 6.1 Single-Source Version Sync & App Icon Generation One-Liner

```bash
# 1. Sync package.json version into tauri.conf.json / Cargo.toml
node -e '
const fs = require("fs");
const v = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
const tc = JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8"));
tc.version = v;
fs.writeFileSync("src-tauri/tauri.conf.json", JSON.stringify(tc, null, 2) + "\n");
let cargo = fs.readFileSync("src-tauri/Cargo.toml", "utf8");
cargo = cargo.replace(/^version = ".*"$/m, `version = "${v}"`);
fs.writeFileSync("src-tauri/Cargo.toml", cargo);
console.log("Synchronized version across all manifests:", v);
'

# 2. Auto-generate all-OS icon set (Desktop / Android Adaptive / iOS AppIcon) from 1024x1024 master image
# pnpm tauri icon ./app-icon.png


```

### 6.2 Platform-Specific Production Build & Code Signing CLI Commands

```bash
# Ubuntu Desktop (.deb / .AppImage)
pnpm tauri build --bundles deb,appimage

# Windows (.msi / .nsis) — signing certificate configurable via env var
pnpm tauri build

# macOS (.dmg / .app) — Developer ID signing + Notarization
pnpm tauri build
# xcrun notarytool submit src-tauri/target/release/bundle/dmg/*.dmg --keychain-profile "notary-profile" --wait

# Android signed release (.aab & .apk) — writing plaintext passwords to disk prohibited (reference env vars directly)
# Configure signingConfigs in src-tauri/gen/android/app/build.gradle.kts beforehand to reference System.getenv("ANDROID_KEYSTORE_PASSWORD")
pnpm tauri android build --apk --aab

# iOS App Store Connect archive (.ipa / macOS host only — verify PrivacyInfo.xcprivacy inclusion)
# Specify APPLE_DEVELOPMENT_TEAM env var when building for physical devices
pnpm tauri ios build --export-method app-store-connect


```

---

## Chapter 7: Project-Specific Functional Requirements, SeaORM Entities & Screen Specs (Implementation Target Section)

After constructing all foundations, constraints, and quality gates from Chapters 0–6, AI agents must implement the application-specific domain models, screen specs, and external API integrations defined below:

* **App Name / Overview:** (Specify app name and core feature overview here)
* **Additional SeaORM Entities (`src-tauri/src/db/entities/`):** (Specify table names, column definitions, relations, and migration requirements)
* **Additional IPC Commands / Events / Streams (`src-tauri/src/commands/`):** (Specify required command arguments, return types, and real-time notification requirements)
* **Additional Screens / UI Components (`src/screens/`):** (Specify screen layout, master/detail specs, and user interaction flows)

### 7.1 Screen List & Navigation Design Matrix (Template)

| Screen ID (`ScreenId`) | Screen Name (JA / EN / ZH-CN) | Nav Placement (Desktop / Mobile) | Layout Type (Master-Detail / Dashboard / Settings) | Primary Actions / State Transitions |
| --- | --- | --- | --- | --- |
| `home` | ホーム / Home / 首页 | Sidebar / Bottom Pill 1 | Dashboard | System overview & status display |
| `workspace` | ワークスペース / Workspace / 工作区 | Sidebar / Bottom Pill 2 | Master-Detail | Search, list view, create, edit, delete |
| `settings` | 設定 / Settings / 设置 | Sidebar / Bottom Pill 3 | Settings Form | Language, appearance, app setting persistence |

### 7.2 SeaORM Database Table Definition Matrix (Template)

| Table Name (`table_name`) | Entity File Name | Column Name | SeaORM / SQL-Compatible Type (Explicit Length) | Constraints / Indexes | Notes / Relations |
| --- | --- | --- | --- | --- | --- |
| `app_settings` | `app_setting.rs` | `key` | `String(StringLen::N(255))` | `PRIMARY KEY, NOT NULL` | Setting key |
| `app_settings` | `app_setting.rs` | `value` | `Text` | `NOT NULL` | JSON or string value |
| `app_settings` | `app_setting.rs` | `updated_at` | `DateTimeUtc` | `NOT NULL` | Last updated timestamp (UTC) |

### 7.3 IPC Command, Event & Stream Definition Matrix (Template)

| Type (`Command` / `Event` / `Channel`) | Rust Function / Struct Name | Arguments / Payload Type (`specta::Type`) | Return Type | Processing Logic / Validation Requirements |
| --- | --- | --- | --- | --- |
| `Command` | `get_system_summary` | None | `Result<SystemSummary, AppError>` | Retrieve OS, architecture, and SeaORM backend type |
| `Command` | `get_app_setting` | `key: String` | `Result<Option<String>, AppError>` | Retrieve setting value for specified key |
| `Command` | `save_app_setting` | `key: String, value: String` | `Result<(), AppError>` | `OnConflict` UPSERT save + emit `SettingChangedEvent` |

---

## Appendix: Official Primary-Source Index & `CLAUDE.md` Master Template

### Appendix A: Complete Index of Official Primary Documentation & Registry URLs

* **Tauri v2.13 Official:** `[https://v2.tauri.app/](https://v2.tauri.app/)` | CLI: `[https://v2.tauri.app/reference/cli/](https://v2.tauri.app/reference/cli/)` | Capabilities: `[https://v2.tauri.app/security/capabilities/](https://v2.tauri.app/security/capabilities/)` | Linux Graphics: `[https://v2.tauri.app/develop/debug/linux-graphics/](https://v2.tauri.app/develop/debug/linux-graphics/)` | IPC Mocking: `[https://v2.tauri.app/develop/tests/mocking/](https://v2.tauri.app/develop/tests/mocking/)` | Android Sign: `[https://v2.tauri.app/distribute/sign/android/](https://v2.tauri.app/distribute/sign/android/)`
* **SeaORM v2.x Official:** `[https://www.sea-ql.org/SeaORM/docs/index/](https://www.sea-ql.org/SeaORM/docs/index/)` | Migration: `[https://www.sea-ql.org/SeaORM/docs/migration/setting-up-migration/](https://www.sea-ql.org/SeaORM/docs/migration/setting-up-migration/)`
* **Tailwind CSS v4.3 & shadcn CLI v4:** `[https://tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme)` | `[https://ui.shadcn.com/docs/tailwind-v4](https://ui.shadcn.com/docs/tailwind-v4)` | `[https://ui.shadcn.com/docs/cli](https://ui.shadcn.com/docs/cli)`
* **Liquid Glass Registries & Plugins:**
* glasscn: `[https://glasscn.app/docs](https://glasscn.app/docs)` (`[https://glasscn.app/r/](https://glasscn.app/r/){name}.json`)
* LiquiKit: `[https://github.com/aggarwal-h/liquikit](https://github.com/aggarwal-h/liquikit)` (`[https://liquikit.dev/r/](https://liquikit.dev/r/){name}.json`)
* tauri-plugin-liquid-glass: `[https://github.com/hkandala/tauri-plugin-liquid-glass](https://github.com/hkandala/tauri-plugin-liquid-glass)`
* **Type-Safe IPC & i18n:**
* tauri-specta v2: `[https://github.com/specta-rs/tauri-specta/releases](https://github.com/specta-rs/tauri-specta/releases)` | `[https://specta.dev/docs/tauri-specta](https://specta.dev/docs/tauri-specta)`
* i18next v27 / react-i18next v18: `[https://www.i18next.com/blog/i18next-27-react-i18next-18](https://www.i18next.com/blog/i18next-27-react-i18next-18)`
* **AI Agent Skills:**
* Tauri v2 Skills: `[https://github.com/full-stack-skills/tauri-skills](https://github.com/full-stack-skills/tauri-skills)`
* UI/UX Pro Max Skill: `[https://github.com/nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)`

### Appendix B: Workspace-Root `CLAUDE.md` Master Template

```markdown
# Project Directives (Tauri v2.13 + Liquid Glass + SeaORM v2.x + Multi-Platform + i18n)

## Core Stack (Pinned Latest Stable)
- Core: Tauri v2.13, Rust 1.100+ (edition 2024), React 19.3+, TypeScript 7.0 (native tsc, no baseUrl), Vite 8.4+, pnpm 12.26+
- UI/Style: Tailwind CSS v4.3 (`@tailwindcss/vite`), shadcn CLI v4, glasscn (primary + standard shadcn fallback with `.glass-panel` injection), LiquiKit (secondary), tw-animate-css, lucide-react
- Data/State: TanStack Query v5.108+, Zustand v5.1+, tauri-specta (^2.0.0-rc.29), SeaORM v2.x (`sea-orm` / `sea-orm-migration`, `libsqlite3-sys` bundled)
- i18n: i18next v27.2+ & react-i18next v18.0+ (Mandatory languages: `ja`, `en`, `zh-CN`)
- E2E & Audit: Playwright (`@playwright/test`) + `@axe-core/playwright` (WCAG 2.1 AA)
- Targets: Ubuntu Desktop (WebKitGTK 4.1), Windows, macOS, Android, iOS

## Hard Constraints (NEVER VIOLATE)
1. CLI-Only Execution: Execute all setup, component adds, codegen, and verification via CLI.
2. Registry Fallback & Zero Raw Styles: Use `@glasscn` as primary registry (fallback to standard `shadcn` + inject `.glass-panel` into `card.tsx`/`dialog.tsx` if unreachable). Never write hardcoded colors (`#...`, `bg-white/20`) or arbitrary `backdrop-blur-*` outside `src/components/{ui,glass}/*`. Use `@theme` tokens (Light/Dark + shadcn variables) and `@utility` `.glass-panel` / `.glass-readable-scrim` in `src/index.css`.
3. Zero Node.js APIs & Zero `plugin-fs` in Frontend: Never import `fs`, `path`, `crypto`, `os` in `src/`. Route all DB and FS operations through `tauri-specta` Rust commands (`commands::*`).
4. Single Backend Boundary & Pure SeaORM (NO RAW SQL): Execute all DB operations (via SeaORM v2.x entities/migrator, zero raw SQL strings) and external HTTP requests (via Rust `reqwest` with `rustls-tls`) inside Rust commands (`commands::*`), never directly from WebView JS. Always inject `sqlite::memory:` in Rust unit tests.
5. Mandatory Trilingual i18n (`ja`, `en`, `zh-CN`) & IME Guard: Zero hardcoded UI strings in TSX. Always use `useTranslation()` and keep `src/locales/{ja,en,zh-CN}/common.json` keys 100% synchronized. Always set `fallbackLng: "en"` and `returnEmptyString: false` in i18next v27. Always guard keyboard submit handlers with `if (e.nativeEvent.isComposing) return;`.
6. Type-Safe Full-Duplex IPC Only: Never use raw `invoke()`. Always place `#[tauri::command]` above `#[specta::specta]`, export `BigIntExportBehavior::Number`, run `cargo test --manifest-path src-tauri/Cargo.toml export_bindings`, and import from `@/bindings`. Use `Event` for push notifications, `Channel` for progress streams, and `resolve_binary_asset_path` + `convertFileSrc()` (`asset://`) for binary payloads.
7. Pure Rust & Async Send Safety: Never add OpenSSL or dynamic C libraries to `Cargo.toml`. Enforce `default-features = false` with `rustls` and `bundled` features so `cargo check --target aarch64-linux-android` always passes. Never hold `std::sync::MutexGuard` across `.await`.
8. Glass Nesting, Mobile Nav Cap & WebKitGTK Performance: Never nest `.glass-panel` or `--color-glass-surface` inside another `.glass-panel` (render modals/drawers/toasts via React Portal and use `--color-input` inside them). Cap Mobile bottom pill nav to max 4 items and convert tables to stacked cards on Mobile. Never apply `.glass-panel` (`backdrop-filter`) to individual items inside lists > 20 items.

## Mandatory Verification Gate Before Completion
Run:
`node scripts/verify-all.mjs`

```
