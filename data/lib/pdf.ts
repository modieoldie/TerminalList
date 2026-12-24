
/** How far apart, in points, two pieces of text can sit vertically and still be on one line. */
const SAME_LINE = 3;

/**
 * Reads a PDF as lines of text, page by page, joining pieces by where they sit on the page. The order text is stored in
 * can't be trusted: in Kenya's price tables it puts one good's price next to another good's name.
 * The library warns that drawing won't work without its canvas package. That is expected: we only read text.
 */
export async function pdfLines(data: Buffer): Promise<string[][]> {
  const { getDocument, VerbosityLevel } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(data), verbosity: VerbosityLevel.ERRORS });
  const document = await task.promise;
  const pages: string[][] = [];
  for (let n = 1; n <= document.numPages; n++) {
    const { items } = await (await document.getPage(n)).getTextContent();
    const words = items.flatMap((i) => ('str' in i && i.str.trim() ? [{ text: i.str.trim(), x: i.transform[4] as number, y: i.transform[5] as number }] : []));
    words.sort((a, b) => b.y - a.y);
    const lines: (typeof words)[] = [];
    for (const word of words) {
      const line = lines.at(-1);
      if (line && line[0].y - word.y <= SAME_LINE) line.push(word);
      else lines.push([word]);
    }
    pages.push(lines.map((line) => line.sort((a, b) => a.x - b.x).map((w) => w.text).join(' ').replace(/\s+/g, ' ')));
  }
  await task.destroy();
  return pages;
}
