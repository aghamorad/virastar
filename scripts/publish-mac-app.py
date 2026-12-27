#!/usr/bin/env python3
"""Publish a reviewed local candidate without ever replacing another app."""
import ctypes
import os
from pathlib import Path
import sys

def publish(staged: Path, destination: Path) -> None:
    if sys.platform != 'darwin':
        raise ValueError('native exclusive publication requires macOS')
    if staged.is_symlink() or not staged.is_dir() or staged.suffix != '.app' or destination.suffix != '.app':
        raise ValueError('expected ordinary staged app and fresh app destination')
    # renamex_np(RENAME_EXCL) atomically fails if the destination appeared
    # after review. Stage and output are on the same filesystem.
    libc = ctypes.CDLL(None, use_errno=True)
    rename = libc.renamex_np
    rename.argtypes = (ctypes.c_char_p, ctypes.c_char_p, ctypes.c_uint)
    rename.restype = ctypes.c_int
    if rename(os.fsencode(staged), os.fsencode(destination), 0x4):
        e = ctypes.get_errno()
        raise OSError(e, os.strerror(e), str(destination))

if __name__ == '__main__':
    publish(Path(sys.argv[1]), Path(sys.argv[2]))
