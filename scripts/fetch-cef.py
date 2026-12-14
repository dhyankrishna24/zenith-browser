#!/usr/bin/env python3
"""Fetch and extract the latest CEF minimal distribution from Spotify CDN."""

import hashlib
import json
import os
import pathlib
import shutil
import sys
import tarfile
import urllib.request

INDEX_URL = "https://cef-builds.spotifycdn.com/index.json"
CDN_BASE = "https://cef-builds.spotifycdn.com/"


def sha1_file(path: pathlib.Path) -> str:
    h = hashlib.sha1()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: fetch-cef.py <linux64|win64|macosarm64|macosx64> <out_dir>")
        return 1

    platform = sys.argv[1]
    out_dir = pathlib.Path(sys.argv[2]).resolve()

    if (out_dir / "cmake" / "FindCEF.cmake").exists():
        print(f"CEF already cached at {out_dir}")
        return 0

    print(f"Fetching CEF index for {platform}...")
    with urllib.request.urlopen(INDEX_URL, timeout=60) as resp:
        index = json.loads(resp.read().decode("utf-8"))

    versions = index.get(platform, {}).get("versions", [])
    if not versions:
        raise RuntimeError(f"No CEF builds found for platform '{platform}'")

    chosen = next(
        (v for v in versions if v.get("channel") == "stable"),
        versions[0],
    )
    minimal = next(
        (f for f in chosen.get("files", []) if f.get("type") == "minimal"),
        None,
    )
    if not minimal:
        raise RuntimeError(f"No minimal CEF archive found in {chosen.get('cef_version')}")

    archive_name = minimal["name"]
    expected_sha1 = minimal["sha1"]
    url = CDN_BASE + archive_name

    tmp_archive = out_dir.parent / archive_name
    out_dir.parent.mkdir(parents=True, exist_ok=True)

    print(f"Downloading {url}...")
    urllib.request.urlretrieve(url, tmp_archive)

    actual_sha1 = sha1_file(tmp_archive)
    if actual_sha1.lower() != expected_sha1.lower():
        raise RuntimeError(
            f"SHA1 mismatch for {archive_name}: expected {expected_sha1}, got {actual_sha1}"
        )

    extract_tmp = out_dir.parent / f"_cef_extract_{platform}"
    if extract_tmp.exists():
        shutil.rmtree(extract_tmp)
    extract_tmp.mkdir(parents=True, exist_ok=True)

    print(f"Extracting {archive_name}...")
    with tarfile.open(tmp_archive, "r:bz2") as tar:
        tar.extractall(extract_tmp)

    subdirs = [p for p in extract_tmp.iterdir() if p.is_dir()]
    if len(subdirs) != 1:
        raise RuntimeError(f"Unexpected CEF archive layout in {extract_tmp}")

    if out_dir.exists():
        shutil.rmtree(out_dir)
    shutil.move(str(subdirs[0]), str(out_dir))
    shutil.rmtree(extract_tmp, ignore_errors=True)
    tmp_archive.unlink(missing_ok=True)

    print(f"CEF {chosen.get('cef_version')} ready at {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
