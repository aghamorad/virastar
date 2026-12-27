import importlib.util
import tempfile
import unittest
from pathlib import Path

spec=importlib.util.spec_from_file_location('virastar_harness',Path(__file__).resolve().parents[1]/'script/check_harness.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)

class StagedAssets(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.source=Path(self.tmp.name)/'out';self.dest=Path(self.tmp.name)/'staged'
        self.source.mkdir();self.dest.mkdir()
        for p in (self.source,self.dest):
            (p/'index.html').write_bytes(b'<html>correct</html>')
            (p/'version.json').write_bytes(b'{"version":"2.0.3"}')
    def test_exact_bytes_and_generated_allowlist(self):
        (self.dest/'cordova.js').write_bytes(b'')
        (self.dest/'cordova_plugins.js').write_bytes(b'')
        self.assertEqual(h.staged_errors(self.source,self.dest),[])
    def test_same_size_corruption(self):
        (self.dest/'index.html').write_bytes(b'<html>corrupt</html>')
        self.assertTrue(h.staged_errors(self.source,self.dest))
    def test_missing_and_unexpected_file(self):
        (self.dest/'version.json').unlink();(self.dest/'notes.txt').write_text('private fixture')
        self.assertTrue(h.staged_errors(self.source,self.dest))
    def test_symlink_not_accepted(self):
        (self.dest/'index.html').unlink();(self.dest/'index.html').symlink_to(self.source/'index.html')
        self.assertTrue(h.staged_errors(self.source,self.dest))
    def test_missing_target_and_empty_input_not_green(self):
        self.assertTrue(h.staged_errors(self.source,self.dest/'missing'))
        self.assertTrue(h.staged_errors(self.dest/'missing',self.dest))
if __name__=='__main__':unittest.main()
