"""Reviewed font expectations and verification-only staging helpers."""
from hashlib import sha256
from pathlib import Path
from shutil import copyfile, copytree
import json

ROOT = Path(__file__).resolve().parents[3]
BASE = ROOT / 'assets/source/fonts'
MANIFEST_DIGESTS = {
    'upstream-manifest.json': 'fbb34ca7be7636597bb1f6583d54b11c64dfb62d0329e8346a87941afd59f2fb',
    'runtime-manifest.json': '15c513d10c7654214df28b2ccb6f4c70c4e84ae5384d387ff1d7a93ed9082495',
}
LICENSES = [
    ('noto-sans', 'OFL.txt'), ('noto-sans-arabic', 'OFL.txt'),
    ('black-ops-one', 'OFL.txt'), ('dseg7-classic', 'DSEG-LICENSE.txt'),
]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def reviewed_manifest(name):
    path = BASE / name
    raw = path.read_bytes()
    require(sha256(raw).hexdigest() == MANIFEST_DIGESTS[name],
            f'Reviewed expectation changed or incomplete: {name}; stop for explicit review')
    return json.loads(raw)


def validate_files(root, entries):
    paths = [entry['path'] for entry in entries]
    require(len(paths) == len(set(paths)), 'Duplicate expected paths')
    for entry in entries:
        path = root / entry['path']
        raw = path.read_bytes()
        require(len(raw) == entry['bytes'] and sha256(raw).hexdigest() == entry['sha256'],
                f'Byte/hash mismatch: {entry["path"]}')


def publish_new_directory(stage, destination):
    """Export only to a new external directory after every check has succeeded."""
    if destination is None:
        return
    destination = Path(destination).resolve()
    require(not destination.exists(), f'Output already exists: {destination}')
    require(destination != ROOT and ROOT not in destination.parents,
            'Output must be outside this reviewed worktree')
    # copytree refuses an existing target. Failure does not touch the reviewed set.
    copytree(stage, destination)


def copy_manifest(stage, name):
    target = stage / 'assets/source/fonts' / name
    target.parent.mkdir(parents=True, exist_ok=True)
    copyfile(BASE / name, target)
