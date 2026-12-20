#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PKG="$ROOT/native/macos/VirastarMac"
OUT_APP="$ROOT/dist/Virastar.app"

echo "==> Running Swift unit tests..."
(cd "$PKG" && swift test)

echo "==> Building VirastarMac (Release)..."
(cd "$PKG" && swift build -c release)

BIN="$PKG/.build/release/VirastarMac"
BUNDLE_RES="$PKG/.build/release/VirastarMac_VirastarMac.bundle"

echo "==> Assembling $OUT_APP ..."
rm -rf "$OUT_APP"
mkdir -p "$OUT_APP/Contents/MacOS" "$OUT_APP/Contents/Resources"
cp "$BIN" "$OUT_APP/Contents/MacOS/VirastarMac"
chmod +x "$OUT_APP/Contents/MacOS/VirastarMac"

if [ -d "$BUNDLE_RES" ]; then
  cp -R "$BUNDLE_RES" "$OUT_APP/Contents/Resources/"
fi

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
  <string>3.0.0</string>
  <key>CFBundleVersion</key>
  <string>300</string>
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
codesign --verify --verbose "$OUT_APP"
echo "==> Done: $OUT_APP"
