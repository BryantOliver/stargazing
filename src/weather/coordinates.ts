/** Two decimals is about 1 km: enough for a forecast, and it keeps the exact spot private. */
export function roundCoordinate(value: number): number {
  // Adding zero turns -0 into 0.
  return Number(value.toFixed(2)) + 0;
}

const DECIMAL = String.raw`([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*`;
const DECIMAL_PAIR = new RegExp(String.raw`^${DECIMAL}([NS])?\s*[,\s]\s*${DECIMAL}([EW])?$`, 'i');
const SEXAGESIMAL = String.raw`(\d{1,3})\s*[°:\s]\s*(\d{1,2}(?:\.\d+)?)\s*[':]?\s*(?:(\d{1,2}(?:\.\d+)?)\s*"?\s*)?`;
const SEXAGESIMAL_PAIR = new RegExp(String.raw`^${SEXAGESIMAL}([NS])\s*,?\s*${SEXAGESIMAL}([EW])$`, 'i');

/** One spelling for the many dashes, degree signs and quotes that people paste. */
function tidy(text: string): string {
  return text.replace(/[º˚]/g, '°').replace(/[″“”]|''|′′/g, '"').replace(/[′‘’]/g, "'").replace(/[−–]/g, '-')
    .normalize('NFKC').trim();
}

/** Reads "51.48, -0.1", "51.48N 0.1W" or 51°28'40"N 0°0'5"W. Null when the text is not a whole pair. */
export function parseCoordinates(text: string): { lat: number; lon: number } | null {
  const tidied = tidy(text);
  const signed = (value: number, side: string | undefined) => (/^[SW]$/i.test(side ?? '') ? -value : value);
  const decimal = DECIMAL_PAIR.exec(tidied);
  const parts = decimal ? null : SEXAGESIMAL_PAIR.exec(tidied);
  const degrees = (d = '', m = '', s = '0') => (Number(m) < 60 && Number(s) < 60 ? Number(d) + Number(m) / 60 + Number(s) / 3600 : NaN);
  let lat = NaN;
  let lon = NaN;
  if (decimal) {
    lat = signed(Number(decimal[1]), decimal[2]);
    lon = signed(Number(decimal[3]), decimal[4]);
  } else if (parts) {
    lat = signed(degrees(parts[1], parts[2], parts[3]), parts[4]);
    lon = signed(degrees(parts[5], parts[6], parts[7]), parts[8]);
  }
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

const POSTAL_CODE = /^(\d{4,7}|\d{2}-\d{3}|\d{3}-\d{4}|\d{4}-\d{3}|\d{5}-\d{3,4}|\d{3} \d{2,3}|[A-Z]{1,2}\d[A-Z\d]?( ?\d[A-Z]{2})?)$/i;
const PRECISE_NUMBER = /\d[.,]\d{2}|\d\s*°/;
const PLUS_CODE = /[2-9CFGHJMPQRVWX]{4,8}\+[2-9CFGHJMPQRVWX]{2}/i;
const COORDINATE_WORDS = /\b(latitude|longitude|lat|long|lon|lng|degrees|deg|minutes|min|seconds|sec|north|south|east|west)\b/gi;

/** True for text that may give away an exact spot, even half-typed, so that it is never sent to place search. */
export function looksLikeCoordinates(text: string): boolean {
  const tidied = tidy(text);
  if (POSTAL_CODE.test(tidied)) return false;
  if (PRECISE_NUMBER.test(tidied) || PLUS_CODE.test(tidied)) return true;
  // Only digits, signs and compass or unit letters are left: a coordinate, not a name.
  return /\d/.test(tidied) && !/[^\d\s.,:;'"+()/-]/.test(tidied.replace(COORDINATE_WORDS, '').replace(/[NSEWDM]/gi, ''));
}
