# Virastar — Visual Design System (`DESIGN.md`)

## 1. Surface Mode & Physical Scene
- **Surface Mode:** `Operate` (a calm, focused Persian writing instrument, keyboard, and dictation workspace — clarity, speed, and tactile calm outrank decorative clutter).
- **Physical Scene Sentence:** A Persian writer or grandparent sitting at a sunlit wooden desk or reading on their phone in a quiet evening room, opening a poised, translucent frosted-glass writing folio with warm carmine ink accents where words breathe cleanly with zero distractions.

## 2. Named Rut & Explicit Refusal
- **Refused Rut #1 (Prior Sketch/Neobrutalist Clutter):** No Comic Sans fallback, no jagged asymmetric `9px 4px 17px 5px` borders, no fake yellow tape strips (`.sketch-tape`), no `[` bracket ornaments, no hard offset shadows (`2px 3px 0`), and no Unicode emoji (`✨`, `🚀`, `⚡`, `📋`, `⌨️`, `✏️`) used as UI icons.
- **Refused Rut #2 (Generic AI SaaS Slop):** No purple/blue gradients, no nested cards-inside-cards, no uppercase tracked kickers/eyebrows above every heading, no 100%-opacity harsh black/white contrast, no continuous idle animations.

## 3. Chosen Art Direction — Hovering Multi-Sheet Liquid Glass (Persian Carmine Edition)
Derived from Morad's default app architecture (Rule 15 / Housekeeper `0.38.7`, 2026-11-29), adapted for RTL Persian editorial craft across Web, iOS, and Android:
1. **Hovering Separated Glass Sheets (`24–28px` radius, `14px` open gap):**
   - Desktop (`lg+`): Two distinct hovering frosted-glass sheets separated by an open `14px` gap over a calm, subtly tinted atmospheric canvas — a sleek right-side (RTL start) navigation & status rail (`26px` radius) and a spacious left-side (RTL end) workspace folio (`28px` radius).
   - Mobile (`< lg`): Full-bleed calm canvas with a hovering translucent workspace sheet and a floating `Capsule` (`rounded-full`) bottom navigation dock respecting `env(safe-area-inset-bottom)`.
2. **Signature Persian Carmine / Oxblood Glass Identity:**
   - **Light Default (`virastar` — شیشهٔ عقیق و کاغذ):** Warm alabaster mist backdrop (`#f3ede6`), translucent frosted alabaster sheets (`rgba(255, 252, 248, 0.78)` with `backdrop-filter: blur(22px) saturate(155%)`), luminous 1px hairline border (`rgba(158, 42, 59, 0.14)`), deep ink (`#1f1a1c`), muted slate-plum (`#5d5357`), signature Persian Carmine (`#9e2a3b`, hover `#821f2e`), deep slate-blue secondary (`#2f4b6e`), and warm amber highlight tint (`rgba(217, 155, 48, 0.16)`).
   - **Trademark Dark Mode (`shabnevis` — شیشهٔ شبانهٔ عنابی / Obsidian Maroon):** Carries Housekeeper's signature deep smoked obsidian-maroon glass (`#130f12` ground, `rgba(34, 24, 29, 0.76)` sheets, `#e0586d` ruby-carmine accent, `#f5eff1` alabaster ink, luminous `rgba(255, 232, 238, 0.11)` hairlines).
   - Plus 6 additional cohesive Liquid Glass palettes (`firouzeh`, `golestan`, `termeh`, `cyber-tehran`, `minimal-barfi`, `cafe-naderi`) sharing the exact same floating geometry and contrast floor.
3. **Typography & RTL Craft:**
   - Single authoritative Persian typeface: **Vazirmatn** variable font (`--font-vazirmatn`), generous Persian line-height (`1.75–1.9` for prose so Persian diacritics never clip), `font-variant-numeric: tabular-nums` on all word counts, timers, and percentages.
   - All text inputs/textareas/selects `>= 16px` on mobile to prevent iOS Safari zoom.
4. **Controls & Custom SVG Iconography:**
   - `Capsule` (`rounded-full`) primary actions, style pills, and status chips; `16–20px` continuous radii for inner panels/inputs (never nested cards with redundant borders+shadows).
   - **Zero emoji UI icons.** Every icon (mic, keyboard, wand/edit, styles, history, settings, copy, undo, paste, share, check, sun/moon, cloud, chip) is a clean custom single-weight SVG glyph (`1.75px` stroke, `strokeLinecap="round"`).
5. **Native Keyboard Aesthetic (Android IME & iOS Keyboard Extension):**
   - Matches the exact same Carmine/Obsidian Liquid Glass language: floating rounded key caps (`>= 44pt/dp` height), prominent `Capsule` style selector pill (`لحن: رسمی ▾`) that flips cleanly into a spacious 13-style selection grid box, bold Carmine `ویرایش` button, 1-tap `بازگردانی` (Undo) button, dedicated `نیم‌فاصله` key, and crisp Mic trigger.

## 4. Motion & Zero-Idle-Drain Rules
- `0.0%` CPU at rest — zero background polling timers, zero infinite CSS animations on idle views.
- GPU-composited transitions only (`transform`, `opacity`, `background-color`, `border-color`), `160–220ms cubic-bezier(0.16, 1, 0.3, 1)`.
- Hover effects strictly gated behind `@media (hover: hover) and (pointer: fine)`; explicit `:active { transform: scale(0.98); }` press feedback for touch devices; full `prefers-reduced-motion` support.

## 5. Learned Taste Rules
- **2026-11-29 (Housekeeper 0.38.7):** Morad strongly prefers **Hovering Multi-Sheet Liquid Glass** — separated rounded glass sheets (`24–28pt`), open gap between rail and workspace, integrated header inside the workspace sheet, rich maroon/carmine brand tinting through the glass (never washed-out grey), and `Capsule` controls.
- **2026-11-30 (Virastar 2.0):** Keyboard must expose an easy, spacious **style selection box/screen** so users can pick any writing style directly while typing in another app, plus clear Persian dictation controls and a friendly BYO Cloudflare Token setup path.
