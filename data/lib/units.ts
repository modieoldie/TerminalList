export type StandardUnit = 'kg' | 'litre' | '10 eggs' | 'kWh';

const KG_PER_LB = 0.45359237;
const LITRES_PER_US_GALLON = 3.785411784;

/** Units whose size cannot be read from the label itself. */
const NAMED_KG: Record<string, number> = {
  // Central American "libra" as FAO and WFP use it.
  libra: 0.46, libras: 0.46, pound: KG_PER_LB, pounds: KG_PER_LB, lb: KG_PER_LB, lbs: KG_PER_LB,
  kg: 1, kgs: 1, g: 0.001, gm: 0.001, gms: 0.001, tonne: 1000,
};
const NAMED_LITRES: Record<string, number> = {
  l: 1, liter: 1, liters: 1, litre: 1, litres: 1, ml: 0.001, cc: 0.001,
  gallon: LITRES_PER_US_GALLON, gallons: LITRES_PER_US_GALLON,
};
const NAMED_EGGS: Record<string, number> = {
  // "Biji" is Malay for a piece, and "ks" (kus) Czech.
  unit: 1, units: 1, piece: 1, pcs: 1, biji: 1, ks: 1, dozen: 12,
};

/**
 * How many standard units one quoted unit holds, or null if the label does not say.
 * Reads the size from the label rather than FAO's `conversion_factor`, which is wrong for some series
 * (for example "900 gms" appears with both 1.111 and 0.9).
 */
export function unitSize(label: string, to: StandardUnit, densityKgPerLitre?: number): number | null {
  const text = label.trim().toLowerCase();
  // "Cuartilla (2.88 kg)": the size in brackets is the definition.
  const bracket = text.match(/\(([^)]+)\)/);
  // Stats SA's eggs, via FAO, are priced per "1/2 Dozen".
  const match = (bracket ? bracket[1] : text).match(/^(?:(\d+)\/(\d+)|(\d+(?:\.\d+)?))?\s*([a-z]+)$/);
  if (!match) return null;
  const count = match[1] ? Number(match[1]) / Number(match[2]) : match[3] ? Number(match[3]) : 1;
  const name = match[4];
  if (!(count > 0) || !Number.isFinite(count)) return null;

  if (to === '10 eggs') return name in NAMED_EGGS ? (count * NAMED_EGGS[name]) / 10 : null;
  if (to === 'kWh') return name === 'kwh' ? count : null;

  const kg = name in NAMED_KG ? count * NAMED_KG[name] : null;
  const litres = name in NAMED_LITRES ? count * NAMED_LITRES[name] : null;
  if (to === 'kg') return kg;
  if (litres !== null) return litres;
  return kg !== null && densityKgPerLitre ? kg / densityKgPerLitre : null;
}
