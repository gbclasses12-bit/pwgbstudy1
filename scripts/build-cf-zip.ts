import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as esbuild from 'esbuild';

const ICON_DIRECT_URL = 'https://i.ibb.co/Q3g9fGSt/1791541921524.png';
const OUTPUT_ZIP = path.resolve(process.cwd(), 'public/gb-study-cloudflare-pages.zip');

interface ZipEntryInput {
  name: string;
  data: Buffer;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0xf) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.data);
    const compressed = zlib.deflateRawSync(entry.data, {level: 9});
    const useDeflate = compressed.length < entry.data.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? compressed : entry.data;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(0x031e, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuf, eocd]);
}

const LOCAL_ICON_PATH = path.resolve(process.cwd(), 'public/assets/aistudio/GB_STUDY_84f9063c.jpeg');

async function fetchIconBytes(): Promise<Buffer> {
  if (fs.existsSync(LOCAL_ICON_PATH)) {
    return fs.promises.readFile(LOCAL_ICON_PATH);
  }
  const res = await fetch(ICON_DIRECT_URL, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch gb-icon.png: ${res.status}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const mediaSecret = crypto.randomBytes(32).toString('hex');
  const buildResult = await esbuild.build({
    entryPoints: [path.resolve(process.cwd(), 'cloudflare/worker.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    define: {
      __BUILD_MEDIA_SECRET__: JSON.stringify(mediaSecret),
    },
  });

  if (!buildResult.outputFiles || buildResult.outputFiles.length === 0) {
    throw new Error('esbuild produced no output for cloudflare/worker.ts');
  }

  const workerCode = Buffer.from(buildResult.outputFiles[0].contents);
  const routesJson = Buffer.from(
    JSON.stringify(
      {
        version: 1,
        include: ['/*'],
        exclude: ['/assets/aistudio/GB_STUDY_84f9063c.jpeg', '/gb-icon.png', '/robots.txt'],
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  const robotsTxt = Buffer.from('User-agent: *\nAllow: /\n', 'utf8');
  const iconBuf = await fetchIconBytes();

  const zipBuf = buildZipBuffer([
    {name: '_worker.js', data: workerCode},
    {name: '_routes.json', data: routesJson},
    {name: 'assets/aistudio/GB_STUDY_84f9063c.jpeg', data: iconBuf},
    {name: 'gb-icon.png', data: iconBuf},
    {name: 'robots.txt', data: robotsTxt},
  ]);

  fs.mkdirSync(path.dirname(OUTPUT_ZIP), {recursive: true});
  fs.writeFileSync(OUTPUT_ZIP, zipBuf);

  console.log(
    `Built ${OUTPUT_ZIP} (${zipBuf.length} bytes) | _worker.js=${workerCode.length}B | icon=${iconBuf.length}B`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
