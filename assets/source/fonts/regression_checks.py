#!/usr/bin/env python3
"""Run preparation safety regressions in disposable copies, never the live bundle.

Requires the pinned DSEG archive supplied with --archive; --evidence must be NEW.
Every recipe subprocess runs with -O so disabled Python assertions cannot hide faults.
"""
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
from shutil import copytree
import argparse
import json
import os
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[3]
BASE = ROOT / 'assets/source/fonts'


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def protected(root):
    base = root / 'assets/source/fonts'
    paths = [*root.glob('public/assets/fonts/*'), *base.glob('*/*'),
             base / 'upstream-manifest.json', base / 'runtime-manifest.json', base / 'specimen.html']
    return {str(path.relative_to(root)): sha256(path.read_bytes()).hexdigest()
            for path in paths if path.is_file() and path.parent.name != 'hardening-evidence'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--evidence', type=Path, required=True)
    args = parser.parse_args()
    archive = args.archive.resolve()
    require(sha256(archive.read_bytes()).hexdigest() ==
            'a6c2f43520971ca8067262e78d49025e605f749bf716ec5394bad9a0ee1c238c', 'Wrong test archive')
    args.evidence.mkdir(parents=True, exist_ok=False)
    results = []
    original = protected(ROOT)
    with TemporaryDirectory(prefix='bombing-bad-font-regressions-') as temporary:
        scratch = Path(temporary)
        valid_export = scratch / 'valid-export'
        fault_bin = scratch / 'fault-bin'
        fault_bin.mkdir()
        wrapper = fault_bin / 'hb-shape'
        hb = subprocess.check_output(['which', 'hb-shape'], text=True).strip()
        wrapper.write_text(f'''#!{sys.executable}
import json,os,subprocess,sys
args=sys.argv[1:]
result=subprocess.run([{hb!r},*args],capture_output=True)
out=result.stdout
weight=os.environ.get('FONT_FAULT_WEIGHT','')
if any(a.endswith('decoded.ttf') for a in args) and '--variations=wght='+weight+',wdth=100' in args:
    glyphs=json.loads(out)
    if glyphs:
        glyphs[0][os.environ.get('FONT_FAULT_FIELD','ax')]+=int(os.environ.get('FONT_FAULT_DELTA','1'))
    out=json.dumps(glyphs).encode()
sys.stdout.buffer.write(out);sys.stderr.buffer.write(result.stderr);sys.exit(result.returncode)
''')
        wrapper.chmod(0o755)

        def run(name, body, expected_message=None, mutate=None, env_extra=None):
            root = scratch / name
            copytree(BASE, root / 'assets/source/fonts',
                     ignore=lambda directory, names: [n for n in names if n in ['hardening-evidence', '__pycache__']])
            copytree(ROOT / 'public/assets/fonts', root / 'public/assets/fonts')
            if mutate:
                mutate(root)
            before = protected(root)
            output = scratch / (name + '-output')
            setup = ("import sys,importlib.util,json;from pathlib import Path;from unittest import mock;"
                     "sys.path.insert(0,str(Path('assets/source/fonts').resolve()));"
                     f"output=Path({str(output)!r});archive=Path({str(archive)!r});"
                     f"valid_export=Path({str(valid_export)!r});")
            env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')
            if env_extra:
                env.update(env_extra)
            started = time.monotonic()
            result = subprocess.run([sys.executable, '-B', '-O', '-c', setup + '\n' + body],
                                    cwd=root, env=env, text=True, capture_output=True)
            (args.evidence / f'{name}.log').write_text(result.stdout + result.stderr)
            require(protected(root) == before, f'{name}: reviewed inputs/expectations changed')
            if expected_message is None:
                require(result.returncode == 0, f'{name}: unexpected failure {result.stderr}')
            else:
                require(result.returncode != 0 and expected_message in result.stderr,
                        f'{name}: failure did not enforce {expected_message}: {result.stdout}{result.stderr}')
                require(not output.exists(), f'{name}: published output before rejecting failure')
            results.append({'case': name, 'status': 'PASS', 'optimized_python': True,
                            'recipe_exit': result.returncode, 'reviewed_inputs_unchanged': True,
                            'seconds': round(time.monotonic() - started, 2)})
            print(name + ': PASS', flush=True)

        run('prepare-real-positive', f"import prepare;prepare.main(['--output-dir',{str(valid_export)!r}])")
        require(json.loads((valid_export / 'preparation-report.json').read_text())['total_font_bytes'] == 505468,
                'Unexpected regenerated font total')
        for key, module in [('fonttools', 'fontTools'), ('brotli', 'brotli')]:
            run('prepare-wrong-' + key,
                f"import prepare;prepare.{module}.__version__='fault-version';"
                "prepare.TemporaryDirectory=lambda **kw: (_ for _ in ()).throw(RuntimeError('STAGING STARTED'));"
                "prepare.main(['--output-dir',str(output)])", 'Tool versions differ')
        run('prepare-regenerated-drift', '''import prepare,shutil

def changed(stage):
    shutil.copytree(valid_export/'public/assets/fonts',stage/'public/assets/fonts')
    path=stage/'public/assets/fonts/black-ops-one-400.woff2'
    path.write_bytes(path.read_bytes()+b'fault')
prepare.generate=changed
prepare.main(['--output-dir',str(output)])
''', 'Byte/hash mismatch: public/assets/fonts/black-ops-one-400.woff2')

        def alter_manifest(name, mode):
            def alter(root):
                path = root / 'assets/source/fonts' / name
                if mode == 'missing':
                    path.unlink()
                else:
                    data = json.loads(path.read_text())
                    data['files' if name.startswith('upstream') else 'fonts'].pop()
                    path.write_text(json.dumps(data))
            return alter

        run('prepare-changed-expectation', "import prepare;prepare.main(['--output-dir',str(output)])",
            'Reviewed expectation changed or incomplete', alter_manifest('runtime-manifest.json', 'incomplete'))
        fetch_import = ("spec=importlib.util.spec_from_file_location('fetch_recipe','assets/source/fonts/fetch-upstream.py');"
                        "fetch_recipe=importlib.util.module_from_spec(spec);spec.loader.exec_module(fetch_recipe)\n")
        for mode in ['missing', 'incomplete']:
            run('fetch-' + mode + '-manifest', fetch_import +
                "fetch_recipe.fetch=lambda url: (_ for _ in ()).throw(RuntimeError('NETWORK STARTED'))\n"
                "fetch_recipe.main(['--output-dir',str(output)])",
                'No such file' if mode == 'missing' else 'Reviewed expectation changed or incomplete',
                alter_manifest('upstream-manifest.json', mode))
        run('fetch-bad-archive-before-open', fetch_import +
            "fetch_recipe.fetch=lambda url: b'wrong archive'\n"
            "fetch_recipe.zipfile.ZipFile=lambda *args: (_ for _ in ()).throw(RuntimeError('ZIP OPENED'))\n"
            "fetch_recipe.main(['--output-dir',str(output)])", 'DSEG archive byte/hash mismatch')
        fixtures = '''
expected=json.loads(Path('assets/source/fonts/upstream-manifest.json').read_text())
lookup={r['url']:Path(r['path']).read_bytes() for r in expected['files'] if '#' not in r['url']}
def fixture(url):
    return archive.read_bytes() if url==expected['dseg']['archive_url'] else lookup[url]
fetch_recipe.fetch=fixture
'''
        run('fetch-valid-staged-export', fetch_import + fixtures +
            "fetch_recipe.main(['--output-dir',str(output)])")
        late_url = "next(r['url'] for r in expected['files'] if r['path'].endswith('black-ops-one/METADATA.pb'))"
        run('fetch-late-download-failure', fetch_import + fixtures +
            f"late={late_url}\n"
            "fetch_recipe.fetch=lambda url: (_ for _ in ()).throw(RuntimeError('INJECTED DOWNLOAD FAILURE')) if url==late else fixture(url)\n"
            "fetch_recipe.main(['--output-dir',str(output)])", 'INJECTED DOWNLOAD FAILURE')
        run('fetch-late-corrupt-input', fetch_import + fixtures +
            f"late={late_url}\nfetch_recipe.fetch=lambda url: b'corrupt' if url==late else fixture(url)\n"
            "fetch_recipe.main(['--output-dir',str(output)])", 'Byte/hash mismatch: assets/source/fonts/black-ops-one/METADATA.pb')
        run('fetch-missing-archive-member', fetch_import + fixtures + '''
read=fetch_recipe.zipfile.ZipFile.read
fetch_recipe.zipfile.ZipFile.read=lambda self,name,*a,**k: (_ for _ in ()).throw(KeyError('INJECTED MISSING MEMBER')) if name.endswith('.woff2') else read(self,name,*a,**k)
fetch_recipe.main(['--output-dir',str(output)])
''', 'INJECTED MISSING MEMBER')
        run('verify-real-positive', "import verify;verify.main(['--report',str(output)])")
        for weight, delta, should_fail in [(400, 1, True), (600, 1, True), (500, 1, False), (500, 2, True)]:
            run(f'verify-{weight}-position-delta-{delta}', "import verify;verify.main()",
                'position delta' if should_fail else None,
                env_extra={'PATH': str(fault_bin) + os.pathsep + os.environ['PATH'],
                           'FONT_FAULT_WEIGHT': str(weight), 'FONT_FAULT_DELTA': str(delta)})
        run('verify-500-glyph-drift', "import verify;verify.main()", 'glyph IDs or clusters changed',
            env_extra={'PATH': str(fault_bin) + os.pathsep + os.environ['PATH'],
                       'FONT_FAULT_WEIGHT': '500', 'FONT_FAULT_DELTA': '1', 'FONT_FAULT_FIELD': 'g'})
        report = {'status': 'PASS', 'cases': results, 'protected_original_worktree_unchanged': protected(ROOT) == original,
                  'real_generated_total_font_bytes': 505468,
                  'note': 'Mocked download fault cases use the pinned real archive and reviewed original bytes; no browser/game claims.'}
        require(report['protected_original_worktree_unchanged'], 'Original worktree changed')
        (args.evidence / 'regression-results.json').write_text(json.dumps(report, indent=2) + '\n')
    print(f'All {len(results)} preparation safety regressions passed.', flush=True)


if __name__ == '__main__':
    main()
