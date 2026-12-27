#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PKG="$ROOT/native/macos/VirastarMac"
FINAL="${VIRASTAR_OUTPUT_PATH:-$ROOT/dist/Virastar.app}"
[[ "$FINAL" == *.app && ! -e "$FINAL" && ! -L "$FINAL" ]] || { echo "Choose a fresh VIRASTAR_OUTPUT_PATH ending in .app; existing candidates are preserved." >&2; exit 1; }
PARENT="$(dirname "$FINAL")"
mkdir -p "$PARENT"
STAGE="$(mktemp -d "$PARENT/.virastar-build.XXXXXX")"
OUT_APP="$STAGE/Virastar.app"
trap 'rm -rf -- "$STAGE"' EXIT
for catalog in modes models; do
  cmp "$ROOT/shared/$catalog.json" "$PKG/Sources/VirastarMac/Resources/$catalog.json" || {
    echo "Bundled $catalog.json is stale: sync it from shared before packaging." >&2; exit 1;
  }
done

# SwiftPM's nested manifest sandbox cannot start inside our externally
# enforced offline QA sandbox. Only this explicitly isolated QA mode uses
# --disable-sandbox; ordinary builds retain SwiftPM's sandbox.
SWIFT_FLAGS=(--disable-automatic-resolution)
if [[ "${VIRASTAR_OUTER_SANDBOX:-0}" == 1 ]]; then SWIFT_FLAGS+=(--disable-sandbox); fi
echo "==> Running Swift unit tests..."
python3 "$ROOT/tests/test_mac_package.py"
(cd "$PKG" && swift test "${SWIFT_FLAGS[@]}")

echo "==> Building VirastarMac (Release)..."
(cd "$PKG" && swift build "${SWIFT_FLAGS[@]}" -c release)

BIN="$PKG/.build/release/VirastarMac"
BUNDLE_RES="$PKG/.build/release/VirastarMac_VirastarMac.bundle"

echo "==> Assembling $OUT_APP ..."
mkdir -p "$OUT_APP/Contents/MacOS" "$OUT_APP/Contents/Resources"
cp "$BIN" "$OUT_APP/Contents/MacOS/VirastarMac"
chmod +x "$OUT_APP/Contents/MacOS/VirastarMac"

test -d "$BUNDLE_RES"
cp -R "$BUNDLE_RES" "$OUT_APP/Contents/Resources/"

if [ -f "$PKG/AppIcon.icns" ]; then
  cp "$PKG/AppIcon.icns" "$OUT_APP/Contents/Resources/AppIcon.icns"
fi

cat > "$OUT_APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>fa</string>
  <key>CFBundleDisplayName</key>
  <string>ویراستار</string>
  <key>CFBundleExecutable</key>
  <string>VirastarMac</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.aghamorad.virastar.mac</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Virastar</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>3.0.1</string>
  <key>CFBundleVersion</key>
  <string>301</string>
  <key>LSMinimumSystemVersion</key>
  <string>15.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSMicrophoneUsageDescription</key>
  <string>ویراستار برای تبدیل گفتار فارسی شما به متن به میکروفون نیاز دارد.</string>
  <key>NSSpeechRecognitionUsageDescription</key>
  <string>ویراستار برای دیکتهٔ زندهٔ فارسی از تشخیص گفتار سیستم استفاده می‌کند.</string>
  <key>NSServices</key>
  <array>
    <dict>
      <key>NSMenuItem</key>
      <dict>
        <key>default</key>
        <string>ویرایش با ویراستار</string>
      </dict>
      <key>NSMessage</key>
      <string>editWithVirastar</string>
      <key>NSPortName</key>
      <string>Virastar</string>
      <key>NSSendTypes</key>
      <array>
        <string>NSStringPboardType</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
PLIST

echo "==> Ad-hoc codesigning $OUT_APP ..."
codesign --force --deep --sign - "$OUT_APP"
codesign --verify --deep --strict --verbose "$OUT_APP"
"$OUT_APP/Contents/MacOS/VirastarMac" --verify-package
python3 "$ROOT/scripts/publish-mac-app.py" "$OUT_APP" "$FINAL"
echo "==> Done: $FINAL"
