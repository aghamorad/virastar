"""Offline release/source integration guards. Pure runtime fixtures sit alongside this file."""
from pathlib import Path
import unittest, plistlib
from xml.etree import ElementTree as ET
r=Path(__file__).resolve().parents[2]
# Resolve the exact product source, never an SDK/dependency/build-tree namesake.
SOURCES = {'file_paths.xml': 'android/app/src/main/res/xml/file_paths.xml', 'project.pbxproj': 'ios/App/App.xcodeproj/project.pbxproj', 'App.entitlements': 'ios/App/App/App.entitlements', 'VirastarKeyboard.entitlements': 'ios/App/VirastarKeyboard/VirastarKeyboard.entitlements', 'AndroidManifest.xml': 'android/app/src/main/AndroidManifest.xml', 'KeyboardViewController.swift': 'ios/App/VirastarKeyboard/KeyboardViewController.swift', 'VirastarKeyboardService.java': 'android/app/src/main/java/com/aghamorad/virastar/VirastarKeyboardService.java', 'VirastarUpdaterPlugin.java': 'android/app/src/main/java/com/aghamorad/virastar/VirastarUpdaterPlugin.java', 'VirastarSpeechPlugin.swift': 'ios/App/App/VirastarSpeechPlugin.swift', 'VirastarSpeechPlugin.java': 'android/app/src/main/java/com/aghamorad/virastar/VirastarSpeechPlugin.java'}
def read(n): return (r/"native"/SOURCES[n]).read_text()
class MobileContracts(unittest.TestCase):
 def test_provider_is_private_to_update_artifacts(self):
  root=ET.fromstring(read("file_paths.xml"));self.assertEqual([(n.tag,n.get('path')) for n in root],[('cache-path','updates/')])
 def test_release_does_not_publish_debug_or_overwrite(self):
  s=(r/'.github/workflows/android-build.yml').read_text();self.assertNotIn('--clobber',s);self.assertIn('apksigner verify',s);self.assertIn('assembleRelease',s)
 def test_ios_packager_not_updating_zip_in_place(self):
  s=(r/'scripts/build-ios-ipa.sh').read_text();self.assertNotIn('zip -qry "$OUT_IPA"',s);self.assertNotIn('rm -rf "$STAGE_DIR"',s)
 def test_ios_shared_storage_wired_on_both_targets(self):
  p=read('project.pbxproj');self.assertEqual(p.count('CODE_SIGN_ENTITLEMENTS'),4)
  for n in ('App.entitlements','VirastarKeyboard.entitlements'):
   self.assertEqual(plistlib.loads(read(n).encode())['com.apple.security.application-groups'],['group.com.aghamorad.virastar'])
 def test_extension_version_not_frozen(self):
  p=plistlib.loads((r/'native/ios/App/VirastarKeyboard/Info.plist').read_bytes());self.assertEqual(p['CFBundleShortVersionString'],'$(MARKETING_VERSION)');self.assertEqual(p['CFBundleVersion'],'$(CURRENT_PROJECT_VERSION)')
 def test_android_does_not_back_up_keyboard_secrets(self):self.assertIn('android:allowBackup="false"',read('AndroidManifest.xml'))
 def test_ios_mutations_bound_to_reviewed_selection(self):
  s=read('KeyboardViewController.swift');self.assertIn('documentIdentifier',s);self.assertIn('selectedText',s);self.assertNotIn('0..<original.count',s)
 def test_android_mutations_bound_to_reviewed_selection(self):
  s=read('VirastarKeyboardService.java');self.assertIn('getExtractedText',s);self.assertIn('onFinishInput',s);self.assertNotIn('deleteSurroundingText(lastReplacedLength',s)
 def test_no_optional_android_checksum_or_shared_install_file(self):
  s=read('VirastarUpdaterPlugin.java');self.assertNotIn('setInstanceFollowRedirects(true)',s);self.assertNotIn('"virastar-update.apk"',s);self.assertIn('getPackageArchiveInfo',s)
 def test_speech_stop_cancels_pending_authorizations(self):
  self.assertIn('generation',read('VirastarSpeechPlugin.swift'));self.assertIn('generation',read('VirastarSpeechPlugin.java'))
if __name__=='__main__':unittest.main()
