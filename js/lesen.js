// Texterkennung auf dem Gerät (Tesseract, Deutsch und Englisch). Das Bild verlässt das Gerät dafür nicht.
const ORT = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
let arbeiter = null;

export function bereite(fortschritt = () => {}) {
  arbeiter ??= (async () => {
    const modul = await import(ORT);
    const { createWorker } = modul.default ?? modul;
    return createWorker(['deu', 'eng'], 1, { logger: m => fortschritt(m.status, m.progress ?? 0) });
  })().catch(e => { arbeiter = null; throw e; });
  return arbeiter;
}

export async function lies(canvas, ganz = false) {
  const w = await bereite();
  await w.setParameters({ tessedit_pageseg_mode: ganz ? '3' : '6', preserve_interword_spaces: '0' });
  const { data } = await w.recognize(canvas);
  return { text: saeubere(data.text), guete: Math.round(data.confidence) };
}

export function saeubere(text) {
  return text.split('\n').map(z => z.replace(/\s+/g, ' ').trim())
    .filter(z => (z.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2 || /^[A-Da-d1-9][).]?$/.test(z))
    .join('\n').trim();
}

const FRAGEWORT = /^(?:[\p{N}]+[.):]?\s*|(?:frage|aufgabe|question|task)\s*[\p{N}]*[.:)]?\s*)?(wer|was|wann|wo|wohin|woher|warum|wieso|weshalb|wie|wieviele?|welche[rsnm]?|wozu|womit|wodurch|nenne|erkläre|beschreibe|berechne|bestimme|löse|begründe|vergleiche|ordne|ergänze|übersetze|who|what|when|where|why|how|which|explain|describe|calculate|name|solve|translate)\b/iu;

/** Steckt im Text eine Frage oder Aufgabe? */
export function enthaeltFrage(text) {
  return text.split('\n').some(z => /\p{L}{2,}.*\?/u.test(z) || FRAGEWORT.test(z.trim()));
}

/** 0..1, wie sehr sich zwei Texte im Wortbestand gleichen. */
export function aehnlich(a, b) {
  const menge = t => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []));
  const x = menge(a), y = menge(b);
  if (!x.size || !y.size) return 0;
  let gleich = 0;
  for (const w of x) if (y.has(w)) gleich++;
  return gleich / (x.size + y.size - gleich);
}
