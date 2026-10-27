"""Validate v3 format/source lineage; visual walking quality is a separate check."""
from pathlib import Path
import hashlib
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT/'assets/source/players/walter-sample-v3'
OUT = ROOT/'public/assets/review/walter-sample-v3'
sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
record = json.loads((SOURCE/'export-record.json').read_text())
provenance = json.loads((SOURCE/'provenance.json').read_text())
for path, expected in {**record['sources'], **provenance['legacyPreservation']}.items():
    assert sha(ROOT/path) == expected, path
for call in provenance['calls']:
    assert sha(SOURCE/call['output']) == call['outputSha256']
    assert sha(SOURCE/call['prompt']) == call['promptSha256']
    for path, expected in call['inputs'].items():
        assert sha(ROOT/path) == expected
for name, expected in record['outputs'].items():
    assert sha(OUT/name) == expected
assert sha(ROOT/record['paletteSource']) == record['paletteSha256']
assert (OUT/'idle.png').read_bytes() == (ROOT/record['idleSource']).read_bytes()
metadata = json.loads((OUT/'sprite.json').read_text())
assert sha(ROOT/record['previewMetadataCatalog']) == record['previewMetadataSha256']
catalog = json.loads((ROOT/record['previewMetadataCatalog']).read_text())
for version in ['v1', 'v2', 'v3']:
    assert catalog[version] == json.loads((ROOT/f'public/assets/review/walter-sample-{version}/sprite.json').read_text())
assert metadata == {'assetFormatVersion': 1, 'frameWidthPx': 48, 'frameHeightPx': 64,
                    'anchorPx': {'x': 24, 'y': 56}, 'directionRows': ['up', 'right', 'down', 'left'],
                    'sheets': {'idle': {'file': 'idle.png', 'columns': 1, 'rows': 4, 'frameDurationMs': None},
                               'walk': {'file': 'walk.png', 'columns': 6, 'rows': 4, 'frameDurationMs': 120}}}
results = {'metadata': metadata, 'loopDurationMs': 720, 'legacyHashesPreserved': len(provenance['legacyPreservation']), 'sheets': {}}
for name, size, columns in [('idle.png', (48, 256), 1), ('walk.png', (288, 256), 6)]:
    image = Image.open(OUT/name)
    assert image.mode == 'RGBA' and image.size == size and image.info['srgb'] == 0
    assert set(image.getchannel('A').getdata()) == {0, 255}
    assert len(image.getcolors()) <= 32
    frames = []
    for row in range(4):
        hashes = set()
        for col in range(columns):
            frame = image.crop((col*48, row*64, (col+1)*48, (row+1)*64))
            box = frame.getbbox()
            assert box and box[0] >= 2 and box[2] <= 46 and box[1] >= 6 and box[3] <= 60, box
            digest = hashlib.sha256(frame.tobytes()).hexdigest()
            hashes.add(digest)
            frames.append({'row': row, 'column': col, 'bounds': box, 'pixelSha256': digest})
            if name == 'walk.png':
                cell = record['rows'][row]['frames'][col]
                assert digest == cell['pixelSha256'] and box[1] == 9
        assert len(hashes) == columns, 'Duplicate source/export frame; this does not prove natural gait'
    results['sheets'][name] = {'size': size, 'colors': len(image.getcolors()), 'sRGB': True, 'alpha': 'binary transparent/opaque', 'frames': frames, 'sha256': sha(OUT/name)}
results['status'] = 'Pixel/metadata/lineage checks passed. Visual cadence, anatomy, arm phase and wrap are judged in the actual arena.'
(SOURCE/'export-checks.json').write_text(json.dumps(results, indent=2)+'\n')
print(json.dumps({'status': results['status'], 'loopDurationMs': 720, 'legacyHashesPreserved': results['legacyHashesPreserved'], 'outputs': record['outputs']}, indent=2))
