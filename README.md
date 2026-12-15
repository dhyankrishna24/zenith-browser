# Zenith Browser

A fast, snappy, **zero-Electron** Chromium-powered desktop browser written in **C++20 + CEF (Chromium Embedded Framework)** and **Rust** (Brave's `adblock-rust` linked directly in-process), designed so every heavy build task runs in **GitHub Actions** across **Linux, Windows, and macOS**.

## Architecture (Zero Electron, Zero Node Runtime)

- **Native C++20 Browser Core (`src/native/`)**:
  - Uses CEF Views (`CefWindow`, `CefPanel`, `CefOverlayController`, `CefBrowserView`) for native window management, frameless transparent shell aesthetics, hardware-accelerated rendering, Chromium DevTools, and real tab hibernation (`CloseBrowser(true)`).
  - Serves internal shell & PDF viewer UI assets from `zenith://shell/` and `zenith://pdf/` via `CefSchemeHandlerFactory` (`scheme_handler.cpp`), communicating over CEF's native `CefMessageRouterBrowserSide` (`window.cefQuery`).
- **In-Process Brave `adblock-rust` (`native/adblock-ffi/`)**:
  - Compiles Brave's `adblock` Rust crate (`v0.13`) to a C-ABI static library (`zenith_adblock`) linked directly into the native binary.
  - Filters network requests directly on CEF's IO thread (`OnBeforeResourceLoad`) and injects cosmetic CSS, scriptlets, and Spotify Web Player ad shields in `OnLoadEnd`, with FlatBuffers cache persistence (`adblock-engine.dat`).
- **UI & PDF Viewer (`src/renderer/`)**:
  - Compiled at build time by Vite into static HTML/CSS/JS bundles (no Node.js runtime shipped).
  - Compass-inspired **Spaces** (Personal / Work / Media + custom spaces), side-by-side **Split View**, **Peek** link previews, vertical tabs, pinned tiles, collapsible folders, CDP-captured live tab hover previews, collapsible top bar, switchable New Tab / Floating Command Bar (`@YouTube`, `@Wikipedia`, `@Tabs`, etc.), Firefox-style Better Find (`Aa`, `\b`, `.*`, `All`), Element Zapper, Responsive Viewport presets, `zenith://config`, and Obsidian-themed PDF.js viewer (`Auto`, `Light`, `Dark (Obsidian)`, `Sepia`).

## GitHub Actions Pipeline

Push to GitHub to run all compilation and packaging remotely via [`.github/workflows/ci-build.yml`](.github/workflows/ci-build.yml):

1. **`verify-and-build-ui`**: Runs TypeScript checks, Vitest unit tests, and compiles static UI/PDF.js assets.
2. **`fetch-filters`**: Downloads EasyList, EasyPrivacy, uBlock Origin filters, and Peter Lowe's list.
3. **`build-native-adblock`**: Compiles `zenith_adblock` Rust static libraries for `linux64`, `win64`, `macosarm64`, and `macosx64`.
4. **`build-cef-browser`**: Fetches matching minimal CEF distributions from Spotify CDN, compiles `libcef_dll_wrapper` + C++20 `zenith` via CMake, and packages `.tar.gz` (Linux), `.zip` (Windows), and `.dmg` (macOS Apple Silicon & Intel).
5. **`release`**: Publishes artifacts to GitHub Releases on `v*` tags.
