"""Offline publication boundary: deterministic zip, public allowlist, no clobber."""
import hashlib
from pathlib import Path
import importlib.util
import shutil
import tempfile
import unittest
from zipfile import ZipFile
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('pack',ROOT/'scripts'/'package-chrome.py')
pack=importlib.util.module_from_spec(spec); spec.loader.exec_module(pack)

class Package(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name).resolve()
        self.src=self.root/'extensions'/'chrome'
        shutil.copytree(ROOT/'extensions'/'chrome',self.src)
        (self.root/'shared').mkdir()
        shutil.copyfile(ROOT/'shared'/'modes.json',self.root/'shared'/'modes.json')
    def test_exact_members_and_reproducibility(self):
        (self.src/'unrelated-fixture.txt').write_text('not for export')
        a=pack.package(self.root,self.root/'a.zip'); b=pack.package(self.root,self.root/'b.zip')
        self.assertEqual(hashlib.sha256(a.read_bytes()).digest(),hashlib.sha256(b.read_bytes()).digest())
        with ZipFile(a) as z: self.assertEqual(tuple(z.namelist()),pack.FILES)
        with self.assertRaises(ValueError): pack.package(self.root,a)
    def test_refuses_redirect_or_catalog_drift(self):
        f=self.src/'modes.json';f.write_text('[]')
        with self.assertRaises(ValueError): pack.package(self.root,self.root/'mismatch.zip')
        f.unlink();f.symlink_to(self.root/'shared'/'modes.json')
        with self.assertRaises(ValueError): pack.package(self.root,self.root/'redirect.zip')
if __name__=='__main__': unittest.main()
