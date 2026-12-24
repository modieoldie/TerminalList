import { openZip } from './zip.ts';

export type Row = Record<string, string>;

/** Reads one sheet of an XLSX file. Each row maps column letters to cell text. */
export function readSheet(data: Buffer, sheetName: string): Row[] {
  const zip = openZip(data);
  const text = (name: string) => zip.read(name).toString('utf8');
  const workbook = text('xl/workbook.xml');
  const sheet = [...workbook.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((s) => decode(attribute(s, 'name')) === sheetName);
  if (!sheet) throw new Error(`Workbook has no sheet called ${sheetName}`);
  const relation = [...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)]
    .map((m) => m[0]).find((r) => attribute(r, 'Id') === attribute(sheet, 'r:id'));
  const target = attribute(relation ?? '', 'Target').replace(/^\/?(xl\/)?/, 'xl/');

  const shared = zip.names.includes('xl/sharedStrings.xml')
    ? [...text('xl/sharedStrings.xml').matchAll(/<si>(.*?)<\/si>/gs)].map((m) => plain(m[1]))
    : [];
  const rows: Row[] = [];
  for (const [, body] of text(target).matchAll(/<row[^>]*>(.*?)<\/row>/gs)) {
    const row: Row = {};
    for (const [, attributes, cell] of body.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const column = attribute(` ${attributes}`, 'r').replace(/\d+/g, '');
      const type = attribute(` ${attributes}`, 't');
      if (type === 'inlineStr') row[column] = plain(cell ?? '');
      else {
        const value = cell?.match(/<v>([^<]*)<\/v>/)?.[1];
        if (value !== undefined) row[column] = type === 's' ? shared[Number(value)] : decode(value);
      }
    }
    rows.push(row);
  }
  return rows;
}

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';
const plain = (xml: string) => decode([...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join(''));
const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const decode = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? all);
