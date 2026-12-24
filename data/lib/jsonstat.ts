/**
 * JSON-stat 2.0, the format many statistics offices answer in (PxWeb, PxStat, Czechia's DataStat). Each dimension lists
 * its categories either as an array of codes or as an object of code to position, and values come as an array or, when
 * sparse, as an object of position to value.
 */
export interface JsonStat2 {
  id: string[];
  size: number[];
  updated?: string;
  dimension: Record<string, {
    label?: string;
    category: { index?: string[] | Record<string, number>; label?: Record<string, string>; unit?: Record<string, { label?: string; symbol?: string }> };
  }>;
  value: (number | null)[] | Record<string, number | null>;
}

export interface Figure {
  /** The code of each dimension's category. */
  codes: Record<string, string>;
  /** The label of each dimension's category, or its code when there is none. */
  labels: Record<string, string>;
  value: number;
}

/** One entry per cell that has a value. Empty cells are skipped. */
export function readJsonStat(data: JsonStat2): Figure[] {
  const codes = data.id.map((dim) => {
    const { index, label } = data.dimension[dim].category;
    if (Array.isArray(index)) return index;
    if (index) return Object.keys(index).sort((a, b) => index[a] - index[b]);
    return Object.keys(label ?? {});
  });
  data.id.forEach((dim, d) => {
    if (codes[d].length !== data.size[d]) throw new Error(`JSON-stat dimension ${dim} lists ${codes[d].length} categories but its size is ${data.size[d]}`);
  });
  const figures: Figure[] = [];
  const total = data.size.reduce((a, b) => a * b, 1);
  for (let cell = 0; cell < total; cell++) {
    const value = (data.value as Record<number, number | null>)[cell];
    if (value === null || value === undefined) continue;
    const at: Record<string, string> = {};
    const labels: Record<string, string> = {};
    let rest = cell;
    for (let d = data.id.length - 1; d >= 0; d--) {
      const code = codes[d][rest % data.size[d]];
      at[data.id[d]] = code;
      labels[data.id[d]] = data.dimension[data.id[d]].category.label?.[code] ?? code;
      rest = Math.floor(rest / data.size[d]);
    }
    figures.push({ codes: at, labels, value });
  }
  return figures;
}
