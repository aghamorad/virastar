from pathlib import Path
import tempfile,unittest,plistlib,zipfile,runpy
package=runpy.run_path(str(Path(__file__).resolve().parents[2]/'scripts/package-virastar-ios.py'))['package']
class PackagingFixtures(unittest.TestCase):
 def setUp(self):
  self.t=tempfile.TemporaryDirectory();self.addCleanup(self.t.cleanup)
  self.root=Path(self.t.name);self.app=self.root/'App.app';self.ext=self.app/'PlugIns/VirastarKeyboard.appex';self.out=self.root/'build.ipa'
  for b,name in ((self.app,'com.aghamorad.virastar'),(self.ext,'com.aghamorad.virastar.keyboard')):
   b.mkdir(parents=True,exist_ok=True)
   (b/'Info.plist').write_bytes(plistlib.dumps(dict(CFBundleIdentifier=name,CFBundleExecutable='app',CFBundleVersion='5',CFBundleShortVersionString='2.0.3',CFBundleSupportedPlatforms=['iPhoneOS'])))
   (b/'app').write_bytes(b'test fixture');(b/'app').chmod(0o700)
  (self.app/'public').mkdir();(self.app/'public/index.html').write_bytes(b'synthetic')
 def build(self):package(self.app,self.out,'2.0.3')
 def test_fresh_valid_archive(self):
  self.build()
  with zipfile.ZipFile(self.out) as z:self.assertEqual(z.read('Payload/Virastar.app/public/index.html'),b'synthetic');self.assertIsNone(z.testzip())
 def test_previous_ipa_untouched(self):
  self.out.write_bytes(b'old release')
  with self.assertRaises(ValueError):self.build()
  self.assertEqual(self.out.read_bytes(),b'old release')
 def test_version_disagreement_stops_output(self):
  p=self.ext/'Info.plist';i=plistlib.loads(p.read_bytes());i['CFBundleVersion']='4';p.write_bytes(plistlib.dumps(i))
  with self.assertRaises(ValueError):self.build()
  self.assertFalse(self.out.exists())
 def test_redirected_member_stops_output(self):
  outside=self.root/'other-file';outside.write_bytes(b'fixture');(self.app/'unexpected').symlink_to(outside)
  with self.assertRaises(ValueError):self.build()
  self.assertFalse(self.out.exists())
 def test_no_web_bundle_fails(self):
  (self.app/'public/index.html').unlink()
  with self.assertRaises(ValueError):self.build()
  self.assertFalse(self.out.exists())
 def test_real_extension_required(self):
  (self.ext/'app').unlink()
  with self.assertRaises(ValueError):self.build()
  self.assertFalse(self.out.exists())
if __name__=='__main__':unittest.main()
