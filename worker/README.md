# سرور ویرایش ویراستار

وب‌سایت و افزونه برای ویرایش آنلاین، متن انتخاب‌شده را به این سرور و سپس به سرویس انتخابی می‌فرستند. ویرایش آفلاین به این سرور نیازی ندارد. صدای دیکته هم فقط با درخواست کاربر به سرویس انتخابی می‌رود. اگر آن سرویس کار نکند، ویراستار بدون اجازه متن یا صدا را به شرکت دیگری نمی‌فرستد. کلید شخصی که از طریق سرور می‌فرستید در همان درخواست در دسترس سرور قرار می‌گیرد؛ برنامه آن را در لاگ نمی‌نویسد.

## Owner / agent notes

- Public health: GET /health. Editing: POST / or /edit. Dictation: POST /transcribe. Keep deployed Pages/custom domains in ALLOWED_ORIGINS. Capacitor localhost and Chrome extension clients may access the public service. Browser Origin is not authentication: native clients need no Origin.
- Bind Workers AI to AI, and the per-location rate limiter to REQUEST_LIMIT as declared in wrangler.toml. Without the limiter, inference returns 503; above its allowance it returns 429. This is not a global spending cap. Set an appropriate account-level budget/usage policy before deploying publicly. No real deployment is part of the test suite.
- Cloudflare is the default editor and Whisper the default transcription route. Gemini and HF editing require an explicit provider request and server configuration. Configure any provider secrets using your trusted secret store; never put tokens in URLs, client artifacts, logs or source control. For audio, send only credentials for the selected provider.
- The edit body is capped at 100,000 bytes, 16 messages, and 20,000 characters for all message content together. Audio is capped before parsing, then validated. A failed provider does not trigger a cross-provider retry. A successful streamed edit ends with a done packet. An error or dropped connection is not a completed edit.
- From the repository root, run `node --test tests/worker-boundaries.test.mjs` with a current Node version supporting TypeScript stripping. These tests use dummy text, fake providers, and a synthetic limiter. They do not prove the live service, budget or Cloudflare deployment configuration.
