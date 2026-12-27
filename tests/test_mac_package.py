import importlib.util
import pathlib
import sys
import tempfile
import unittest
s=importlib.util.spec_from_file_location('publish',pathlib.Path(__file__).resolve().parents[1]/'scripts/publish-mac-app.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
@unittest.skipUnless(sys.platform=='darwin','exclusive rename is a macOS packaging command')
class PublishTests(unittest.TestCase):
 def setUp(self):
  self.t=tempfile.TemporaryDirectory();self.addCleanup(self.t.cleanup);self.p=pathlib.Path(self.t.name);self.a=self.p/'candidate.app';self.b=self.p/'final.app';self.a.mkdir();(self.a/'marker').write_text('candidate')
 def test_new(self):
  m.publish(self.a,self.b);self.assertEqual((self.b/'marker').read_text(),'candidate');self.assertFalse(self.a.exists())
 def test_previous_candidate_untouched(self):
  self.b.mkdir();(self.b/'marker').write_text('old')
  with self.assertRaises(OSError):m.publish(self.a,self.b)
  self.assertEqual((self.b/'marker').read_text(),'old');self.assertTrue(self.a.exists())
 def test_symlink_collision(self):
  other=self.p/'other';other.mkdir();self.b.symlink_to(other,target_is_directory=True)
  with self.assertRaises(OSError):m.publish(self.a,self.b)
  self.assertTrue(self.b.is_symlink());self.assertEqual(list(other.iterdir()),[])
if __name__=='__main__':unittest.main()
