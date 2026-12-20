# Virastar — Product Definition (`PRODUCT.md`)

## 1. What Virastar Is
**ویراستار (Virastar)** is a calm, fast, privacy-respecting **Persian writing and rewriting instrument** built for real Iranian writers, students, professionals, and grandparents alike — **not a chatbot, not a marketing site, and not a developer console**.

You open Virastar and land straight on a clean writing folio. Write or dictate in Persian, pick a tone (6 everyday tones up front, all 13 one click away), press **ویرایش**, review exact **word-level diffs** with per-change accept/reject, and copy back cleanly.

## 2. Target Platforms
- **Web & PWA Studio** (`https://aghamorad.github.io/virastar/`) — static Next.js export opening directly into the writing studio (`/`), zero landing-page detour, no fake in-page HTML keyboard.
- **Native macOS SwiftUI App** (`native/macos/VirastarMac`) — true macOS 26/27 Hovering Multi-Sheet Liquid Glass app with a menu-bar quick rewriter and shared `shared/modes.json`.
- **Android / iOS Companions** (`native/android`, `native/ios`) — consuming the same `shared/modes.json` source of truth (future mobile polish focuses on Share Sheet / clipboard quick-rewrite alongside Gboard/iOS keyboards).

## 3. Single Source of Truth
- `shared/modes.json` holds all 13 canonical Persian writing modes. Web (`domain/modes.ts`) and macOS (`VirastarMac`) load the same file so labels, taglines, and prompts never drift.
- `domain/persian.ts` + `domain/diff.ts` provide deterministic Persian normalization (`نیم‌فاصله`, Arabic `ي/ك/ة`, digits, punctuation) and word-level diffing, verified by `npm test`.

## 4. Core Standards
- **The 75-Year-Old Rule (`grandparent-ergonomics`):** Zero mandatory setup on launch; plain Persian labels; `>= 44px` touch targets; advanced API/local-server options tucked cleanly inside a single collapsed Advanced disclosure.
- **Persistent Credit:** Subtle `"Made by Morad"` credit line in the sidebar footer and Settings About card.
- **Self-Update Check:** Quiet background check against GitHub Releases (`aghamorad/virastar`) with a dismissible update bar.
- **More Apps by Morad:** Non-intrusive links in Settings About (strictly excluding private `RANT`).
