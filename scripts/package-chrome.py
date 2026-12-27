#!/usr/bin/env python3
"""Build a deterministic unpacked-extension ZIP using only reviewed public inputs."""
import argparse
import json
import os
from pathlib import Path
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
FILES = ("background.js", "manifest.json", "modes.json", "popup.html", "popup.js")

def package(root, output):
    source = root / "extensions" / "chrome"
    # Reject redirected sources: the allowlist names the checked-in bytes, not
    # whatever file a symlink happens to point at on a developer's machine.
    if source.resolve() != source or any((source / n).is_symlink() or not (source / n).is_file() for n in FILES):
        raise ValueError("extension sources must be ordinary files")
    assets = {n: (source/n).read_bytes() for n in FILES}
    if assets["modes.json"] != (root/"shared"/"modes.json").read_bytes():
        raise ValueError("extension modes differ from the canonical catalog")
    manifest = json.loads(assets["manifest.json"])
    if manifest["permissions"] != ["contextMenus","storage"] or manifest["host_permissions"] != ["https://virastar-edit.kharkhan.workers.dev/*"]:
        raise ValueError("review the changed extension permissions before packaging")
    output = output.absolute()
    if output.suffix != ".zip" or output.exists() or output.is_symlink():
        raise ValueError("choose a new .zip file")
    output.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.NamedTemporaryFile(dir=output.parent,suffix=".tmp") as tmp:
        with ZipFile(tmp,"w") as archive:
            for n,data in assets.items():
                member=ZipInfo(n, date_time=(1980,1,1,0,0,0))
                member.compress_type=ZIP_DEFLATED
                member.external_attr=0o100644 << 16
                archive.writestr(member,data)
        tmp.flush()
        with ZipFile(tmp.name) as archive:
            if tuple(archive.namelist()) != FILES or archive.testzip() is not None:
                raise ValueError("output verification failed")
        os.link(tmp.name,output)  # Atomic no-replace.
    return output

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    print(package(ROOT,parser.parse_args().output))
