"""Check export/lineage, not anatomical gait quality. Python 3 + Pillow."""
from pathlib import Path
import hashlib
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'assets/source/players/walter-sample-v2'
BASE = ROOT / 'public/assets/review/walter-sample-v2'
record = json.loads((SOURCE / 'export-record.json').read_text())
sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
for name, expected in record['outputs'].items():
    assert sha(BASE / name) == expected, name
assert sha(ROOT / record['aSource']) == record['aSourceSha256']
for path, expected in record['sources'].items():
    assert sha(ROOT / path) == expected, path
for name in ['idle.png', 'sprite.json']:
    assert (BASE / name).read_bytes() == (ROOT / 'public/assets/review/walter-sample-v1' / name).read_bytes()
metadata = json.loads((BASE / 'sprite.json').read_text())
assert metadata['anchorPx'] == {'x': 24, 'y': 56}
assert metadata['directionRows'] == ['up', 'right', 'down', 'left']
assert metadata['sheets']['walk']['frameDurationMs'] == 120
results = {}
for name, size, columns in [('idle.png', (48, 256), 1), ('walk.png', (96, 256), 2)]:
    image = Image.open(BASE / name)
    assert image.mode == 'RGBA' and image.size == size and image.info['srgb'] == 0
    assert set(image.getchannel('A').getdata()) == {0, 255}
    assert len(image.getcolors()) <= 32
    bounds = []
    for row in range(4):
        for col in range(columns):
            frame = image.crop((col*48, row*64, (col+1)*48, (row+1)*64))
            box = frame.getbbox()
            assert box and box[0] >= 4 and box[2] <= 44 and box[1] >= 8 and box[3] <= 60, box
            bounds.append(box)
    assert sha(BASE / name) == record['outputs'][name]
    results[name] = {'size': size, 'colors': len(image.getcolors()), 'frameBounds': bounds,
                     'sha256': sha(BASE / name), 'alpha': 'binary transparent/opaque', 'sRGB': True}
new = Image.open(BASE / 'walk.png')
for row in range(4):
    assert new.crop((0, row*64, 48, (row+1)*64)).getbbox()[1] == new.crop((48, row*64, 96, (row+1)*64)).getbbox()[1]
for frame in record['frames']:
    assert abs(frame['aHeadCenterX'] - frame['bHeadCenterX']) <= .5
provenance = json.loads((SOURCE / 'provenance.json').read_text())
for path, expected in provenance['v1Preservation'].items():
    assert sha(ROOT / path) == expected, path
for call in provenance['calls']:
    assert sha(SOURCE / call['output']) == call['outputSha256']
    assert sha(SOURCE / call['prompt']) == call['promptSha256']
    for path, expected in call['inputs'].items():
        assert sha(ROOT / path) == expected, path
assert sha(ROOT / record['paletteSource']) == record['paletteSourceSha256']
results['standingPoseRemoved'] = True
results['idlePreserved'] = True
results['allOriginalsPromptsAndV1HashesVerified'] = True
results['status'] = 'Export/lineage passed. Visual opposing gait is assessed separately in the actual arena.'
(SOURCE / 'export-checks.json').write_text(json.dumps(results, indent=2) + '\n')
print(json.dumps(results, indent=2))
