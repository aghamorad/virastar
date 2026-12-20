# Mobile Companion Architecture (iOS Share Sheet & Android `PROCESS_TEXT`)

Rather than forcing users to replace Gboard or Apple's Persian keyboard with raw custom button layouts, the next mobile milestone delivers **1-tap Virastar rewriting inside any app**:

## Shared Source of Truth
- Both companions load `shared/modes.json` (13 Persian writing modes) and `shared/models.json` (Persian-first local model catalog defaulting to `ibnsina-3b`).
- Both keep the **mandatory in-app self-updater** (Android native APK installer with SHA-256 verification; iOS SideStore source URL `sidestore.json`).

## Android (`ACTION_PROCESS_TEXT`)
Add an `<intent-filter>` to `MainActivity` (or a translucent `ProcessTextActivity`):
```xml
<intent-filter>
    <action android:name="android.intent.action.PROCESS_TEXT" />
    <category android:name="android.intent.category.DEFAULT" />
    <data android:mimeType="text/plain" />
</intent-filter>
```
When a user selects text in WhatsApp, Telegram, Gmail, or Notes and taps **ویرایش با ویراستار**, Android passes `Intent.EXTRA_PROCESS_TEXT` straight into the editor, lets the user pick a tone with live word diff, and returns the replacement via `setResult(RESULT_OK, resultIntent)`.

## iOS (Share / Action Extension)
Create a lightweight `VirastarAction` extension (`NSExtensionActivationSupportsText = true`) that receives selected text, displays the compact Neyshabur Turquoise tone switcher + word diff, and writes the approved text back to the host app or clipboard.
