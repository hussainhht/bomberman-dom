// Writes the 32×40 pickup placeholders used by the arena.
// These are provisional pixel sprites for the approved pickup box, not a reviewed sample.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WIDTH = 32;
const HEIGHT = 40;

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function png(pixels) {
  const raw = Buffer.alloc((WIDTH * 4 + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    const row = y * (WIDTH * 4 + 1);
    raw[row] = 0;
    pixels.copy(raw, row + 1, y * WIDTH * 4, (y + 1) * WIDTH * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(WIDTH, 0);
  ihdr.writeUInt32BE(HEIGHT, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function canvas() {
  const px = Buffer.alloc(WIDTH * HEIGHT * 4);
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
    const i = (y * WIDTH + x) * 4;
    px[i] = color[0];
    px[i + 1] = color[1];
    px[i + 2] = color[2];
    px[i + 3] = color[3] ?? 255;
  };
  const disc = (cx, cy, radius, color) => {
    for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) set(x, y, color);
      }
    }
  };
  const rect = (x, y, w, h, color) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy, color);
  };
  const pedestal = () => {
    for (let y = 30; y < 38; y++) {
      const inset = Math.abs(y - 33);
      for (let x = 8 + inset; x < 24 - inset; x++) set(x, y, [28, 32, 36]);
    }
  };
  return { px, set, disc, rect, pedestal };
}

const black = [16, 18, 20];
const yellow = [255, 214, 90];
const cyan = [70, 220, 230];
const chili = [179, 77, 39];
const cream = [255, 227, 161];
const blue = [46, 170, 220];
const silver = [198, 206, 214];
const mercury = [120, 210, 230];
const purple = [110, 48, 140];
const leaf = [90, 170, 80];

function bombCapacity() {
  const art = canvas();
  art.pedestal();
  art.disc(15, 16, 9, yellow);
  art.disc(15, 16, 7, black);
  art.rect(15, 5, 2, 5, yellow);
  art.rect(20, 10, 4, 6, cyan);
  art.set(21, 9, cyan);
  return art.px;
}

function speed() {
  const art = canvas();
  art.pedestal();
  for (let y = 6; y < 28; y++) {
    const reach = y < 16 ? y - 6 : 27 - y;
    for (let x = 15 - reach; x <= 16 + reach; x++) art.set(x, y, blue);
  }
  art.rect(14, 12, 3, 6, [220, 250, 255]);
  return art.px;
}

function flameRange() {
  const art = canvas();
  art.pedestal();
  art.disc(16, 18, 8, chili);
  art.disc(12, 14, 4, chili);
  art.rect(15, 8, 3, 6, [90, 140, 50]);
  art.set(13, 16, cream);
  art.set(18, 18, cream);
  art.set(15, 20, cream);
  return art.px;
}

function mercurySkin() {
  const art = canvas();
  art.pedestal();
  art.disc(15, 16, 9, silver);
  art.disc(15, 16, 7, [150, 160, 170]);
  art.disc(12, 13, 2, [236, 240, 244]);
  art.disc(21, 12, 3, mercury);
  return art.px;
}

function poison() {
  const art = canvas();
  art.pedestal();
  art.disc(16, 18, 7, purple);
  art.rect(15, 10, 2, 6, [70, 30, 80]);
  art.rect(17, 8, 5, 3, leaf);
  art.set(12, 16, [180, 230, 120]);
  return art.px;
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), "../../../public/assets/powerups");
mkdirSync(outDir, { recursive: true });
const files = {
  bomb_capacity: bombCapacity(),
  speed: speed(),
  flame_range: flameRange(),
  fulminated_mercury: mercurySkin(),
  poison: poison(),
};
for (const [name, pixels] of Object.entries(files)) {
  writeFileSync(join(outDir, `${name}.png`), png(pixels));
}
