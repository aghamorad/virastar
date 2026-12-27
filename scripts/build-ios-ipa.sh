#!/usr/bin/env bash
# Produces an UNSIGNED candidate only. Signing with matching App Group capabilities
# for both targets and a device test are required before claiming keyboard sync works.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
VERSION=$(cd "$ROOT_DIR" && node -p "require('./package.json').version")
OUT_IPA="${1:-$PWD/Virastar-$VERSION-unsigned.ipa}"
OUT_IPA="$(cd "$(dirname "$OUT_IPA")" && pwd)/$(basename "$OUT_IPA")"
[[ ! -e "$OUT_IPA" && ! -L "$OUT_IPA" && "$OUT_IPA" == *.ipa ]] || { echo "Choose a new .ipa file"; exit 1; }
DERIVED_DIR=$(mktemp -d "${TMPDIR:-/tmp}/virastar-ios.XXXXXX")
trap 'rm -rf -- "$DERIVED_DIR"' EXIT
cd "$ROOT_DIR"
npm run typecheck
npm test
python3 tests/test_harness.py
python3 tests/mobile/test_native_contracts.py
python3 tests/mobile/test_ios_packaging.py
xcrun swiftc -parse-as-library native/ios/App/VirastarKeyboard/ReviewedSelection.swift tests/mobile/SelectionFixture.swift -o "$DERIVED_DIR/selection-fixture"
"$DERIVED_DIR/selection-fixture"
xcrun swiftc -parse-as-library native/ios/App/VirastarKeyboard/OfflinePersianNormalizer.swift tests/mobile/OfflineFixture.swift -o "$DERIVED_DIR/offline-fixture"
"$DERIVED_DIR/offline-fixture"
npm run build
(cd native && ./node_modules/.bin/cap sync ios)
python3 script/check_harness.py --require-native-assets ios
xcodebuild -project native/ios/App/App.xcodeproj -scheme App -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' -derivedDataPath "$DERIVED_DIR" -onlyUsePackageVersionsFromResolvedFile \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
app="$DERIVED_DIR/Build/Products/Release-iphoneos/App.app"
for bundle in "$app" "$app/PlugIns/VirastarKeyboard.appex"; do
  exe=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$bundle/Info.plist")
  lipo -verify_arch arm64 "$bundle/$exe"
done
python3 scripts/package-virastar-ios.py "$app" "$OUT_IPA" "$VERSION"
printf 'Unsigned candidate: %s\n' "$OUT_IPA"
