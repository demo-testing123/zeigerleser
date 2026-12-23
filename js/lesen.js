// Texterkennung auf dem Gerät. Zuerst PP-OCR (js/leser-worker.js), das auch dunkle, verrauschte und spiegelnde Bilder liest.
// Läuft das im Browser nicht oder lässt es sich nicht laden, springt Tesseract ein.
import { fuerTexterkennung, leinwand } from './bild.js';
import { zusammen, verteileFelder } from './zeilen.js';

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
let erkenner = null;

/** fortschritt(anteil 0..1) */
export function bereite(fortschritt = () => {}) {
  erkenner ??= ladePaddle(fortschritt)
    .catch(e => { console.warn('PP-OCR läuft hier nicht, Tesseract springt ein:', e); return ladeTesseract(fortschritt); })
    .catch(e => { erkenner = null; throw e; });
  return erkenner;
}

/** Liest einen Ausschnitt. guete: 0..100, ab etwa 80 verlässlich. */
export async function lies(canvas, ganz = false) {
  const e = await bereite();
  let r;
  try { r = await e.lies(canvas, ganz); } catch (f) {
    if (e.name === 'tesseract') throw f;
    console.warn('PP-OCR ausgefallen, Tesseract übernimmt:', f);
    erkenner = ladeTesseract(() => {}).catch(g => { erkenner = null; throw g; });
    r = await (await erkenner).lies(canvas, ganz);
  }
  return brauchbar(r);
}
/** Zweiter Anlauf für unscharfe Bilder: mehrere Aufnahmen derselben Stelle zusammen. Liefert auch das geschärfte Bild, null = geht hier nicht. */
export async function liesEntschaerft(leinwaende) {
  const e = await bereite();
  if (!e.entschaerft) return null;
  try {
    const r = await e.entschaerft(leinwaende), c = leinwand(r.bild.width, r.bild.height);
    c.getContext('2d').drawImage(r.bild, 0, 0); r.bild.close();
    return { ...brauchbar(r), bild: c };
  } catch (f) { console.warn('Entschärfen ging nicht:', f); return null; }
}
const brauchbar = r => ({ text: r.guete < 25 ? '' : saeubere(r.text), guete: r.guete, zeilen: r.guete < 25 ? [] : r.zeilen ?? [], neigung: r.neigung ?? null });          // darunter ist es geratener Buchstabensalat

/** Ein Hintergrundprozess. ruf(auftrag, mitgeben) liefert seine Antwort. */
async function starteProzess(nurLesen, fortschritt = () => {}) {
  const w = new Worker(new URL('./leser-worker.js', import.meta.url), { type: 'module' }), offen = new Map();
  let nr = 0, uhr;
  const alleAb = e => { clearTimeout(uhr); for (const [, ab] of offen.values()) ab(e); offen.clear(); };
  const geduld = () => { clearTimeout(uhr); uhr = setTimeout(() => alleAb(new Error('Laden dauert zu lange')), 30000); };
  w.onmessage = ({ data: d }) => {
    if (d.art === 'stand') { geduld(); return fortschritt(d.anteil); }
    const p = offen.get(d.nr); offen.delete(d.nr);
    if (d.fehler) p?.[1](new Error(d.fehler)); else p?.[0](d);
  };
  w.onerror = e => alleAb(new Error(e.message || 'Hintergrundprozess startet nicht'));
  const ruf = (d, mit = []) => new Promise((ok, ab) => { offen.set(++nr, [ok, ab]); w.postMessage({ ...d, nr }, mit); });
  geduld();
  try { await ruf({ art: 'start', nurLesen }); } catch (e) { w.terminate(); throw e; } finally { clearTimeout(uhr); }
  return { ruf };
}
/** So viele Prozesse lesen gleichzeitig Zeilen. Bei wenig Speicher oder wenigen Kernen nur einer. */
const prozesse = () => {
  const kerne = navigator.hardwareConcurrency ?? 2, speicher = navigator.deviceMemory ?? 4;
  return kerne < 4 || speicher < 4 ? 1 : kerne < 8 || speicher < 6 ? 2 : 3;
};
async function ladePaddle(fortschritt) {
  if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') throw new Error('Browser zu alt');
  const alle = [await starteProzess(false, fortschritt)];
  // Die Helfer danach: Das Modell liegt dann schon im Speicher des Browsers. Klappt einer nicht, geht es ohne ihn.
  const helfer = (async () => { for (let i = 1; i < prozesse(); i++) alle.push(await starteProzess(true)); })().catch(e => console.warn('Weitere Leseprozesse starten nicht:', e));
  return {
    name: 'paddle', helfer,
    lies: async (c, ganz) => {
      const { felder } = await alle[0].ruf({ art: 'finden', bild: await createImageBitmap(c), ganz });
      const teile = verteileFelder(felder, alle.length);
      const gelesen = await Promise.all(teile.map(async (t, i) => t.length ? (await alle[i].ruf({ art: 'zeilen', bild: await createImageBitmap(c), felder: t })).felder : []));
      return zusammen(gelesen.flat(), c.height, c.width);
    },
    entschaerft: async cs => { const bilder = await Promise.all(cs.map(c => createImageBitmap(c))); return alle[0].ruf({ art: 'entschaerft', bilder }, bilder); },
  };
}
async function ladeTesseract(fortschritt) {
  const modul = await import(TESSERACT), { createWorker } = modul.default ?? modul;
  const w = await createWorker(['deu', 'eng'], 1, { logger: m => { if (/load|init/.test(m.status)) fortschritt(m.progress ?? 0); } });
  return { name: 'tesseract', lies: async (c, ganz) => {
    await w.setParameters({ tessedit_pageseg_mode: ganz ? '3' : '6', preserve_interword_spaces: '0' });
    const { data } = await w.recognize(fuerTexterkennung(c));
    return { text: data.text, guete: Math.round(data.confidence) };
  } };
}

export function saeubere(text) {
  return text.split('\n').map(z => z.replace(/\s+/g, ' ').replace(/(?<![\p{L}\p{N}])(?:[«<]c|c?¢)\)/gu, 'c)').trim())
    .map(z => /^\(?a\)/i.test(z) ? z.replace(/(?<=[\p{L}\p{N}.,])([b-f]\))(?=\s|$|\p{Lu})/gu, ' $1') : z)      // „sechsb) achtc)“: Leerzeichen verschluckt
      // „c)“ wird gern als „¢)“ gelesen
    .filter(z => (z.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2 || /^[A-Da-d1-9][).]?$/.test(z))
    .join('\n').trim();
}

const FRAGEWORT = /^(?:[\p{N}]+[.):]?\s*|(?:frage|aufgabe|question|task)\s*[\p{N}]*[.:)]?\s*)?(wer|was|wann|wo|wohin|woher|warum|wieso|weshalb|wie|wieviele?|welche[rsnm]?|wozu|womit|wodurch|nenne|erkläre|beschreibe|berechne|bestimme|löse|begründe|vergleiche|ordne|ergänze|übersetze|who|what|when|where|why|how|which|explain|describe|calculate|name|solve|translate)\b/iu;

/** Steckt im Text eine Frage oder Aufgabe? */
const istFrage = z => /\p{L}{2,}.*\?/u.test(z) || FRAGEWORT.test(z.trim());
/** Auch eine Quiz-Nummer wie „Frage 3“ zählt, ebenso eine Zeile, die damit anfängt („Frage 4 be…“): Liest die Texterkennung
 *  nur die Überschrift oder den Rest schlecht, liest Claude die Frage im Bild. „Frage 3 von 20“ ist eine Fortschrittsanzeige. */
export const enthaeltFrage = text => text.split('\n').some(z => istFrage(z) || /^\s*(frage|aufgabe|question)\s*\d{1,3}\b(?!\s*(von|of|\/)\s*\d)/i.test(z));
/** Die Frage, bei der die Maus steht: auf ihr selbst oder auf den Antworten darunter. zeilen: von oben nach unten, y und h in Anteilen der Bildhöhe */
export function frageBei(zeilen, y) {
  const fragen = zeilen.map((z, i) => ({ ...z, i })).filter(z => istFrage(z.text));
  if (!fragen.length || (y == null && fragen.length > 1)) return '';
  // Zeiger auf oder knapp über einer Frage: diese. Sonst die letzte Frage darüber, denn der Zeiger steht dann bei ihren Antworten.
  const nah = fragen.filter(z => y >= z.y - z.h * 1.4 && y <= z.y + z.h * .8).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
  const f = nah ?? fragen.filter(z => z.y - z.h * .6 <= y).at(-1) ?? fragen[0];
  // Umbrochene Frage: die Zeile darüber gehört dazu, wenn sie dicht darüber steht, nicht abgeschlossen ist und wie ein Satz aussieht
  const vor = zeilen[f.i - 1], dazu = vor && f.y - vor.y < f.h * 2 && !/[.?!:)]\s*$/.test(vor.text) && vor.text.split(/\s+/).length > 3;
  const nach = zeilen[f.i + 1], weiter = !/[.?!]\s*$/.test(f.text) && nach && nach.y - f.y < f.h * 2 && /\?\s*$/.test(nach.text);
  return [dazu && vor.text, f.text, weiter && nach.text].filter(Boolean).join(' ').slice(0, 300);
}
/** Nur die Fragen selbst, als Überschrift, wenn unklar ist, welche gemeint ist */
export const fragezeilen = text => text.split('\n').filter(istFrage).slice(0, 2).join(' · ');

/** 0..1, wie sehr sich zwei Texte im Wortbestand gleichen. */
export function aehnlich(a, b) {
  const menge = t => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []));
  const x = menge(a), y = menge(b);
  if (!x.size || !y.size) return 0;
  let gleich = 0;
  for (const w of x) if (y.has(w)) gleich++;
  return gleich / (x.size + y.size - gleich);
}

/** Wörter am linken und rechten Rand der Einrichtungsseite, jede Zeile kleiner als die davor. */
export const SCHRIFTPROBE = {
  px: [28, 20, 15],
  links: { u0: .03, u1: .28, v0: .36, v1: .64, worte: ['Regenbogen', 'Fahrradkette', 'Kieselstein'] },
  rechts: { u0: .74, u1: .97, v0: .36, v1: .64, worte: ['Leuchtturm', 'Wanderschuh', 'Morgenkaffee'] },
};
const NICHTS = 99;
/** Gelesen, aber nichts oder nur unsicher erkannt: Dann soll die KI das Bild selbst lesen. */
export const unlesbar = ({ text, guete }) => text != null && (!text.trim() || guete < 75);
/** Darf die Antwort einer früheren Lesung übernommen werden? Nur bei fast gleichem Text und derselben Frage an der Maus.
 *  Ohne erkannte Frage an der Maus (Zeiger gerade nicht gefunden) nur bei praktisch gleichem Ausschnitt. */
export function gleicheLesung(x, e) {
  if (!x.text || x.text.length < 25 || unlesbar(x) || unlesbar(e)) return false;
  const t = aehnlich(x.text, e.text);
  return x.frage && e.frage ? t > .8 && aehnlich(x.frage, e.frage) > .95 : t > .97;
}
/** Kleinste Schriftgröße, die im gelesenen Text wiederzufinden ist (99 = keine). */
export function kleinsteSchrift(text, worte) {
  const gelesen = text.toLowerCase().match(/\p{L}{4,}/gu) ?? [];
  return worte.reduce((k, w, i) => gelesen.some(g => abweichung(g, w.toLowerCase()) <= 1) ? Math.min(k, SCHRIFTPROBE.px[i]) : k, NICHTS);
}
function abweichung(a, b) {
  let vor = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const z = [i];
    for (let j = 1; j <= b.length; j++) z[j] = Math.min(z[j - 1] + 1, vor[j] + 1, vor[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    vor = z;
  }
  return vor[b.length];
}
/** Ergebnis der Einrichtung in Worten. */
export function einrichtungsText({ links, rechts }, zoom = false) {
  const schlecht = [links > 20 && 'linke', rechts > 20 && 'rechte'].filter(Boolean), tipp = zoom ? 'Zoom mit + heran, solange alle vier Marken im Bild bleiben, oder stell das Handy näher.' : 'Stell das Handy näher heran oder weniger schräg.';
  if (schlecht.length === 2) return `Die Schrift ist noch nicht lesbar. ${tipp}`;
  if (schlecht.length) return `Die ${schlecht[0]} Seite ist schlecht lesbar. ${tipp}`;
  return `Fertig. ${Math.max(links, rechts) <= 15 ? 'Auch kleine Schrift ist lesbar.' : 'Normale Schrift ist lesbar, sehr kleine nicht überall.'} Lass das Handy so stehen, der Laptop zeigt jetzt die KI-Prüfung.`;
}
