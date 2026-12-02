#!/usr/bin/env bash
set -euo pipefail

# Build an unsigned ARM64 iOS .ipa (containing Virastar.app + VirastarKeyboard.appex)
# ready for sideloading via AltStore, SideStore, Sideloadly, ESign, or TrollStore.
#
# Usage:
#   ./scripts/build-ios-ipa.sh [output_ipa_path]
# Default output: /tmp/virastar.ipa

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_IPA="${1:-/tmp/virastar.ipa}"
DERIVED_DIR="/tmp/virastar-ios-derived"
STAGE_DIR="/tmp/virastar-ipa-stage"

echo "==> 1/4 Building web static export..."
cd "$ROOT_DIR"
npm run build

echo "==> 2/4 Syncing web bundle into Capacitor iOS project..."
cd "$ROOT_DIR/native"
npx cap sync ios

echo "==> 3/4 Compiling unsigned ARM64 iOS Release + VirastarKeyboard.appex..."
cd "$ROOT_DIR/native/ios/App"
xcodebuild \
  -project App.xcodeproj \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath "$DERIVED_DIR" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  AD_HOC_CODE_SIGNING_ALLOWED=YES \
  build

APP_PATH="$DERIVED_DIR/Build/Products/Release-iphoneos/App.app"
test -d "$APP_PATH"
test -d "$APP_PATH/PlugIns/VirastarKeyboard.appex"

echo "==> 4/4 Packaging $OUT_IPA..."
rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR/Payload"
cp -R "$APP_PATH" "$STAGE_DIR/Payload/Virastar.app"
(cd "$STAGE_DIR" && zip -qry "$OUT_IPA" Payload)

ls -lh "$OUT_IPA"
echo "Done! Sideload $OUT_IPA with AltStore, SideStore, Sideloadly, or TrollStore."
