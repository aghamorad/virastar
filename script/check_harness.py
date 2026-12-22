#!/usr/bin/env python3
"""Virastar mobile compliance & zero-scroll drift guard (stdlib only)."""
from __future__ import annotations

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


def main() -> int:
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
    check(ios_pub.is_file() and android_pub.is_file(), "Capacitor iOS/Android public/index.html exist")

    mac_upd = (ROOT / "native/macos/VirastarMac/Sources/VirastarMac/SelfUpdater.swift").read_text(encoding="utf-8")
    check("isAllowedUpdateURL" in mac_upd and "parseExpectedSHA256" in mac_upd and 'mv "$1" "$2"' in mac_upd,
          "VirastarMac SelfUpdater enforces fail-closed SHA-256, HTTPS host check & safe argv")
    android_wf = (ROOT / ".github/workflows/android-build.yml").read_text(encoding="utf-8")
    check("SHA256SUMS.txt" in android_wf, "android-build.yml publishes SHA256SUMS.txt")

    print(f"\nVirastar mobile harness: {len(ERRORS)} failure(s).")
    return 1 if ERRORS else 0


if __name__ == "__main__":
    raise SystemExit(main())
