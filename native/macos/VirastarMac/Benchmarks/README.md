# Offline editor benchmark (macOS)

Use invented paragraphs, not anyone’s writing. This builds the pure edit function, not the app. It never opens a window, calls a provider, looks up a key, or reads or writes your editing history. Run this from the Swift package directory on the QA branch:

```sh
work=$(mktemp -d)
git show ce034ef:native/macos/VirastarMac/Sources/VirastarMac/PersianNormalizer.swift > "$work/OldRules.swift"
swiftc -O -warnings-as-errors Benchmarks/OfflineNormalizerProbe.swift "$work/OldRules.swift" -o "$work/before"
swiftc -O -warnings-as-errors Benchmarks/OfflineNormalizerProbe.swift Sources/VirastarMac/PersianNormalizer.swift -o "$work/after"
"$work/before"
"$work/after"
```

Both versions must return the exact expected UTF-8 bytes for 400 invented paragraphs containing nested quotations, URLs, code, combining marks, emoji and Persian edits. Wall and process CPU times cover three complete passes per round. Each round drains an autorelease pool. Physical footprint and its lifetime peak include the whole probe process; they are not app-wide figures. Five seconds of sleeping measures quiescence of this *pure function harness*, not background power for an app window.

For three hidden native editor open, import, rewrite, save and close cycles, run `swift test --filter NativeEditorCycleTests` with `HOME`, `CFFIXED_USER_HOME`, `TMPDIR` and `XDG_CACHE_HOME` set to new, existing temporary directories. The test uses an explicit synthetic history, settings, stash, secret vault, and preference suite. No clipboard access or hosted route is necessary. It uses actual Services notification and keyboard-equivalent handlers in a transparent nonactivating test panel, not the user's installed app or physical keyboard. The measured “submitted to saved” time includes polling for the real Save command on the main actor and persistence of both exact texts. Open/closed idle samples are process CPU over observed wall time; these and process lifetime peak should not be attributed to an individual view. To compare versions, use the same test file, toolchain, build configuration, isolated roots and test filter in clean worktrees.
