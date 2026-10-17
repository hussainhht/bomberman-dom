#!/usr/bin/env python3
"""Verify staged regeneration; never replace reviewed fonts or expectations."""
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
import argparse
import json
import brotli
import fontTools
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from preparation_common import (
    ROOT, BASE, LICENSES, copy_manifest, publish_new_directory,
    require, reviewed_manifest, validate_files,
)


def check_tools(expected):
    actual = {'fonttools': fontTools.__version__, 'brotli': brotli.__version__}
    require(actual == expected,
            f'Tool versions differ: expected {expected}, actual {actual}')
    return actual


def generate(stage):
    out = stage / 'public/assets/fonts'
    out.mkdir(parents=True)
    for group, name in [('noto-sans', 'NotoSans'), ('noto-sans-arabic', 'NotoSansArabic')]:
        source = BASE / group / f'{name}[wdth,wght].ttf'
        font = instantiateVariableFont(TTFont(source, recalcTimestamp=False),
                                       {'wdth': 100, 'wght': (400, 400, 600)}, inplace=True)
        font.flavor = 'woff2'
        font.save(out / f'{group}-400-600.woff2')
    font = TTFont(BASE / 'black-ops-one/BlackOpsOne-Regular.ttf', recalcTimestamp=False)
    font.flavor = 'woff2'
    font.save(out / 'black-ops-one-400.woff2')
    copyfile(BASE / 'dseg7-classic/DSEG7Classic-Regular.woff2', out / 'dseg7-classic-400.woff2')
    for group, name in LICENSES:
        copyfile(BASE / group / name, out / f'{group}-OFL.txt')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path,
                        help='optional NEW directory outside this worktree for verified exports')
    args = parser.parse_args(argv)
    expected = reviewed_manifest('runtime-manifest.json')
    upstream = reviewed_manifest('upstream-manifest.json')
    actual = check_tools(expected['tools'])  # Before staging or destination writes.
    validate_files(ROOT, upstream['files'])
    with TemporaryDirectory(prefix='bombing-bad-font-prepare-') as temporary:
        stage = Path(temporary)
        generate(stage)
        validate_files(stage, expected['fonts'])
        for group, name in LICENSES:
            require((BASE / group / name).read_bytes() ==
                    (stage / 'public/assets/fonts' / f'{group}-OFL.txt').read_bytes(),
                    f'License changed: {group}')
        total = sum((stage / entry['path']).stat().st_size for entry in expected['fonts'])
        require(total == expected['total_font_bytes'], 'Font byte total changed')
        copy_manifest(stage, 'runtime-manifest.json')
        report = {'status': 'PASS', 'actual_tools': actual,
                  'total_font_bytes': total, 'reviewed_expectations_unchanged': True,
                  'fonts': [{key: entry[key] for key in ['path', 'bytes', 'sha256']}
                            for entry in expected['fonts']]}
        (stage / 'preparation-report.json').write_text(json.dumps(report, indent=2) + '\n')
        publish_new_directory(stage, args.output_dir)
    print(json.dumps(report, indent=2))
    return report


if __name__ == '__main__':
    main()
