#!/usr/bin/env python3
"""Offline reviewed-asset and shaping checks; not browser qualification."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import json
import subprocess
import fontTools
from fontTools.ttLib import TTFont
from preparation_common import ROOT, BASE, LICENSES, require, reviewed_manifest, validate_files


def shape(path, text, weight):
    args = ['hb-shape', str(path), text, '--direction=rtl', '--script=arab', '--language=ar',
            f'--variations=wght={weight},wdth=100', '--output-format=json', '--no-glyph-names']
    return json.loads(subprocess.check_output(args, text=True))


def compare_positions(before, after, weight, text):
    require(len(before) == len(after), f'{weight} {text}: glyph count changed')
    require(all(a['g'] == b['g'] and a['cl'] == b['cl'] for a, b in zip(before, after)),
            f'{weight} {text}: glyph IDs or clusters changed')
    maximum = max((abs(a[key] - b[key]) for a, b in zip(before, after)
                   for key in ['dx', 'dy', 'ax', 'ay']), default=0)
    allowed = 1 if weight == 500 else 0
    require(weight in [400, 500, 600], f'Unexpected sampled weight: {weight}')
    require(maximum <= allowed,
            f'{weight} {text}: position delta {maximum} exceeds allowed {allowed} font units')
    require(not any(glyph['g'] == 0 for glyph in after), f'{weight} {text}: missing glyph')
    return maximum


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report', type=Path, help='optional NEW JSON report file; refuses overwrites')
    args = parser.parse_args(argv)
    upstream = reviewed_manifest('upstream-manifest.json')
    runtime = reviewed_manifest('runtime-manifest.json')
    report = {
        'environment': {'fonttools': fontTools.__version__,
                        'harfbuzz': subprocess.check_output(['hb-shape', '--version'], text=True).splitlines()[0]},
        'checks': [], 'shaping': [],
    }
    validate_files(ROOT, upstream['files'])
    validate_files(ROOT, runtime['fonts'])
    report['checks'].append('All reviewed original/runtime hashes and byte counts match.')
    for entry in runtime['fonts']:
        source = TTFont(ROOT / entry['source'], recalcTimestamp=False)
        font = TTFont(ROOT / entry['path'], recalcTimestamp=False)
        require(source.getGlyphOrder() == font.getGlyphOrder(), f'{entry["path"]}: glyph order changed')
        require(source.getBestCmap() == font.getBestCmap(), f'{entry["path"]}: cmap changed')
        for nameid in [0, 13, 14]:
            require(source['name'].getDebugName(nameid) == font['name'].getDebugName(nameid),
                    f'{entry["path"]}: name metadata {nameid} changed')
        report['checks'].append(f'{entry["path"]}: glyph order/cmap and copyright/license metadata retained.')
        if 'noto-sans-' in entry['path']:
            axes = font['fvar'].axes
            require(len(axes) == 1 and axes[0].axisTag == 'wght' and
                    (axes[0].minValue, axes[0].defaultValue, axes[0].maxValue) == (400, 400, 600),
                    f'{entry["path"]}: unexpected axes')
        if 'arabic' in entry['path']:
            for tag in ['GSUB', 'GPOS', 'GDEF']:
                require(tag in font, f'Arabic missing {tag}')
            for tag in ['GSUB', 'GPOS']:
                for attr in ['ScriptList', 'FeatureList']:
                    src = getattr(source[tag].table, attr)
                    dst = getattr(font[tag].table, attr)
                    field = 'ScriptRecord' if attr == 'ScriptList' else 'FeatureRecord'
                    value = 'ScriptTag' if attr == 'ScriptList' else 'FeatureTag'
                    require([getattr(r, value) for r in getattr(src, field)] ==
                            [getattr(r, value) for r in getattr(dst, field)],
                            f'Arabic {tag} {attr} changed')
            texts = ['مرحبا بالعالم', 'بادر وقاسم وحسين', 'السَّلَامُ عَلَيْكُمْ',
                     'لا لأ لإ لآ', '٠١٢٣٤٥٦٧٨٩', 'کیا آپ تیار ہیں', 'می‌خواهم', 'ب\u200dب ب\u200cب']
            for text in texts:
                require(all(ord(c) in font.getBestCmap() for c in text if c not in '\u200c\u200d'),
                        f'Sample cmap coverage missing: {text}')
            with TemporaryDirectory(prefix='bombing-bad-font-verify-') as temporary:
                decoded = Path(temporary) / 'decoded.ttf'
                font.flavor = None
                font.save(decoded)
                for weight in [400, 500, 600]:
                    for text in texts:
                        before = shape(ROOT / entry['source'], text, weight)
                        after = shape(decoded, text, weight)
                        maximum = compare_positions(before, after, weight, text)
                        report['shaping'].append({
                            'weight': weight, 'text': text, 'glyph_count': len(after),
                            'source_glyph_ids_and_clusters_equal': True,
                            'allowed_position_delta_font_units': 1 if weight == 500 else 0,
                            'max_position_delta_font_units': maximum,
                        })
            features = [r.FeatureTag for r in font['GSUB'].table.FeatureList.FeatureRecord]
            require(all(tag in features for tag in ['init', 'medi', 'fina', 'rlig']),
                    'Arabic contextual features missing')
            require(any(g['g'] != font.getGlyphID(font.getBestCmap()[ord('ب')])
                        for g in shape(ROOT / entry['source'], 'ببب', 400)),
                    'Arabic contextual joining not observed')
            report['checks'].append(
                'Arabic GSUB/GPOS/GDEF/script/features and contextual joining retained; '
                '24 comparisons preserve glyph IDs/clusters; required 400/600 positions must '
                'match exactly; only intermediate 500 permits at most one font-unit roundoff.')
    dseg = TTFont(ROOT / 'public/assets/fonts/dseg7-classic-400.woff2')
    require(all(ord(c) in dseg.getBestCmap() for c in '0123456789:'), 'DSEG timer cmap incomplete')
    widths = {dseg['hmtx'][dseg.getBestCmap()[ord(c)]][0] for c in '0123456789'}
    require(len(widths) == 1, 'DSEG digit advances differ')
    report['checks'].append(f'DSEG digits share advance {next(iter(widths))}; fixed MM:SS advance.')
    for group, filename in LICENSES:
        require((BASE / group / filename).read_bytes() ==
                (ROOT / 'public/assets/fonts' / f'{group}-OFL.txt').read_bytes(),
                f'License changed: {group}')
    report['checks'].append('All four runtime license texts equal the source copies.')
    if args.report:
        with args.report.open('x') as output:
            output.write(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'checks': len(report['checks']), 'shaping_comparisons': len(report['shaping']),
                      'status': 'PASS'}, indent=2))
    return report


if __name__ == '__main__':
    main()
