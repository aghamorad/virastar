#!/usr/bin/env python3
"""Package one validated unsigned iPhone app; never update an earlier IPA in place."""
import os, plistlib, stat, sys, tempfile, zipfile
from pathlib import Path
def package(app, output, version):
    app,output=Path(app),Path(output).absolute()
    if not output.name.lower().endswith('.ipa') or os.path.lexists(output): raise ValueError('Choose a new .ipa filename; existing artifacts are not replaced')
    if not app.is_dir() or app.is_symlink(): raise ValueError('Missing app')
    if list((app/'PlugIns').iterdir()) != [app/'PlugIns/VirastarKeyboard.appex']: raise ValueError('Unexpected extension set')
    build=None
    for bundle,identifier in ((app,'com.aghamorad.virastar'),(app/'PlugIns/VirastarKeyboard.appex','com.aghamorad.virastar.keyboard')):
        info=plistlib.loads((bundle/'Info.plist').read_bytes()); exe=info['CFBundleExecutable']
        if not isinstance(exe,str) or not exe or Path(exe).name!=exe or not (bundle/exe).is_file() or not (bundle/exe).stat().st_mode & 0o111: raise ValueError('Missing executable')
        if info['CFBundleIdentifier']!=identifier or info['CFBundleShortVersionString']!=version or 'iPhoneOS' not in info.get('CFBundleSupportedPlatforms',[]): raise ValueError('Unexpected product, version, or platform')
        b=info['CFBundleVersion']
        if not str(b).isdigit() or build not in (None,b): raise ValueError('Build mismatch')
        build=b
    if not (app/'public/index.html').is_file():raise ValueError('Missing web application')
    with tempfile.TemporaryDirectory(dir=output.parent,prefix='.virastar-ipa-') as tmp:
        staged=Path(tmp)/'new.ipa'
        with zipfile.ZipFile(staged,'x',zipfile.ZIP_DEFLATED) as z:
            for p in sorted(app.rglob('*')):
                if p.is_symlink():raise ValueError('Symlinks not allowed in iPhone app payload')
                if p.is_dir():continue
                if not stat.S_ISREG(p.stat().st_mode):raise ValueError('Unexpected bundle member')
                z.write(p,'Payload/Virastar.app/'+p.relative_to(app).as_posix())
        with zipfile.ZipFile(staged) as z:
            if z.testzip() is not None:raise ValueError('ZIP CRC check failed')
        os.link(staged, output)  # Atomic no-replace even if two builds choose the same output.
if __name__=='__main__':package(*sys.argv[1:])
