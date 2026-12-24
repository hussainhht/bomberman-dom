// Checks the standalone map pieces in public/assets/arena/<map>/ before they go in the game.
// Usage: npm run check:pieces            (both maps)
//        npm run check:pieces -- desert_rv
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const MAPS = ['desert_rv', 'super_meth_lab', 'car_wash', 'junkyard', 'night_freight', 'cash_storage', 'laundry'] as const;
export const PIECES = ['floor', 'wall', 'block', 'border'] as const;
export type PieceName = typeof PIECES[number];
export interface Image { width: number; height: number; rgba: Uint8Array }
export interface Finding { level: 'fail' | 'warn' | 'ok'; message: string }

/** Minimal 8-bit, non-interlaced PNG decoder; enough for exported art, no dependencies. */
export function decodePng(bytes: Uint8Array): Image {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8 || view.getUint32(0) !== 0x89504e47) throw new Error('not a PNG file');
  let offset = 8, width = 0, height = 0, depth = 0, color = 0, interlace = 0;
  let palette: Uint8Array = new Uint8Array(0), alphaTable: Uint8Array = new Uint8Array(0);
  const data: Uint8Array[] = [];
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset), type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      const h = new DataView(body.buffer, body.byteOffset, body.byteLength);
      width = h.getUint32(0); height = h.getUint32(4); depth = body[8]!; color = body[9]!; interlace = body[12]!;
    } else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') alphaTable = body;
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  if (depth !== 8) throw new Error(`bit depth ${depth} is not supported; re-export as 8-bit PNG`);
  if (interlace) throw new Error('interlaced PNG is not supported; re-export without interlacing');
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[color];
  if (!channels) throw new Error(`PNG color type ${color} is not supported`);
  const raw = inflateSync(Buffer.concat(data)), stride = width * channels;
  const pixels = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!, line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[y * stride + x - channels]! : 0;
      const b = y > 0 ? pixels[(y - 1) * stride + x]! : 0;
      const c = x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels]! : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const predictor = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      if (predictor === undefined) throw new Error(`bad PNG filter ${filter}`);
      pixels[y * stride + x] = (line[x]! + predictor) & 255;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = pixels.subarray(i * channels, i * channels + channels);
    const [r, g, b, a] = color === 6 ? [s[0]!, s[1]!, s[2]!, s[3]!]
      : color === 2 ? [s[0]!, s[1]!, s[2]!, 255]
      : color === 4 ? [s[0]!, s[0]!, s[0]!, s[1]!]
      : color === 0 ? [s[0]!, s[0]!, s[0]!, 255]
      : [palette[s[0]! * 3] ?? 0, palette[s[0]! * 3 + 1] ?? 0, palette[s[0]! * 3 + 2] ?? 0, alphaTable[s[0]!] ?? 255];
    rgba.set([r, g, b, a], i * 4);
  }
  return { width, height, rgba };
}

const pixel = (image: Image, x: number, y: number) => image.rgba.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4);

/** Average color difference (0–255) between two opposite edges; low means the floor repeats cleanly. */
export function edgeDifference(image: Image, axis: 'x' | 'y'): number {
  const count = axis === 'x' ? image.height : image.width;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = axis === 'x' ? pixel(image, 0, i) : pixel(image, i, 0);
    const b = axis === 'x' ? pixel(image, image.width - 1, i) : pixel(image, i, image.height - 1);
    total += (Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!) + Math.abs(a[2]! - b[2]!)) / 3;
  }
  return total / count;
}

export function checkPiece(piece: PieceName, image: Image): Finding[] {
  const findings: Finding[] = [];
  const { width, height } = image;
  if (width !== height) findings.push({ level: 'fail', message: `not square (${width}×${height}); crop it to a square` });
  if (Math.min(width, height) < 128) findings.push({ level: 'fail', message: `too small (${width}×${height}); use at least 128×128, ideally 256×256` });
  let transparent = 0;
  for (let i = 3; i < image.rgba.length; i += 4) if (image.rgba[i]! < 250) transparent++;
  const corners = [pixel(image, 0, 0), pixel(image, width - 1, 0), pixel(image, 0, height - 1), pixel(image, width - 1, height - 1)];
  const opaqueCorners = corners.filter(c => c[3]! >= 250).length;
  if (piece === 'floor' || piece === 'border') {
    // Both are seamless textures: the floor repeats per cell, the border along the outer band.
    if (transparent) findings.push({ level: 'fail', message: `${piece} has transparent pixels; it must be fully opaque` });
    for (const axis of ['x', 'y'] as const) {
      const diff = edgeDifference(image, axis);
      const edges = axis === 'x' ? 'left/right' : 'top/bottom';
      if (diff > 24) findings.push({ level: 'warn', message: `${edges} edges differ a lot (${diff.toFixed(1)}); expect a visible seam when repeated` });
      else findings.push({ level: 'ok', message: `${edges} edges match (difference ${diff.toFixed(1)})` });
    }
  } else if (!transparent) {
    findings.push({ level: piece === 'block' ? 'fail' : 'warn',
      message: 'no transparent pixels; the background was probably not removed' });
  } else if (opaqueCorners === 4) {
    findings.push({ level: 'warn', message: 'all four corners are solid; check the background was removed around the object' });
  }
  if (!findings.some(f => f.level !== 'ok')) findings.push({ level: 'ok', message: `${width}×${height} looks fine` });
  return findings;
}

function main(maps: readonly string[]) {
  let failed = false;
  for (const map of maps) {
    console.log(`\n${map}`);
    for (const piece of PIECES) {
      const path = `public/assets/arena/${map}/${piece}.png`;
      if (!existsSync(path)) { console.log(`  ✗ ${piece}.png missing (${path})`); failed = true; continue; }
      let findings: Finding[];
      try { findings = checkPiece(piece, decodePng(readFileSync(path))); }
      catch (error) { findings = [{ level: 'fail', message: (error as Error).message }]; }
      for (const f of findings) console.log(`  ${f.level === 'fail' ? '✗' : f.level === 'warn' ? '!' : '✓'} ${piece}.png: ${f.message}`);
      failed ||= findings.some(f => f.level === 'fail');
    }
  }
  console.log(failed ? '\nSome pieces need fixing (✗).' : '\nNo blocking problems. Review warnings (!) in the preview.');
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const requested = process.argv.slice(2);
  const unknown = requested.filter(m => !(MAPS as readonly string[]).includes(m));
  if (unknown.length) { console.error(`Unknown map: ${unknown.join(', ')}. Use ${MAPS.join(' or ')}.`); process.exit(2); }
  main(requested.length ? requested : MAPS);
}
