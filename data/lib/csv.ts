/** Reads CSV text into one object per row, keyed by the header row. */
export function* parseCsv(text: string): Generator<Record<string, string>> {
  let header: string[] | undefined;
  for (const cells of rows(text)) {
    if (!header) header = cells;
    else if (cells.length === header.length) yield Object.fromEntries(header.map((h, i) => [h, cells[i]]));
  }
}

function* rows(text: string): Generator<string[]> {
  let row: string[] = [];
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < text.length) {
    let cell = '';
    if (text[i] === '"') {
      i++;
      for (;;) {
        const end = text.indexOf('"', i);
        if (end < 0) throw new Error('CSV has an unclosed quote');
        cell += text.slice(i, end);
        i = end + 1;
        if (text[i] !== '"') break;
        cell += '"';
        i++;
      }
    } else {
      const start = i;
      while (i < text.length && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') i++;
      cell = text.slice(start, i);
    }
    row.push(cell);
    if (text[i] === ',') {
      i++;
      if (i === text.length) row.push('');
      continue;
    }
    while (text[i] === '\r' || text[i] === '\n') i++;
    yield row;
    row = [];
  }
}
