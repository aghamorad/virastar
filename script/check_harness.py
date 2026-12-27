#!/usr/bin/env python3
"""Virastar mobile compliance & zero-scroll drift guard (stdlib only)."""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import plistlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ERRORS: list[str] = []


def check(cond: bool, msg: str) -> None:
    if cond:
        print(f"PASS  {msg}")
    else:
        print(f"FAIL  {msg}")
        ERRORS.append(msg)


GENERATED_CAPACITOR_FILES = frozenset({"cordova.js", "cordova_plugins.js"})


def _inventory(root: pathlib.Path) -> set[str]:
    if root.is_symlink() or not root.is_dir():
        raise ValueError(f"missing or linked asset root: {root.name}")
    result = set()
    for directory, dirs, files in os.walk(root, followlinks=False):
        for name in dirs + files:
            path = pathlib.Path(directory) / name
            if path.is_symlink():
                raise ValueError(f"linked asset: {path.name}")
            if name in files:
                if not path.is_file():
                    raise ValueError(f"not a regular asset: {path.name}")
                result.add(path.relative_to(root).as_posix())
    return result


def staged_errors(source: pathlib.Path, destination: pathlib.Path) -> list[str]:
    """An independently checked staged tree, not mere presence of index.html."""
    try:
        expected, actual = _inventory(source), _inventory(destination)
        if 'index.html' not in expected or not (source/'index.html').stat().st_size:
            return ["source export has no nonempty index.html"]
        errors = []
        missing = expected - actual
        extra = actual - expected - GENERATED_CAPACITOR_FILES
        if missing: errors.append(f"missing staged files: {sorted(missing)[:5]}")
        if extra: errors.append(f"unexpected staged files: {sorted(extra)[:5]}")
        mismatch = []
        for name in sorted(expected & actual):
            with (source/name).open('rb') as a, (destination/name).open('rb') as b:
                while True:
                    x,y=a.read(1048576),b.read(1048576)
                    if x != y:
                        mismatch.append(name);break
                    if not x:break
        if mismatch:errors.append(f"staged byte drift: {mismatch[:5]}")
        return errors
    except (OSError,ValueError) as exc:
        return [str(exc)]


def main() -> int:
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--require-native-assets', choices=('android','ios','both'), help='compare actual synced assets against exact out/; required before native package')
    args=parser.parse_args()
    def load_json(path):
        return json.loads((ROOT/path).read_text(encoding="utf-8"))
    web = load_json("package.json")["version"]
    check(bool(re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", web)), "Stable web/mobile version")
    feed = load_json("public/version.json")
    check(feed == {"version":web,"tag":"v"+web,"releaseUrl":"https://github.com/aghamorad/virastar/releases/tag/v"+web}, "Web update feed matches web package")
    for prefix in ("", "native/"):
        pkg = load_json(prefix+"package.json")
        lock = load_json(prefix+"package-lock.json")
        check(pkg["version"] == web == lock["version"] == lock["packages"][""]["version"], f"{prefix or 'web/'} package and lock version agree")
    android_build = (ROOT/"native/android/app/build.gradle").read_text()
    android_ver = re.search(r'versionName\s+"([^"]+)"',android_build)
    android_code = re.search(r'versionCode\s+(\d+)',android_build)
    ios_project = (ROOT/"native/ios/App/App.xcodeproj/project.pbxproj").read_text()
    ios_versions = set(re.findall(r'MARKETING_VERSION\s*=\s*([^;]+);',ios_project))
    ios_codes = set(re.findall(r'CURRENT_PROJECT_VERSION\s*=\s*(\d+);',ios_project))
    check(bool(android_ver and android_ver[1]==web and ios_versions=={web}), "Web and mobile marketing versions agree")
    check(bool(android_code and ios_codes=={android_code[1]}), "iOS and Android build codes agree")
    keyboard = plistlib.loads((ROOT/"native/ios/App/VirastarKeyboard/Info.plist").read_bytes())
    check(keyboard.get("CFBundleShortVersionString") in (web,"$(MARKETING_VERSION)") and bool(android_code and keyboard.get("CFBundleVersion") in (android_code[1],"$(CURRENT_PROJECT_VERSION)")), "iOS keyboard version matches host")
    mac_update = (ROOT/"native/macos/VirastarMac/Sources/VirastarMac/SelfUpdater.swift").read_text()
    mac_build = (ROOT/"scripts/build-macos-app.sh").read_text()
    mac_version = re.search(r'currentVersion\s*=\s*"([^"]+)"',mac_update)
    plist_version = re.search(r'<key>CFBundleShortVersionString</key>\s*<string>([^<]+)</string>',mac_build)
    check(bool(mac_version and plist_version and mac_version[1]==plist_version[1]), "Independent macOS updater and bundle version agree")
    extension_version=load_json("extensions/chrome/manifest.json")["version"]
    check(bool(re.fullmatch(r"\d+\.\d+\.\d+",extension_version)),"Extension has its independent stable version")

    modes = load_json("shared/modes.json")
    check(modes == load_json("native/macos/VirastarMac/Sources/VirastarMac/Resources/modes.json") == load_json("extensions/chrome/modes.json"), "Exact canonical 13-mode data in web, macOS and extension")
    check(load_json("shared/models.json") == load_json("native/macos/VirastarMac/Sources/VirastarMac/Resources/models.json"), "Local model catalog agrees between web and macOS")

    shell = (ROOT / "components/ScreenShell.tsx").read_text(encoding="utf-8")
    check("h-dvh overflow-hidden" in shell, "ScreenShell.tsx locks mobile to h-dvh overflow-hidden")
    check("overscroll-none" in shell, "ScreenShell.tsx sets overscroll-none on mobile shell")

    plist_path = ROOT / "native/ios/App/App/Info.plist"
    plist = plistlib.loads(plist_path.read_bytes())
    check(plist.get("ITSAppUsesNonExemptEncryption") is False, "iOS Info.plist sets ITSAppUsesNonExemptEncryption=false")
    caps = plist.get("UIRequiredDeviceCapabilities", [])
    check("armv7" not in caps and "arm64" in caps, "iOS Info.plist targets arm64 (no deprecated armv7)")

    pm_path = ROOT / "native/ios/App/App/PrivacyInfo.xcprivacy"
    check(pm_path.is_file(), "iOS PrivacyInfo.xcprivacy exists")
    pbx = (ROOT / "native/ios/App/App.xcodeproj/project.pbxproj").read_text(encoding="utf-8")
    check("PrivacyInfo.xcprivacy in Resources" in pbx, "PrivacyInfo.xcprivacy is bundled in Xcode Resources phase")

    vars_gradle = (ROOT / "native/android/variables.gradle").read_text(encoding="utf-8")
    m = re.search(r"targetSdkVersion\s*=\s*(\d+)", vars_gradle)
    check(bool(m and int(m.group(1)) >= 36), f"Android targetSdkVersion ({m.group(1) if m else '?'}) >= 36")

    ios_pub = ROOT / "native/ios/App/App/public/index.html"
    android_pub = ROOT / "native/android/app/src/main/assets/public/index.html"
    if args.require_native_assets:
        targets = {"android":android_pub.parent,"ios":ios_pub.parent}
        selected = targets if args.require_native_assets=="both" else {args.require_native_assets:targets[args.require_native_assets]}
        for name,target in selected.items():
            errors = staged_errors(ROOT/"out",target)
            check(not errors, f"{name} Capacitor assets match exported bytes" + (": "+"; ".join(errors) if errors else ""))
    else:
        print("NOT RUN  actual staged mobile assets (run --require-native-assets after cap sync)")

    mac_upd = (ROOT / "native/macos/VirastarMac/Sources/VirastarMac/SelfUpdater.swift").read_text(encoding="utf-8")
    check("officialReleaseURL" in mac_upd and "NSWorkspace.shared.open" in mac_upd,
          "VirastarMac uses explicit official release handoff; actual behavior requires native regression tests")
    android_wf = (ROOT / ".github/workflows/android-build.yml").read_text(encoding="utf-8")
    check("SHA256SUMS.txt" in android_wf, "android-build.yml publishes SHA256SUMS.txt")

    print(f"\nVirastar mobile harness: {len(ERRORS)} failure(s).")
    return 1 if ERRORS else 0


if __name__ == "__main__":
    raise SystemExit(main())
