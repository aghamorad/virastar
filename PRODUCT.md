# Virastar — Product Definition (`PRODUCT.md`)

## 1. What Virastar Is
**ویراستار (Virastar)** is a calm, fast, privacy-respecting **Persian writing, rewriting, dictation, and mobile keyboard studio** built for real Iranian writers, students, professionals, and grandparents alike — **not a chatbot**.

You write or speak in Persian, choose the register (from 13 distinct Persian tones — from clean copyediting and formal/legal/administrative letters to literary prose, Qajar *divani*, Tehrani street speech, *ta'arof*, playful flattery, and Gen Z), and Virastar refines your text while keeping every fact, name, and number intact.

## 2. Target Platforms
- **Web & PWA** (`https://aghamorad.github.io/virastar/`) — static Next.js export, works on desktop & mobile browsers.
- **Android App + System Keyboard (`InputMethodService`)** — Capacitor native app (`com.aghamorad.virastar`) with a real system-wide Persian keyboard usable inside WhatsApp, Telegram, Instagram, Mail, and Notes, complete with an inline 13-style selection box, AI rewrite, 1-tap Undo, and Persian dictation.
- **iOS App + Custom Keyboard Extension (`VirastarKeyboard`)** — Capacitor native app + App Extension with the matching 13-style selection box, AI rewrite, 1-tap Undo, dedicated half-space (`نیم‌فاصله`) key, and dictation bridge.

## 3. Core Capabilities
1. **Cloudflare Workers AI First (Zero-Setup Default):** Works out of the box on launch via `virastar-edit.kharkhan.workers.dev` (Cloudflare Workers AI: Gemma 4 / Llama 3.3 / Gemma 3 / Mistral Small), with automatic failover and zero account creation required.
2. **Bring-Your-Own Cloudflare Token & 1-Click Personal Worker:** Senior-friendly guided setup letting users paste their own free Cloudflare Account ID + Workers AI API Token (or deploy their own personal Worker in 1 click) for independent daily quota. Also supports direct Google Gemini API keys, Groq API keys, and local Mac AI servers (`oMLX`, `Ollama`, `LM Studio`).
3. **Genuine Offline Persian Models:** Verified, downloadable in-browser ONNX models (`Gemma 3 1B`, `Qwen 3 1.7B`, `Qwen 2.5 1.5B`, `Qwen 3 4B`, `Qwen 2.5 0.5B`) plus instant deterministic Persian rules (`نیم‌فاصله`, spelling, punctuation, register lexicons) when offline.
4. **High-Accuracy Persian Dictation (Speech-to-Text):**
   - **Cloudflare Whisper Large v3 Turbo** (`/transcribe` on the Worker — zero API key, studio-grade Persian).
   - **Native Device Live Speech** (iOS `SFSpeechRecognizer` `fa-IR`, Android `SpeechRecognizer` `fa-IR`, Web Speech API).
   - **Offline In-Browser Whisper (`onnx-community/whisper-small`)** for 100% private offline Persian dictation.
   - **Optional Auto-Polish & Auto-ZWNJ** right after speaking.
5. **13 Distinct Persian Writing Modes:**
   - *دیوان و دفتر (Practical/Official):* `tashih` (اصلاح), `rasmi` (رسمی), `edari` (اداری), `hoghooghi` (حقوقی), `divani` (دیوانی قدیم)
   - *ادبستان و اندیشه (Literary/Academic):* `adabi` (ادبی), `daneshgahi` (دانشگاهی), `shaeraneh` (شاعرانه)
   - *کوچه و بازار (Everyday/Playful):* `khodmani` (خودمانی), `lati` (لاتی), `taaroofi` (تعارفی), `pachelhkhor` (پاچه‌خواری), `naslezed` (نسل زد)

## 4. Non-Negotiable Product Standards
- **The 75-Year-Old Rule (`grandparent-ergonomics`):** Zero mandatory setup on first launch; `>= 44×44pt` touch targets; plain-language Persian metaphors (zero raw HTTP errors or developer jargon); 1-click paste & test buttons.
- **Persistent Credit:** Subtle, muted `"Made by Morad"` credit line in the sidebar footer and Settings About card.
- **Self-Update Check:** Quiet background check against GitHub Releases (`aghamorad/virastar`) with a clean, dismissible Update Available dialog/bar.
- **More Apps by Morad:** Non-intrusive links in Settings About (strictly excluding private `RANT`).
