import { inflateRawSync } from 'node:zlib';

/** Returns a reader for the files inside a ZIP archive (XLSX files are ZIP archives too). */
export function openZip(data: Buffer): { names: string[]; read(name: string): Buffer } {
  const end = data.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error('Not a ZIP file');
  const entries = new Map<string, { method: number; size: number; offset: number }>();
  let at = data.readUInt32LE(end + 16);
  for (let left = data.readUInt16LE(end + 10); left > 0; left--) {
    const nameLength = data.readUInt16LE(at + 28);
    const name = data.toString('utf8', at + 46, at + 46 + nameLength);
    entries.set(name, {
      method: data.readUInt16LE(at + 10), size: data.readUInt32LE(at + 20), offset: data.readUInt32LE(at + 42),
    });
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return {
    names: [...entries.keys()],
    read(name) {
      const entry = entries.get(name);
      if (!entry) throw new Error(`ZIP has no file called ${name}`);
      const start = entry.offset + 30 + data.readUInt16LE(entry.offset + 26) + data.readUInt16LE(entry.offset + 28);
      const raw = data.subarray(start, start + entry.size);
      return entry.method === 0 ? raw : inflateRawSync(raw);
    },
  };
}
