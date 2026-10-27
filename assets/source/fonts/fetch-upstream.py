#!/usr/bin/env python3
"""Verify all staged pinned downloads; never replace reviewed originals/manifest."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import io
import json
import subprocess
import zipfile
from preparation_common import (
    ROOT, copy_manifest, publish_new_directory, require, reviewed_manifest, validate_files,
)


def fetch(url):
    return subprocess.check_output(['curl', '--fail', '--location', '--silent', '--show-error', url])


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path,
                        help='optional NEW directory outside this worktree for verified downloads')
    args = parser.parse_args(argv)
    expected = reviewed_manifest('upstream-manifest.json')  # Required, complete reviewed pin.
    dseg = expected['dseg']
    # Verify bytes before opening the ZIP, extracting entries or publishing anything.
    archive = fetch(dseg['archive_url'])
    require(len(archive) == dseg['archive_bytes'] and
            sha256(archive).hexdigest() == dseg['archive_sha256'],
            'DSEG archive byte/hash mismatch; not opened or extracted')
    with TemporaryDirectory(prefix='bombing-bad-font-fetch-') as temporary:
        stage = Path(temporary)
        with zipfile.ZipFile(io.BytesIO(archive)) as zipdata:
            for entry in expected['files']:
                if '#' in entry['url']:
                    url, member = entry['url'].split('#', 1)
                    require(url == dseg['archive_url'], 'Unexpected archive source')
                    raw = zipdata.read(member)
                else:
                    raw = fetch(entry['url'])
                target = stage / entry['path']
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(raw)
        actual_paths = {str(p.relative_to(stage)) for p in stage.rglob('*') if p.is_file()}
        require(actual_paths == {entry['path'] for entry in expected['files']},
                'Incomplete or unexpected staged input set')
        validate_files(stage, expected['files'])
        copy_manifest(stage, 'upstream-manifest.json')
        publish_new_directory(stage, args.output_dir)
    report = {'status': 'PASS', 'verified_original_files': len(expected['files']),
              'archive_sha256': dseg['archive_sha256'], 'reviewed_originals_unchanged': True}
    print(json.dumps(report, indent=2))
    return report


if __name__ == '__main__':
    main()
