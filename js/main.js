import * as B from './bild.js';
import { BewegungsFinder, FarbFinder, farbeTaugt } from './zeiger.js';
import { bereite, lies, liesEntschaerft, enthaeltFrage, frageBei, fragezeilen, aehnlich, unlesbar, gleicheLesung, SCHRIFTPROBE, kleinsteSchrift, einrichtungsText } from './lesen.js';
import { hoeheBei } from './zeilen.js';
import { frage, frageHelfer, helferDa, auftrag, unsicher, MODELLE, ANTWORTEN, Hinweis } from './ki.js';
import { Gedaechtnis } from './gedaechtnis.js';
import { oeffne, verbinde, qrSvg, zufall } from './verbindung.js';
import { Szene } from './szene.js';
import { Zeigerfrei } from './zeigerfrei.js';
import { Schaerfste, zuUnscharf } from './scharf.js';
import { Kamera, ZOOMSTUFE } from './kamera.js';

const $ = id => document.getElementById(id);
const oben = $('oben'), ox = oben.getContext('2d');

// --- Einstellungen -----------------------------------------------------------------------------
const einst = { ki: 'claude-opus-5-5', auto: 'frage', antwort: 'kurz', suche: 'bewegung', weile: 0.8, bereich: 'absatz', kamera: '', farbe: null, merken: false, helfer: false, mehr: false };
let zugang = { claude: '' };                     // nur für die Claude-API, sonst antwortet Claude am Laptop
const schluessel = () => zugang.claude;
try {
  Object.assign(einst, JSON.parse(localStorage.getItem('zeigerleser.einst') ?? '{}'));
  zugang.claude = String(JSON.parse(localStorage.getItem('zeigerleser.zugang') ?? '{}').claude ?? '');
} catch { /* ohne Speicher */ }
if (!Object.hasOwn(MODELLE, einst.ki)) einst.ki = 'claude-opus-5-5';
delete einst.zuerst;
function sichere() {
  try {
    localStorage.setItem('zeigerleser.einst', JSON.stringify(einst));
    if (einst.merken && zugang.claude) localStorage.setItem('zeigerleser.zugang', JSON.stringify(zugang));
    else localStorage.removeItem('zeigerleser.zugang');
  } catch { /* ohne Speicher */ }
}
// Die kostenlose KI gibt es nicht mehr: einen alten OpenRouter-Zugang vom Gerät löschen
try { if (/openrouter/.test(localStorage.getItem('zeigerleser.zugang') ?? '')) sichere(); } catch { /* ohne Speicher */ }

// --- Zustand -----------------------------------------------------------------------------------
let rolle = 'start';                 // start | kamera | probe | anzeige | laptop
let quelle = null;                   // { el, b, h }
let ecken = B.VOLLBILD, finder = null, finderArt = '', letzte = null, drehung = 0;      // drehung: Handy quer oder kopfüber, erkannt am QR-Code
let gelesen = true, eckModus = false, farbWahl = false, leitung = null, gaeste = 0, ausgaben = 0;
let eingerichtet = false, bekannteForm = null;
let laptop = null, aus = null, drin = false;                    // am Handy: Leitung zum Laptop, dessen Analysefenster und ob die Maus darin ist
let handy = null, handys = 0, handyDa = false, handyPaar = null, bezug = null, fenster = null;   // am Laptop: Leitung zum Handy, Analysefenster
let helfer = false, laptopHilft = false, handyLage = '', handyAusgerichtet = null;            // Claude auf diesem Rechner bereit; am Handy: der Laptop kann Claude fragen
const kiDa = () => !!schluessel() || helfer || laptopHilft;
const liste = $('liste'), schritte = $('schritte'), amLaptop = () => document.body.dataset.ort === 'laptop';
let markenZeit = -1e9, markenSuche = 0, schriftStand = null, schriftTest = false;
const filmt = () => rolle !== 'anzeige' && rolle !== 'laptop';
let formFuer = null, formWert = 1.6;
/** Echtes Seitenverhältnis des gefilmten Bildschirms: von der Einrichtung bekannt oder geschätzt. */
function form() {
  if (bekannteForm && eingerichtet) return bekannteForm;      // sonst würde das ganze Kamerabild in das Format des Laptops gepresst
  if (formFuer !== ecken) { formFuer = ecken; formWert = B.schaetze(ecken, quelle.b, quelle.h).form; }
  return formWert;
}
const szene = new Szene(), arbeit = new B.Arbeitsbild(), zeigerfrei = new Zeigerfrei(), scharf = new Schaerfste(), lesungen = [];
const GROESSE = { zeile: [.62, .15], absatz: [.62, .44], alles: [1, 1] };
const LAGEN = { sucht: 'Maus kurz bewegen', bewegt: 'folgt dem Zeiger', ruht: 'Zeiger ruht', wechsel: 'Seite wechselt' };

const lage = t => {
  const el = fenster?.document.getElementById('f-lage') ?? $('lage');
  if (el.textContent === t) return;
  el.textContent = t;
  if (rolle === 'kamera') laptop?.sende({ art: 'lage', text: t });
};
let meldeUhr;
function melde(text, ms = 5000) {
  clearTimeout(meldeUhr);
  $('meldung').textContent = text ?? ''; $('meldung').hidden = !text;
  if (text && ms) meldeUhr = setTimeout(() => { $('meldung').hidden = true; }, ms);
}
function setzeRolle(r) {
  rolle = r; document.body.dataset.rolle = r; delete document.body.dataset.ort;
  $('anfang').hidden = r !== 'start';
  letzte = null; finder = null; gelesen = true; wirfVorab(); zeigerfrei.vergiss(); scharf.vergiss();
  leerText();
}
function leerText() {
  const t = {
    kamera: 'Beweg die Maus am anderen Rechner kurz hin und her. Bleibt der Zeiger stehen, wird dort gelesen. Du kannst auch im Kamerabild auf eine Stelle tippen.',
    probe: 'Sobald der Zeiger ruht, wird dort gelesen. Beim ersten Mal lädt die Texterkennung einige Megabyte.',
    anzeige: amLaptop() ? laptopText() : 'Hier erscheint, was am anderen Bildschirm gelesen wird.',
  }[rolle];
  $('leer').hidden = !t || (lesungen.length > 0 && !amLaptop());
  if (t) $('leer').firstElementChild.textContent = t;
}

// --- Bildquelle --------------------------------------------------------------------------------
function setzeQuelle(el, b, h) {
  quelle = { el, b, h };
  $('rahmen').style.setProperty('--form', `${b} / ${h}`);
  $('rahmen').style.setProperty('--formzahl', b / h);
  $('video').hidden = el !== $('video'); $('probe').hidden = el === $('video');
  finder = null;
}
function zeigeProbe() {
  szene.bild = $('probe'); szene.x = szene.bild.getContext('2d');
  szene.start = null; szene.spiele(performance.now());
  setzeQuelle($('probe'), 1920, 1080);
  ecken = B.findeBildschirm(quelle.el, 1920, 1080) ?? szene.ecken;
}
async function starteKamera() {
  if (!navigator.mediaDevices?.getUserMedia) return melde('Die Kamera geht nur über eine sichere Adresse (https) oder auf localhost.', 0);
  stoppeKamera();
  try {
    // zoom: true, sonst gibt Chrome den Zoom nicht frei. Der Browser fragt dafür unter Umständen einmal nach.
    const bitte = zoom => navigator.mediaDevices.getUserMedia({ audio: false, video: {
      ...(einst.kamera ? { deviceId: { exact: einst.kamera } } : { facingMode: { ideal: 'environment' } }),
      width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 30 }, ...(zoom && { zoom: true }),
    } });
    let strom;
    try { strom = await bitte(true); } catch (e) { if (e.name !== 'OverconstrainedError' && e.name !== 'TypeError') throw e; strom = await bitte(false); }
    const v = $('video'); v.srcObject = strom;
    await v.play();
    kamera = new Kamera(strom.getVideoTracks()[0]);
    strom.getVideoTracks()[0].addEventListener('ended', () => rolle === 'kamera' && melde('Die Kamera wurde beendet.', 0));
    setzeRolle('kamera'); setzeQuelle(v, v.videoWidth, v.videoHeight);
    ecken = B.VOLLBILD;                              // nicht die Ecken aus der Vorführung: bis zum Einrichten das ganze Bild
    melde(null); wach(); fuelleKameras(); ladeErkennung(); meldeZoom();
    // Die Belichtung braucht einen Moment, erst dann nach dem Bildschirm suchen
    eingerichtet = false; schriftStand = null; markenZeit = -1e9;
    if (bekannteForm) melde('Halte das Handy so, dass es den Laptop-Bildschirm sieht. Den Rest erkennt es selbst.', 8000);
    else setTimeout(() => { if (rolle === 'kamera' && !eingerichtet) sucheEcken(true); }, 900);
  } catch (e) {
    if (einst.kamera && e.name === 'OverconstrainedError') { einst.kamera = ''; sichere(); return starteKamera(); }
    melde(e.name === 'NotAllowedError' ? 'Ohne Kamera-Erlaubnis geht es nicht. Du kannst sie in den Website-Einstellungen des Browsers erteilen.'
      : e.name === 'NotFoundError' ? 'Dieses Gerät hat keine Kamera.' : `Die Kamera startet nicht: ${e.message}`, 0);
  }
}
function stoppeKamera() { kamera = null; meldeZoom(); $('video').srcObject?.getTracks().forEach(t => t.stop()); $('video').srcObject = null; }
async function fuelleKameras() {
  const alle = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId);
  $('kamerawahl').replaceChildren(new Option('Rückkamera oder Standard', ''), ...alle.map((d, i) => new Option(d.label || `Kamera ${i + 1}`, d.deviceId)));
  $('kamerawahl').value = einst.kamera;
}
let sperre;
async function wach() { try { sperre = await navigator.wakeLock?.request('screen'); } catch { /* nicht erlaubt */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && rolle !== 'start') wach(); });

function sucheEcken(vonSelbst = false) {
  const e = B.findeBildschirm(quelle.el, quelle.b, quelle.h);
  if (e) { ecken = B.drehe(e, drehung); finder = null; eingerichtet = true; melde('Bildschirm gefunden. Beweg jetzt kurz die Maus.'); return; }
  melde('Bildschirm nicht sicher erkannt. Öffne diese Seite am Laptop und wähle „Es soll gelesen werden“, oder zieh die Ecken von Hand.', 9000);
  if (vonSelbst) { ecken = [{ x: .1, y: .1 }, { x: .9, y: .1 }, { x: .9, y: .9 }, { x: .1, y: .9 }]; eckenAn(true); }
}

/** Ohne Marken gilt das ganze Kamerabild als Bildschirm. Das Handy liegt meist quer; mit Drehsperre kommt das Kamerabild
 *  dann hochkant, und die Schrift steht darin quer: Texterkennung und Zeigersuche finden nichts. Deshalb wird ein hochkantes
 *  Bild sofort um 90° gedreht, in die Richtung, die der Lagesensor nahelegt (sonst nach rechts). Danach entscheidet die
 *  Texterkennung, ob es so bleibt, andersherum gehört oder doch ungedreht (Handy hochkant gehalten). Ein Bild, dessen
 *  Form schon passt, wird nie gedreht. */
const formVon = q => B.schaetze(q, quelle.b, quelle.h).form;
const sollQuer = () => (bekannteForm ?? 16 / 9) > 1;
const istGanzesBild = () => [0, 1, 2, 3].some(k => B.drehe(B.VOLLBILD, k).every((p, i) => Math.abs(p.x - ecken[i].x) < 1e-6 && Math.abs(p.y - ecken[i].y) < 1e-6));
let schwere = null;                                // Richtung der Schwerkraft in Grad, 0 = Handy aufrecht, 90 = quer, linke Seite unten
addEventListener('devicemotion', e => {
  const g = e.accelerationIncludingGravity;
  if (g?.x != null && g?.y != null && Math.hypot(g.x, g.y) > 4) schwere = Math.atan2(g.x, g.y) * 180 / Math.PI;
}, { passive: true });
const sensorDrehung = () => schwere == null || (screen.orientation?.angle ?? 0) !== 0 ? null : Math.abs(schwere - 90) < 35 ? 1 : Math.abs(schwere + 90) < 35 ? 3 : null;
let richtungZeit = -1e9, richtungLaeuft = false, richtung = { fuer: '', gedreht: 0, fertig: false, sicher: false, versuche: 0 };
function richtungStand() {
  const fuer = `${quelle.b}x${quelle.h}`;
  if (richtung.fuer !== fuer) richtung = { fuer, gedreht: 0, fertig: false, sicher: false, versuche: 0 };
  return richtung;
}
const ohneMarken = () => !eingerichtet && !eckModus && !!quelle;
async function pruefeRichtung(t) {
  if (!ohneMarken() || richtungLaeuft) return;
  const stand = richtungStand();
  if (!stand.gedreht && !stand.fertig && (formVon(ecken) > 1) !== sollQuer()) {              // hochkant: sofort drehen
    const k = sensorDrehung() ?? 1;
    ecken = B.drehe(ecken, k); Object.assign(stand, { gedreht: k, sicher: sensorDrehung() != null });
    finder = null; letzte = null; letzteSignatur = null; zeigerfrei.vergiss(); scharf.vergiss(); wirfVorab();
    return;
  }
  if (!stand.gedreht || stand.fertig || t - richtungZeit < (stand.versuche < 6 ? 3000 : 15000)) return;
  const basis = ecken, zurueck = (4 - stand.gedreht) % 4;
  richtungZeit = t; richtungLaeuft = true;
  try {
    const messe = async () => {
      const w = [];
      for (const k of [0, 2, zurueck]) {                                           // so wie jetzt, andersherum, ungedreht
        const q = B.drehe(basis, k), r = await lies(B.entzerre(quelle.el, quelle.b, quelle.h, q, { u0: 0, v0: 0, u1: 1, v1: 1 }, 1100, formVon(q)), true);      // genügt, gemessen an echten Bildern
        w[k] = (r.text.match(/\p{L}/gu) ?? []).length * Math.max(0, r.guete) / 100;      // gelesene Buchstaben, gewichtet mit der Sicherheit
      }
      const [k, a, b] = [0, 2, zurueck].sort((i, j) => w[j] - w[i]);
      if (k === 0) return w[0] >= 8 ? 0 : -1;                                        // so wie jetzt liest es sich am besten
      return w[k] >= 6 && w[k] >= Math.max(w[a], w[b]) * 2 + 2 ? k : -1;
    };
    const k = await messe(), k2 = k < 0 ? k : await messe();
    if (eingerichtet || ecken !== basis) return;
    if (k < 0 || k2 !== k) { stand.versuche++; return; }
    stand.fertig = true;
    if (k === 0) return;
    ecken = B.drehe(basis, k); finder = null; letzte = null; letzteSignatur = null; zeigerfrei.vergiss(); scharf.vergiss(); wirfVorab();
    melde(k === 2 ? 'Das Bild stand auf dem Kopf, jetzt ist es richtig herum.' : 'Das Handy wird hochkant gehalten, das Bild bleibt ungedreht.', 6000);
  } catch (f) { console.warn('Ausrichtung nach der Schrift:', f); } finally { richtungLaeuft = false; }
}
/** Dem Laptop sagen, ob das Handy auf dessen Bildschirm ausgerichtet ist. */
let gemeldetAusgerichtet = null;
function meldeAusrichtung(immer = false) {
  if (laptop && (immer || eingerichtet !== gemeldetAusgerichtet) && laptop.sende({ art: 'ausgerichtet', ja: eingerichtet })) gemeldetAusgerichtet = eingerichtet;
}

// --- Ausschnitt --------------------------------------------------------------------------------
function rohfeld(art) {
  const [b, h] = GROESSE[art], x = letzte?.x ?? .5, y = letzte?.y ?? .5;
  const u0 = Math.max(0, Math.min(1 - b, x - b / 2)), v0 = Math.max(0, Math.min(1 - h, y - h / 2));
  const vx = letzte?.versatz.x ?? 0, vy = letzte?.versatz.y ?? 0;
  return { r: { u0: u0 + vx, v0: v0 + vy, u1: u0 + b + vx, v1: v0 + h + vy }, x, y, vx, vy };
}
function ausschnitt(art = einst.bereich) {
  let { r, x, y, vx, vy } = rohfeld(art);
  if (art !== 'alles' && arbeit.grau && letzte?.zustand !== 'bewegt') r = B.anLuecken(arbeit, r);
  const da = letzte?.x != null;
  return { r, x: da ? (x + vx - r.u0) / (r.u1 - r.u0) : null, y: da ? (y + vy - r.v0) / (r.v1 - r.v0) : null };
}

// --- Hauptschleife -----------------------------------------------------------------------------
let lupeZeit = 0;
function schleife() {
  const t = performance.now();
  try {
    if (rolle === 'start' || rolle === 'probe') szene.spiele(t);
    if (quelle && filmt() && (quelle.el !== $('video') || quelle.el.readyState >= 2)) {
      const v = quelle.el;
      if (v === $('video') && v.videoWidth && (v.videoWidth !== quelle.b || v.videoHeight !== quelle.h)) {   // Handy gedreht
        setzeQuelle(v, v.videoWidth, v.videoHeight); eingerichtet = false;
        if (!bekannteForm) sucheEcken(true);
      }
      if (rolle === 'kamera') { pruefeMarken(t); meldeAusrichtung(); pruefeRichtung(t); }
      if (!eckModus) verfolge(t);
      zeichneOben();
    }
  } catch (e) { console.error(e); }
  const dauer = performance.now() - t; durchgang += (Math.min(1000, dauer) - durchgang) * .1;
  globalThis.__zlTakt?.push(Math.round(dauer), feinStufe);                // nur für Tests: Dauer eines Durchgangs, Stufe
  setTimeout(schleife, Math.max(8, 70 - (performance.now() - t)));
}
/** Feine Stufen für die Suche ohne Marken. Ist das Handy zu langsam, eine Stufe gröber: lieber genug Bilder je Sekunde. */
const FEIN = [1280 * 720, 1024 * 576, 800 * 450];
let feinStufe = 0, stufeSeit = 0, durchgang = 70;
function passeFeinAn(t) {
  if (t - stufeSeit < 4000) return;
  if (durchgang > 160 && feinStufe < FEIN.length - 1) { feinStufe++; stufeSeit = t; }
  else if (feinStufe > 0 && durchgang * FEIN[feinStufe - 1] / FEIN[feinStufe] < 110) { feinStufe--; stufeSeit = t; }
}
function verfolge(t) {
  if (t - markenZeit < 2500) { lage('Einrichten'); finder = null; letzte = null; gelesen = true; return; }
  if (markenZeit > 0) beendeEinrichtung();
  zeigerfrei.fange(quelle.el, quelle.b, quelle.h, t, letzte?.zustand === 'ruht');
  const still = rolle !== 'start' && !drin && letzte && (letzte.zustand === 'ruht' || letzte.zustand === 'sucht');
  if (still) {
    const { r } = rohfeld(einst.bereich), weit = .22 * (r.v1 - r.v0) + .03;             // Platz, falls der Ausschnitt an eine Lücke rückt
    scharf.fange(quelle.el, quelle.b, quelle.h, ecken, { u0: -.02, u1: 1.02, v0: r.v0 - weit, v1: r.v1 + weit }, { u: (letzte.x ?? .5) + letzte.versatz.x, v: (letzte.y ?? .5) + letzte.versatz.y }, t);
  }
  // Ohne Marken zeigt das ganze Kamerabild auch Rand und Tisch, und der Mauszeiger hebt sich im echten Kamerabild kaum ab
  // (gemessen: Füllung etwa 20 heller, Rand etwa 35 dunkler als die Seite). Dann feiner hinsehen und empfindlicher suchen.
  const fein = rolle === 'kamera' && !eingerichtet;
  if (fein) passeFeinAn(t);
  arbeit.flaeche = fein ? FEIN[feinStufe] : 640 * 360;
  const a = arbeit.hole(quelle.el, quelle.b, quelle.h, ecken, form());
  const nachFarbe = rolle === 'kamera' && einst.suche === 'farbe' && einst.farbe, art = nachFarbe ? 'farbe' + einst.farbe : fein ? 'bewegung-fein' : 'bewegung';
  if (!finder || finder.b !== a.b || finder.h !== a.h || finderArt !== art) {
    const alt = finder?.pos && { x: finder.pos.x / finder.b, y: finder.pos.y / finder.h };
    finder = nachFarbe ? new FarbFinder(a.b, a.h, einst.farbe) : new BewegungsFinder(a.b, a.h, fein ? { grund: 4, masse: 30, zelle: 12 } : {});
    finderArt = art;
    if (alt) finder.setzeHand(alt.x, alt.y, t - 1000);
  }
  finder.aus = aus;
  letzte = finder.schritt(a.grau, t, a.farbe);
  if (rolle === 'start') return;
  if (letzte.zustand === 'bewegt' || (letzte.stabil && letzte.x != null)) gelesen = false;
  if (drin) gelesen = true;                                                 // Maus steht über der Analyse, nicht über der Seite
  if (letzte.stabil || letzte.zustand === 'wechsel') { zeigerfrei.vergiss(); seiteSeit = t; }
  else if (letzte.zustand === 'bewegt' || letzte.zustand === 'ruht') zeigerfrei.behalte(ecken, letzte, t, letzte.zustand === 'ruht');
  if (letzte.stabil || (letzte.zustand !== 'ruht' && letzte.zustand !== 'sucht')) scharf.vergiss(); else if (still) scharf.behalte(letzte);
  // Schon während der Wartezeit vorlesen: Bleibt der Zeiger stehen, ist der Text dann meist gleich da
  const ruht = letzte.zustand === 'ruht' ? Math.min(letzte.ruhe, t - seiteSeit) : 0, weile = einst.weile * 1000;
  if (gelesen || !ruht) wirfVorab();
  else if (ruht >= weile) { gelesen = true; lese(); }
  else if (!liest && (vorab ? vorab.guete != null && lohntNeu(vorab, vorab.guete) : ruht >= Math.min(350, weile / 2))) {
    wirfVorab(); vorab = nimmAuf();
    if (!vorab.verdeckt && !B.istLeer(vorab.sig, true) && B.unterschied(vorab.sig, letzteSignatur) >= 2.2) erkenne(vorab).catch(() => { /* meldet sich beim Lesen */ });
  }
  lage(liest && letzte.zustand === 'ruht' ? 'liest …' : LAGEN[letzte.zustand]);
  if (gaeste && t - lupeZeit > 500) { lupeZeit = t; sendeLupe(); }
}

// --- Einrichten am Laptop --------------------------------------------------------------------------
let seiteNeu = false, kamera = null, verdacht = null;
const weitester = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));

/** Handy: hält nach den vier Marken Ausschau. Tauchen sie später wieder auf, richtet es sich neu ein. */
function pruefeMarken(t) {
  const offen = !eingerichtet || t - markenZeit < 3000;
  if (letzte?.zustand === 'wechsel' || letzte?.stabil) seiteNeu = true;         // nur dann können Marken aufgetaucht sein
  if (!(offen || seiteNeu) || t - markenSuche < 900 || letzte?.zustand === 'bewegt' || letzte?.zustand === 'wechsel') return;
  if (kamera?.stelltEin(t)) return;
  markenSuche = t; seiteNeu = false;
  const neu = B.findeMarken(quelle.el, quelle.b, quelle.h, undefined, drehung);
  if (!neu) { verdacht = null; kamera?.verfehlt(t); return; }
  if (neu.ausQr && neu.drehung !== drehung) { drehung = neu.drehung; seiteNeu = true; }
  if (!offen) {                                                                 // mitten im Betrieb: erst glauben, wenn sie zweimal an derselben Stelle stehen
    const erst = verdacht; verdacht = neu; seiteNeu = true;
    if (!erst || weitester(erst, neu) > .02) return;
  }
  verdacht = null;
  if (kamera?.passeAn(neu, t)) { melde('Marken gefunden. Ich zoome näher heran …', 0); return; }
  kamera?.getroffen();
  const weit = weitester(ecken, neu);
  ecken = weit > .015 ? neu : ecken.map((p, i) => ({ x: p.x * .6 + neu[i].x * .4, y: p.y * .6 + neu[i].y * .4 }));
  if (eckModus) eckenAn(false);
  if (!eingerichtet || weit > .015) schriftStand = null;
  eingerichtet = true; markenZeit = t;
  if (!schriftStand && !schriftTest) pruefeSchrift();
}
async function pruefeSchrift() {
  schriftTest = true; melde('Marken gefunden. Ich prüfe, wie klein die Schrift sein darf …', 0);
  laptop?.sende({ art: 'stand', stufe: 'prueft' });
  const fuer = ecken;
  try {
    const stand = {};
    for (const seite of ['links', 'rechts']) {
      const c = B.entzerre(quelle.el, quelle.b, quelle.h, ecken, SCHRIFTPROBE[seite], 1500, form());
      stand[seite] = kleinsteSchrift((await lies(c)).text, SCHRIFTPROBE[seite].worte);
    }
    if (weitester(fuer, ecken) < .02) {
      schriftStand = stand; melde(einrichtungsText(stand, !!kamera?.grenzen), 0); laptop?.sende({ art: 'stand', stufe: 'fertig', ...stand });
      if (Math.max(stand.links, stand.rechts) > 20) setTimeout(() => { schriftStand = null; }, 2500);   // weiter versuchen
    }
  } catch (e) { console.error(e); melde('Die Schriftprobe hat nicht geklappt. Internet prüfen.'); schriftStand = { links: 99, rechts: 99 }; }
  schriftTest = false;
}
function beendeEinrichtung() {
  markenZeit = -1e9;
  melde('Eingerichtet. Beweg jetzt kurz die Maus.');
}

/** Nachrichten vom Laptop, der gefilmt wird. */
function vomLaptop(d) {
  if (d.art === 'feld') {
    const z = d.feld && ['u0', 'v0', 'u1', 'v1'].map(k => Number(d.feld[k]));
    aus = z && z.every(Number.isFinite) ? { u0: z[0], v0: z[1], u1: z[2], v1: z[3] } : null;
    drin = !!d.drin;
  } else if (d.art === 'marken') {
    eingerichtet = false; schriftStand = null; markenZeit = -1e9; skaliereEcken(kamera?.zurueck() ?? 1);
    melde('Richte das Handy so aus, dass alle vier Marken im Bild sind.', 0);
  } else if (d.art === 'helfer') laptopHilft = !!d.da;
  else if (d.art === 'zoom') zoome(Math.max(.5, Math.min(2, Number(d.faktor) || 1)));
  else if (d.art === 'claude') wartend.get(d.nr)?.(d);
  else if (d.art === 'ende') trenneLaptop();
  else beiAuftrag(d);
}
function trenneLaptop() { laptop?.schliesse(); laptop = null; aus = null; drin = false; laptopHilft = false; }

// --- Zoom von Hand ------------------------------------------------------------------------------
/** Zoomen ist ein Ausschnitt aus der Bildmitte: Die Ecken des Bildschirms rücken um denselben Faktor nach außen. */
function skaliereEcken(k) {
  if (k === 1) return;
  if (!istGanzesBild()) ecken = ecken.map(p => ({ x: .5 + (p.x - .5) * k, y: .5 + (p.y - .5) * k }));      // ohne Marken bleibt es das ganze Bild
  zeigerfrei.vergiss(); scharf.vergiss(); wirfVorab(); meldeZoom();
}
/** Am Handy (Knöpfe, zwei Finger) oder vom Laptop aus. Sind die Marken zu sehen, werden sie danach neu gesucht. */
function zoome(faktor) {
  if (!kamera?.grenzen) return;
  const k = kamera.vonHand(kamera.zoom * faktor, performance.now());
  if (k === 1) return meldeZoom();
  skaliereEcken(k); seiteNeu = true; schriftStand = null;
}
const zahl = n => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
function meldeZoom() {
  const z = kamera?.info();
  $('zoomfeld').hidden = !z || rolle !== 'kamera';
  if (z) { $('zoomwert').textContent = `${zahl(z.jetzt)}×`; $('b-zweg').disabled = z.jetzt <= z.min + .01; $('b-zhin').disabled = z.jetzt >= z.max - .01; }
  $('kamera-info').textContent = !quelle || rolle !== 'kamera' ? '' : `Kamerabild ${quelle.b} × ${quelle.h} Pixel. ${z ? `Zoom ${zahl(z.min)}× bis ${zahl(z.max)}×, jetzt ${zahl(z.jetzt)}×.` : 'Zoomen lässt dieser Browser nicht zu, dann hilft nur näher herangehen.'}`;
  laptop?.sende({ art: 'zoom', ...(z ?? {}) });
}
$('b-zhin').onclick = () => zoome(ZOOMSTUFE);
$('b-zweg').onclick = () => zoome(1 / ZOOMSTUFE);
// Zwei Finger auseinander oder zusammen
const finger = new Map(); let kneifen = null, gekniffen = -1e9;
const abstand = () => { const [a, b] = [...finger.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
oben.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'touch' || eckModus) return; finger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (finger.size === 2) kneifen = abstand(); });
oben.addEventListener('pointermove', ev => {
  if (!finger.has(ev.pointerId)) return;
  finger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (finger.size !== 2 || !kneifen) return;
  const k = abstand() / kneifen;
  if (k > 1.12 || k < 1 / 1.12) { zoome(k); kneifen = abstand(); gekniffen = performance.now(); }
});
for (const art of ['pointerup', 'pointercancel']) oben.addEventListener(art, ev => { finger.delete(ev.pointerId); if (finger.size < 2) kneifen = null; });

// --- Der Laptop selbst -----------------------------------------------------------------------------
/** Merkt sich Kennung und Geheimnis bis zum Schließen des Tabs, damit Neuladen die Kopplung nicht löst. */
function paarFuer(name) {
  let p = null;
  try { p = JSON.parse(sessionStorage.getItem(name)); } catch { /* ohne Speicher */ }
  p ??= { kennung: zufall(16), geheim: zufall(20) };
  try { sessionStorage.setItem(name, JSON.stringify(p)); } catch { /* ohne Speicher */ }
  return p;
}
/** Das Handy braucht das Seitenverhältnis des ganzen Bildschirms, deshalb bei jeder Größenänderung neu. */
async function maleQr() {
  const ganz = innerHeight >= screen.height * .97;
  $('e-stand').textContent = handys ? 'QR-Code gescannt, das Handy ist verbunden. Es sucht die vier Marken …' : ganz ? 'Wartet auf das Handy …' : 'Drück F11, damit diese Seite den ganzen Bildschirm füllt.';
  $('b-efertig').textContent = handyDa ? 'Analyse anzeigen' : 'Schließen';
  $('e-qr').innerHTML = await qrSvg(`${location.origin}${location.pathname}#filmen-${handyPaar.kennung}-${handyPaar.geheim}-${innerWidth}x${innerHeight}`);
}
addEventListener('resize', () => { if (rolle === 'laptop') maleQr().catch(() => {}); else if (amLaptop()) leerText(); });

/** Laptop: zeigt Marken, QR-Code und Schriftprobe im Vollbild. */
let weiterUhr, handyZoom = null;
function maleHandyZoom() {
  $('e-zoom').hidden = !handys; $('b-ezweg').hidden = $('b-ezhin').hidden = !handyZoom;
  $('e-zoomtext').textContent = handyZoom ? `Zoom am Handy: ${zahl(handyZoom.jetzt)}×` : 'Dieser Handy-Browser lässt keinen Zoom zu. Ist die Schrift zu klein, stell das Handy näher heran.';
  if (handyZoom) { $('b-ezweg').disabled = handyZoom.jetzt <= handyZoom.min + .01; $('b-ezhin').disabled = handyZoom.jetzt >= handyZoom.max - .01; }
}
$('b-ezhin').onclick = () => handy?.sende({ art: 'zoom', faktor: ZOOMSTUFE });
$('b-ezweg').onclick = () => handy?.sende({ art: 'zoom', faktor: 1 / ZOOMSTUFE });
async function richteLaptopEin() {
  clearTimeout(weiterUhr);
  document.documentElement.requestFullscreen?.().catch(() => { /* dann eben mit F11 */ });
  fenster?.close();
  setzeRolle('laptop'); $('einrichten').hidden = false; wach();
  handyPaar ??= paarFuer('zeigerleser.laptop');
  handy?.sende({ art: 'marken' }); meldeFeld();
  try {
    await maleQr();
    if (handy) return;
    const l = await oeffne({ ...handyPaar,
      melde: n => {
        handys = n; handyDa ||= n > 0;
        if (n) { meldeFeld(true); meldeHelfer(); }
        else for (const e of lesungen) if (e.denkt && e.fern) { e.denkt = false; male(e); }
        maleHandyZoom();
        if (rolle === 'laptop') maleQr().catch(() => {});
        else if (amLaptop()) lage(n ? 'Handy verbunden' : 'Handy getrennt, es verbindet sich wieder …');
      },
      beiNachricht: d => {
        if (d.art !== 'stand') return vonKamera(d);
        bezug = messeBezug();                      // genau jetzt hat das Handy die Ecken dieser Fläche
        $('e-stand').textContent = d.stufe === 'fertig' ? einrichtungsText({ links: Number(d.links), rechts: Number(d.rechts) }, !!handyZoom) : 'Marken gefunden. Das Handy prüft die Schrift …';
        clearTimeout(weiterUhr);
        if (d.stufe === 'fertig' && Math.max(d.links, d.rechts) <= 20) weiterUhr = setTimeout(schliesseEinrichtung, 1400);      // lesbar: von selbst zur Live-Anzeige
      },
    });
    if (rolle === 'laptop' || amLaptop()) { handy = l; pruefeHelfer(); } else l.schliesse();
  } catch (e) { $('e-stand').textContent = e.message; }
}
/** Einrichtung verlassen: mit gekoppeltem Handy zur Analyse, sonst zurück zum Anfang. */
function schliesseEinrichtung(mitFenster) {
  if (rolle !== 'laptop') return;
  clearTimeout(weiterUhr);
  $('einrichten').hidden = true;
  if (handyDa) {
    setzeRolle('anzeige'); document.body.dataset.ort = 'laptop'; leitung = handy;
    if (mitFenster === true) oeffneFenster();               // braucht den frischen Klick, deshalb vor allem anderen
    lage(handys ? 'Handy verbunden' : 'Handy getrennt, es verbindet sich wieder …'); zeigeLaptop(); meldeFeld();
  } else { trenneHandy(); sperre?.release?.(); setzeRolle('start'); zeigeProbe(); lage('Vorführung'); }
  if (document.fullscreenElement) document.exitFullscreen();
}
// Endet das Vollbild, bevor ein Handy verbunden war, bleibt die Einrichtung offen: Manche Browser brechen es von selbst ab. Ein weiteres Esc schließt sie.
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement || rolle !== 'laptop') return;
  if (handyDa) schliesseEinrichtung(); else maleQr().catch(() => {});
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.fullscreenElement) schliesseEinrichtung(); });
function trenneHandy() {
  const h = handy;
  h?.sende({ art: 'ende' }); setTimeout(() => h?.schliesse(), 400);      // die Nachricht noch hinauslassen
  handy = null; handys = 0; handyDa = false; handyPaar = null; bezug = null;
  fenster?.close();
  try { sessionStorage.removeItem('zeigerleser.laptop'); } catch { /* ohne Speicher */ }
}

// Die Analyse steht auf genau dem Bildschirm, den das Handy filmt. Deshalb erfährt es laufend, wo sie liegt
// und ob die Maus darüber steht: Dort sucht es keinen Zeiger und liest nichts.
const drinnen = new Set();
let letztesFeld = '';
const messeBezug = () => document.fullscreenElement || innerHeight >= screen.height * .97
  ? { x: screenX, y: screenY, b: screen.width, h: screen.height }
  : { x: screenX + (outerWidth - innerWidth) / 2, y: screenY + outerHeight - innerHeight, b: innerWidth, h: innerHeight };
function feldVon(w) {
  const k = z => Math.max(0, Math.min(1, z)), x = (w.screenX - bezug.x) / bezug.b, y = (w.screenY - bezug.y) / bezug.h;
  const f = { u0: k(x), v0: k(y), u1: k(x + w.outerWidth / bezug.b), v1: k(y + w.outerHeight / bezug.h) };
  return f.u1 - f.u0 > .005 && f.v1 - f.v0 > .005 ? f : null;
}
function meldeFeld(immer = false) {
  if (!handys || !bezug) return;
  const w = amLaptop() ? fenster ?? (document.hidden ? null : window) : null;
  const d = { art: 'feld', feld: w && feldVon(w), drin: amLaptop() && drinnen.size > 0 }, text = JSON.stringify(d);
  if (immer || text !== letztesFeld) { letztesFeld = text; handy?.sende(d); }
}
setInterval(meldeFeld, 500);
function horche(w) {
  const z = w.document.documentElement;
  z.addEventListener('mouseenter', () => { drinnen.add(w); meldeFeld(); });
  z.addEventListener('mouseleave', () => { drinnen.delete(w); meldeFeld(); });
}
horche(window);
document.addEventListener('visibilitychange', () => { if (document.hidden) drinnen.delete(window); meldeFeld(); });

/** Zieht die Karten in ein kleines Fenster um, das über allen anderen bleibt (Chrome und Edge am Computer). */
async function oeffneFenster() {
  if (fenster || !window.documentPictureInPicture) return;
  let w;
  try { w = await window.documentPictureInPicture.requestWindow({ width: 380, height: 460 }); } catch (e) { console.warn(e); return; }
  if (!amLaptop()) return w.close();
  const d = w.document, stand = $('lage').textContent;
  d.documentElement.lang = 'de'; d.title = 'Zeigerleser'; d.body.className = 'fenster';
  d.documentElement.style.colorScheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  for (const l of document.querySelectorAll('link[rel=stylesheet]')) d.head.append(Object.assign(d.createElement('link'), { rel: 'stylesheet', href: l.href }));
  const z = Object.assign(d.createElement('p'), { id: 'f-lage', textContent: stand }); z.setAttribute('role', 'status');
  d.body.append(z, schritte, liste);
  lage('Analyse im kleinen Fenster'); fenster = w;
  horche(w); zeigeLaptop(); zeigeMehr(); meldeFeld();
  w.addEventListener('pagehide', () => {
    fenster = null; drinnen.delete(w); $('leer').after(liste); $('laptopfeld').prepend(schritte);
    if (amLaptop()) { lage(z.textContent); zeigeLaptop(); }
    meldeFeld();
  });
}
function zeigeLaptop() { $('b-fenster').hidden = !!fenster || !window.documentPictureInPicture; leerText(); maleSchritte(); }
/** Die drei Zeilen am Laptop: was das Handy gerade tut und wo die KI-Prüfung steht. */
function maleSchritte() {
  if (!amLaptop()) return;
  const e = lesungen.find(x => x.gefragt || x.antwort || x.denkt || x.fehler), liestGerade = lesungen[0]?.text === null || /^liest/.test(handyLage);
  const zeile = (id, stand, text) => { const z = schritte.querySelector(`[data-schritt=${id}]`); z.dataset.stand = stand; z.querySelector('dd').textContent = text; };
  zeile('handy', handys ? 'fertig' : 'fehler', !handys ? 'getrennt, verbindet sich wieder …'
    : handyAusgerichtet === false ? 'verbunden, ohne Marken: nimmt das ganze Kamerabild und richtet es selbst aus' : 'verbunden und ausgerichtet');
  zeile('lesen', !handys ? 'offen' : liestGerade ? 'laeuft' : 'fertig', !handys ? '' : liestGerade ? 'liest die Stelle an der Maus …' : handyLage || 'wartet auf die Maus');
  zeile('ki', !e ? 'offen' : e.denkt ? 'laeuft' : e.fehler ? 'fehler' : 'fertig', !e ? 'wartet auf eine Frage' : e.denkt ? e.stand || 'prüft …' : e.fehler ? 'ohne Antwort, siehe unten' : `beantwortet${e.von ? ` von ${e.von}` : ''}`);
}
function zeigeMehr() { $('mehr').checked = einst.mehr; for (const b of [document.body, fenster?.document.body]) b?.toggleAttribute('data-mehr', einst.mehr); }
/** Claude auf diesem Rechner: nachsehen, ob das Hilfsprogramm läuft, und dem Handy Bescheid geben. */
async function pruefeHelfer() {
  const b = $('b-helfer'), t = $('helfer-lage');
  b.textContent = einst.helfer ? 'Ausschalten' : 'Einschalten';
  if (!einst.helfer) { helfer = false; t.textContent = 'Claude auf diesem Rechner, über den Helfer'; $('helfer-hilfe').hidden = true; return meldeHelfer(); }
  t.textContent = 'Claude auf diesem Rechner wird gesucht …';
  const da = await helferDa(); if (!einst.helfer) return;
  helfer = da; $('helfer-hilfe').hidden = da;
  t.textContent = da ? 'Claude auf diesem Rechner ist bereit und beantwortet die Fragen.' : 'Claude auf diesem Rechner ist nicht erreichbar.';
  meldeHelfer();
}
const meldeHelfer = () => { if (handys) handy?.sende({ art: 'helfer', da: helfer }); };
function laptopText() {
  const t = fenster ? 'Die Analyse läuft im kleinen Fenster. Es bleibt immer im Vordergrund, du kannst es verschieben und vergrößern. Lass diesen Tab offen und wechsle zu dem, was gelesen werden soll.'
    : window.documentPictureInPicture ? 'Halt die Maus bei einer Frage kurz still. Die Antwort erscheint dann hier. Mit „Kleines Fenster“ bleibt die Analyse über allen anderen Fenstern sichtbar.'
      : 'Hier erscheint, was das Handy liest. Leg dieses Fenster neben das, was gelesen werden soll. Wo es zu sehen ist, wird nicht gelesen.';
  return innerHeight >= screen.height * .97 && !document.fullscreenElement ? `${t} Mit F11 verlässt du das Vollbild.` : t;
}

$('einrichten').insertAdjacentHTML('afterbegin', [[0, 0], [1, 0], [1, 1], [0, 1]].map(([r, u]) => {
  const { a, b } = B.MARKEN;
  return `<svg viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" style="left:${(r ? 1 - a : a) * 100}%;top:${(u ? 1 - b : b) * 100}%"><path d="M0 0h7v7H0z"/><path fill="#fff" d="M1 1h5v5H1z"/><path d="M2 2h3v3H2z"/></svg>`;
}).join(''));
for (const seite of ['links', 'rechts']) $('einrichten').querySelector(`.${seite}`).append(...SCHRIFTPROBE[seite].worte.map((w, i) => {
  const z = document.createElement('div'); z.textContent = w; z.style.fontSize = `${SCHRIFTPROBE.px[i]}px`; return z;
}));

// --- Lesen -------------------------------------------------------------------------------------
let liest = false, wartet = null, letzteSignatur = null, vorab = null, seiteSeit = -1e9;
const guteSchaerfe = [], gedaechtnis = new Gedaechtnis();      // Schärfe gut gelesener Aufnahmen; Antworten je Frage
/** Nicht mit toBlob: Das stellt Chrome hinten an, solange die Kameraauswertung läuft, oft über eine Sekunde. */
const alsJpeg = (c, guete = .86) => Uint8Array.from(atob(c.toDataURL('image/jpeg', guete).split(',')[1]), z => z.charCodeAt(0));

function ladeErkennung() {
  return bereite(f => { if (f < 1) melde(`Texterkennung wird geladen … ${Math.round(f * 100)} %`); })
    .then(() => { if (/geladen/.test($('meldung').textContent)) melde(null); })
    .catch(e => { console.error(e); melde('Die Texterkennung lädt nicht. Internet prüfen und erneut versuchen.', 0); });
}
/** Nimmt auf, was am Zeiger steht: das schärfste Bild der letzten Sekunde, sonst das jetzige. */
function nimmAuf() {
  const bereich = einst.bereich, a = ausschnitt(bereich), bilder = scharf.nimm(ecken, a.r, letzte, performance.now());
  const auf = { bereich, a, bilder, s: bilder[0]?.s ?? 0, versatz: letzte?.versatz ?? { x: 0, y: 0 }, text: null, guete: null, x: letzte?.x, y: letzte?.y, seite: seiteSeit };
  const { c, verdeckt } = schneide(auf, bilder[0] ?? { bild: quelle.el, b: quelle.b, h: quelle.h, ecken, fuer: ecken, pos: letzte });
  return Object.assign(auf, { c, verdeckt, sig: B.signatur(c) });
}
/** Entzerrt eine Aufnahme auf den Ausschnitt: ohne den Zeiger selbst und ohne das eigene Analysefenster. */
function schneide({ bereich, a, versatz }, { bild, b = bild.width, h = bild.height, ecken: e, fuer, pos }) {
  const v = pos?.versatz ?? versatz, dx = v.x - versatz.x, dy = v.y - versatz.y, r = { u0: a.r.u0 + dx, u1: a.r.u1 + dx, v0: a.r.v0 + dy, v1: a.r.v1 + dy };
  const c = B.entzerre(bild, b, h, e, r, bereich === 'alles' ? 2200 : 1250, form());
  const verdeckt = !!aus && B.decke(c, r, { u0: aus.u0 + v.x, v0: aus.v0 + v.y, u1: aus.u1 + v.x, v1: aus.v1 + v.y }) > .85;
  if (pos?.x != null) zeigerfrei.raeume(c, r, fuer, pos, form(), einst.suche === 'farbe');
  return { c, verdeckt };
}
const erkenne = auf => (auf.text ??= lies(auf.c, auf.bereich === 'alles').then(r => { auf.guete = r.guete; return r; }));
function wirfVorab() { if (vorab) scharf.gibZurueck(vorab.bilder); vorab = null; }
/** Unsicher gelesen, und inzwischen liegt ein deutlich schärferes Bild vor? */
const lohntNeu = (auf, guete) => guete < 90 && scharf.beste(performance.now()) > auf.s * (guete < 80 ? 1.15 : 1.5);
/** Unsicher gelesen? Gibt es inzwischen ein schärferes Bild, dann das; sonst alle Aufnahmen zusammen entschärfen. */
async function besserLesen(auf, l) {
  let erg = await erkenne(auf), entschaerft = false;
  const daneben = () => drin || letzte?.zustand !== 'ruht' || auf.seite !== seiteSeit || Math.hypot(letzte.x - auf.x, letzte.y - auf.y) > .01;
  for (let i = 0; i < 4 && erg.guete < 90; i++) {
    if (auf.x != null && !daneben() && lohntNeu(auf, erg.guete)) {
      const neu = nimmAuf(), b = await erkenne(neu);
      scharf.gibZurueck(auf.bilder); auf = neu; entschaerft = false;
      if (b.guete > erg.guete) { erg = b; l.bild = await alsJpeg(neu.c); l.neuesBild = true; }
    } else if (erg.guete < 80 && !entschaerft && auf.bilder.length && auf.bereich !== 'alles') {
      entschaerft = true;
      const b = await liesEntschaerft(auf.bilder.map(s => schneide(auf, s).c));
      if (b && b.guete > erg.guete + 3) { erg = b; l.bild = await alsJpeg(b.bild); l.neuesBild = true; }
    } else break;
  }
  scharf.gibZurueck(auf.bilder);
  return erg;
}

async function lese(vonHand = false) {
  if (!quelle || rolle === 'start' || !filmt()) return;
  if (liest) { wartet = { vonHand: vonHand || !!wartet?.vonHand }; return; }
  liest = true;
  let auf = null;
  try {
    if (!vonHand && vorab?.bereich === einst.bereich) { auf = vorab; vorab = null; } else { wirfVorab(); auf = nimmAuf(); }
    const { a, c, sig } = auf;
    if (auf.verdeckt) { if (vonHand) melde('Dort steht die Analyse selbst. Beweg die Maus auf das, was gelesen werden soll.'); return; }
    if (B.istLeer(sig, !vonHand)) { if (vonHand) melde('An dieser Stelle steht kein Text.'); return; }   // spart mehrere Sekunden vergebliche Texterkennung
    if (!vonHand && B.unterschied(sig, letzteSignatur) < 2.2) return;      // steht schon da
    letzteSignatur = sig;
    const l = { id: zufall(8), zeit: Date.now(), bild: await alsJpeg(c), text: null, guete: 0, x: a.x, y: a.y, hand: vonHand };
    verteile(l);
    const erg = await besserLesen(auf, l), s = Math.max(auf.s, scharf.beste(performance.now()));
    // Nichts Sicheres gelesen und viel unschärfer als sonst: nicht an die KI, gleich noch einmal lesen
    if (!unlesbar(erg)) { guteSchaerfe.push(s); guteSchaerfe.splice(0, guteSchaerfe.length - 12); }
    else if (!vonHand && zuUnscharf(s, guteSchaerfe)) { l.unscharf = true; letzteSignatur = null; setTimeout(() => { if (letzte?.zustand === 'ruht') lese(); }, 1500); }
    Object.assign(l, { text: erg.text, guete: erg.guete, frage: frageBei(erg.zeilen ?? [], hoeheBei(erg.neigung, a.x, a.y)) });      // schräg gefilmt: der Maus entlang der Zeile folgen
    verteile(l);
  } catch (e) {
    console.error(e); melde('Das Lesen hat nicht geklappt. Internet prüfen und erneut versuchen.');
  } finally {
    if (auf) scharf.gibZurueck(auf.bilder);
    liest = false;
    if (wartet) { const w = wartet; wartet = null; if (w.vonHand || !drin) lese(w.vonHand); }
  }
}
const anAlle = d => { if (gaeste) leitung?.sende(d); laptop?.sende(d); };
/** `ki`: Das filmende Gerät hat einen KI-Zugang und fragt selbst. Sonst fragt das Gerät, das anzeigt. */
const lesungFuer = e => ({ art: 'lesung', id: e.id, zeit: e.zeit, bild: e.bild, text: e.text, frage: e.frage ?? '', guete: e.guete, x: e.x, y: e.y, hand: e.hand, neuesBild: !!e.neuesBild, unscharf: !!e.unscharf, bereich: einst.bereich, ki: kiDa() });
const antwortFuer = e => ({ art: 'antwort', id: e.id, antwort: e.antwort ?? '', denkt: !!e.denkt, stand: e.stand ?? '', fehler: e.fehler ?? '', von: e.von ?? '' });
function verteile(l) { anAlle(lesungFuer(l)); empfange(l); }
/** Nach dem Verbinden: die letzten Lesungen nachreichen. */
function reicheNach(ziel) {
  for (const e of lesungen.slice(0, 5).reverse()) {
    ziel.sende({ ...lesungFuer(e), alt: true });
    if (e.gefragt) ziel.sende(antwortFuer(e));
  }
}
let antwortZeit = -1e9;
/** Zeichnet die Karte neu und schickt den Stand der Antwort an die gekoppelten Geräte. */
function zeige(e, fluechtig = false) {
  male(e);
  if (!filmt() || (fluechtig && performance.now() - antwortZeit < 250)) return;
  antwortZeit = performance.now(); anAlle(antwortFuer(e));
}
/** Aufträge von gekoppelten Geräten. */
function beiAuftrag(d) {
  if (d.art === 'lies') lese(true);
  if (d.art === 'bereich' && Object.hasOwn(GROESSE, d.wert)) setzeBereich(d.wert);
  if (d.art === 'frage') {
    const e = lesungen.find(x => x.id === d.id);
    if (e && kiDa()) frageKi(e, String(d.eigene ?? '').slice(0, 600));
    else anAlle({ art: 'antwort', id: d.id, antwort: e?.antwort ?? '', denkt: false, von: '', fehler: e ? 'Am filmenden Gerät fehlt der KI-Zugang.' : 'Das filmende Gerät kennt diesen Ausschnitt nicht mehr.' });
  }
}
/** Nachrichten vom filmenden Gerät. */
function vonKamera(d) {
  if (d.art === 'lesung') {
    empfange(d, !!d.ki, !!d.ki || !!d.alt);
    if (Object.hasOwn(GROESSE, d.bereich)) $(`ber-${d.bereich}`).checked = true;
  } else if (d.art === 'ausgerichtet') { handyAusgerichtet = !!d.ja; maleSchritte();
  } else if (d.art === 'antwort') {
    const e = lesungen.find(x => x.id === d.id);
    if (e) { Object.assign(e, { antwort: String(d.antwort), denkt: !!d.denkt, stand: String(d.stand ?? ''), fehler: String(d.fehler), von: String(d.von) }); male(e); }
    maleSchritte();
  } else if (d.art === 'zoom') { handyZoom = d.max > d.min ? { min: Number(d.min), max: Number(d.max), jetzt: Number(d.jetzt) } : null; maleHandyZoom();
  } else if (d.art === 'lage') { handyLage = String(d.text); if (amLaptop()) { lage(handyLage); maleSchritte(); } } else if (d.art === 'claude' && helfer) fragFuersHandy(d);
}
/** Das Handy bittet um Claude am Laptop. */
async function fragFuersHandy({ nr, bild, text, x, y, frage, antwort, eigene, bisher, aufwand }) {
  let zuletzt = 0; const sende = d => handy?.sende({ art: 'claude', nr, ...d });
  try {
    const a = await frageHelfer({ lesung: { bild: new Uint8Array(bild), text: String(text ?? ''), x, y, frage: String(frage ?? '') }, antwort: Object.hasOwn(ANTWORTEN, antwort) ? antwort : einst.antwort, eigene: String(eigene ?? '').slice(0, 600), bisher: String(bisher ?? ''), aufwand: String(aufwand ?? ''),
      beiText: t => { if (performance.now() - zuletzt > 250) { zuletzt = performance.now(); sende({ text: t }); } } });
    sende({ fertig: a.text });
  } catch (e) { console.error(e); sende({ fehler: e instanceof Hinweis ? e.message : 'Claude am Laptop konnte nicht antworten.' }); }
}

/** Nimmt eine Lesung an (erst das Bild, dann der Text) und fragt bei Bedarf die KI. */
function empfange(l, fern = false, nurZeigen = false) {
  let e = lesungen.find(x => x.id === l.id);
  if (!e) {
    e = { id: l.id, zeit: l.zeit, text: l.text, frage: l.frage, guete: l.guete, x: l.x, y: l.y, hand: l.hand, unscharf: !!l.unscharf, bild: new Uint8Array(l.bild) };
    lesungen.unshift(e); baueKarte(e);
    for (const alt of lesungen.splice(40)) { URL.revokeObjectURL(alt.url); alt.karte.remove(); }
  } else if (l.text != null) {
    Object.assign(e, { text: l.text, guete: l.guete, frage: l.frage, unscharf: !!l.unscharf });
    if (l.neuesBild) { URL.revokeObjectURL(e.url); e.bild = new Uint8Array(l.bild); e.url = e.karte.querySelector('img').src = URL.createObjectURL(new Blob([e.bild], { type: 'image/jpeg' })); }
  }
  e.fern = fern;
  male(e); leerText(); maleSchritte();
  if (nurZeigen || e.gefragt || !kiDa() || e.text == null) return;
  // Erkennt die Texterkennung nichts Sicheres, liest die KI das Bild selbst: Es geht immer mit
  if (einst.auto === 'immer' || (einst.auto === 'frage' && (enthaeltFrage(e.text) || unlesbar(e)))) {
    if (e.unscharf && !e.hand) { e.fehler = 'Zu unscharf zum Lesen. Halt das Handy ruhig, gleich wird noch einmal gelesen. Oder tipp auf „Fragen“.'; zeige(e); return; }
    const gemerkt = !e.hand && gedaechtnis.suche(e.text, einst.antwort);       // dieselben nummerierten Fragen schon beantwortet
    if (gemerkt) { Object.assign(e, { antwort: gemerkt.antwort, von: `${gemerkt.von} · gemerkt`, gefragt: true, gespraech: null }); zeige(e); return; }
    const bekannt = !e.hand && lesungen.find(x => x !== e && x.antwort && !x.denkt && !x.fehler && gleicheLesung(x, e));
    if (bekannt) { Object.assign(e, { antwort: bekannt.antwort, gespraech: bekannt.gespraech, von: bekannt.von, gefragt: true }); zeige(e); } else frageKi(e);
  }
}

// --- Karten ------------------------------------------------------------------------------------
function baueKarte(e) {
  const k = e.karte = $('karte').content.firstElementChild.cloneNode(true), q = s => k.querySelector(s);
  e.url = URL.createObjectURL(new Blob([e.bild], { type: 'image/jpeg' }));
  q('time').textContent = new Date(e.zeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  q('img').src = e.url;
  q('.bild').onclick = () => { $('grossbild').src = e.url; $('d-bild').showModal(); };
  q('.fragen').onclick = () => frageKi(e);
  q('.kopie').onclick = ev => kopiere([e.antwort, e.text].filter(Boolean).join('\n\n'), ev.target);
  q('.teilen').onclick = ev => teile(e, ev.target);
  q('.eigene').onsubmit = ev => {
    ev.preventDefault(); const f = q('.eigene input'), t = f.value.trim();
    if (t) frageKi(e, t).then(gut => { if (gut) f.value = ''; });
  };
  liste.prepend(k);
}
function male(e) {
  const q = s => e.karte.querySelector(s);
  e.karte.classList.toggle('ki', !!(e.gefragt || e.antwort || e.denkt || e.fehler)); q('.worum').textContent = e.frage || fragezeilen(e.text ?? '');
  q('.text').textContent = e.text == null ? 'wird gelesen …' : e.text || 'Kein Text erkannt.';
  q('.guete').textContent = e.text && e.guete < 75 ? 'schlecht lesbar, näher heran oder schärfer stellen' : '';
  q('.antwort').hidden = !e.antwort && !e.denkt;
  q('.antwort').textContent = e.antwort || e.stand || 'KI überlegt …';
  q('.von').textContent = e.von ?? '';
  q('.hinweis').hidden = !e.fehler; q('.hinweis').textContent = e.fehler ?? '';
  q('.fragen').disabled = !!e.denkt; q('.fragen').textContent = e.antwort ? 'Neu fragen' : 'KI fragen';
}
const wartend = new Map(); let wartNr = 0;
/** Am Handy: Claude am gekoppelten Laptop fragen. */
const ueberLaptop = ({ lesung: { bild, text, x, y, frage }, antwort, eigene, bisher, aufwand, beiText }) => new Promise((ok, ab) => {
  const nr = ++wartNr, ende = (f, w) => { clearTimeout(uhr); wartend.delete(nr); f(w); }, uhr = setTimeout(() => ende(ab, new Hinweis('Claude am Laptop antwortet nicht.')), 105000);
  wartend.set(nr, d => {
    if (d.fehler) ende(ab, new Hinweis(String(d.fehler)));
    else if (d.fertig != null) ende(ok, { text: String(d.fertig), gekuerzt: false, dollar: 0, von: 'Claude am Laptop' });
    else beiText(String(d.text));
  });
  if (!laptop?.sende({ art: 'claude', nr, bild, text, x, y, frage, antwort, eigene, bisher, aufwand })) ende(ab, new Hinweis('Der Laptop ist gerade nicht verbunden.'));
});
async function frageKi(e, eigene = '') {
  if (e.denkt) return false;
  if (e.fern) {                                      // das filmende Gerät hat den Zugang und schickt die Antwort zurück
    const ab = !!leitung?.sende({ art: 'frage', id: e.id, eigene });
    e.fehler = ab ? null : 'Das filmende Gerät ist gerade nicht verbunden.'; male(e);
    return ab;
  }
  if (!kiDa()) {
    e.fehler = laptop ? 'Claude am Laptop ist nicht eingeschaltet. Starte dort den Claude-Helfer und klick bei „Claude auf diesem Rechner“ auf „Einschalten“.'
      : 'Für Antworten den Claude-Helfer am Laptop einschalten oder in den Einstellungen einen API-Schlüssel eintragen.';
    male(e); if (!laptop && rolle !== 'laptop') einstellungen(); return false;
  }
  if (!eigene) e.gespraech = null;
  const nr = e.nr = (e.nr ?? 0) + 1;
  const vorher = eigene && e.antwort ? `${e.antwort}\n\n${eigene}\n` : '', alt = e.antwort;
  Object.assign(e, { gefragt: true, denkt: true, stand: '', fehler: null, antwort: vorher }); zeige(e);
  try {
    const beiStand = t => { e.stand = t; zeige(e); }, beiText = t => { e.antwort = vorher + t; zeige(e, true); };
    const amLaptop = aufwand => (helfer ? frageHelfer : ueberLaptop)({ lesung: e, antwort: einst.antwort, eigene, bisher: eigene ? alt ?? '' : '', aufwand, beiText });
    const perApi = aufwand => frage({ schluessel: schluessel(), modell: einst.ki, antwort: einst.antwort, lesung: e, eigene, aufwand, beiText });
    let a, weg = 'laptop';
    // Claude am Laptop zuerst, er kostet nichts extra. Mit API-Schlüssel springt die Claude-API ein, wenn er ausfällt.
    if (helfer || laptopHilft) {
      beiStand('Claude am Laptop prüft …');
      try { a = await amLaptop(); } catch (f) {
        if (!schluessel()) throw f;
        console.warn(f); beiText(''); beiStand(`${f instanceof Hinweis ? f.message : 'Claude am Laptop antwortet nicht.'} Ich frage die Claude-API …`);
      }
    }
    if (!a) { a = await perApi(); weg = 'api'; }
    // Unsicher („Frage 12: d?“): Claude denkt noch einmal gründlicher nach
    if (!eigene && einst.antwort === 'kurz' && unsicher(a.text)) {
      beiText(''); beiStand('Unsicher. Claude denkt gründlicher darüber nach …'); e.gespraech = null;
      try {
        const b = await (weg === 'laptop' ? amLaptop('xhigh') : perApi('xhigh'));
        a = { ...b, von: `${b.von}, nachgeprüft`, dollar: a.dollar + b.dollar };
      } catch (f) { console.warn(f); }
    }
    e.antwort = vorher + a.text; e.von = a.von; ausgaben += a.dollar;
    if (!eigene) { const abgleich = gedaechtnis.merke(e.text, a.text, a.von, einst.antwort); if (abgleich) e.von = `${a.von} · ${abgleich}`; }
    if (a.gekuerzt) e.fehler = 'Die Antwort wurde abgeschnitten.';
  } catch (f) {
    console.error(f); e.antwort = alt;
    e.fehler = f instanceof Hinweis ? f.message : 'Claude ist gerade nicht erreichbar. Internet prüfen.';
  }
  e.denkt = false; zeige(e);
  return !e.fehler;
}
async function kopiere(text, knopf) {
  const alt = knopf.dataset.alt ??= knopf.textContent;
  const { navigator } = knopf.ownerDocument.defaultView;                 // der Knopf kann im kleinen Fenster liegen
  try { await navigator.clipboard.writeText(text); knopf.textContent = 'Kopiert'; } catch { knopf.textContent = 'Geht hier nicht'; }
  setTimeout(() => { knopf.textContent = alt; }, 1600);
}
async function teile(e, knopf) {
  const text = `Das ist ein Foto von einem Bildschirm. Beantworte die Frage darin. Steht keine da, erkläre kurz, worum es geht.\n${auftrag({ ...e, text: e.text ?? '' }, '')}`;
  const daten = { text, files: [new File([e.bild], 'ausschnitt.jpg', { type: 'image/jpeg' })] };
  if (navigator.canShare?.(daten)) {
    try { await navigator.share(daten); } catch (f) { if (f.name !== 'AbortError') kopiere(text, knopf); }
  } else kopiere(text, knopf);
}

// --- Zeichnung über dem Kamerabild ---------------------------------------------------------------
function zeichneOben() {
  const dpr = Math.min(2, devicePixelRatio || 1), b = Math.round(oben.clientWidth * dpr), h = Math.round(oben.clientHeight * dpr);
  if (!b || !h) return;
  if (oben.width !== b || oben.height !== h) { oben.width = b; oben.height = h; }
  ox.clearRect(0, 0, b, h);
  const zug = pkt => { ox.beginPath(); pkt.forEach(p => ox.lineTo(p.x * b, p.y * h)); ox.closePath(); };
  const rand = (dick, farbe = '#ffe98a') => {
    ox.strokeStyle = '#10201f'; ox.lineWidth = dick + 2 * dpr; ox.stroke();
    ox.strokeStyle = farbe; ox.lineWidth = dick; ox.stroke();
  };
  if (eckModus) {
    ox.fillStyle = '#00302f99'; ox.beginPath(); ox.rect(0, 0, b, h);
    ecken.forEach((p, i) => ox[i ? 'lineTo' : 'moveTo'](p.x * b, p.y * h)); ox.closePath(); ox.fill('evenodd');
    zug(ecken); rand(2 * dpr);
    for (const p of ecken) { ox.beginPath(); ox.arc(p.x * b, p.y * h, 13 * dpr, 0, 7); ox.fillStyle = '#ffe98acc'; ox.fill(); rand(2 * dpr); }
    return;
  }
  if (performance.now() - markenZeit < 2500) { zug(ecken); rand(3 * dpr); return; }
  if (letzte?.x == null) return;
  const m = B.matrix(ecken), { r } = ausschnitt(), dick = 2.5 * dpr;
  zug([B.punkt(m, r.u0, r.v0), B.punkt(m, r.u1, r.v0), B.punkt(m, r.u1, r.v1), B.punkt(m, r.u0, r.v1)]); rand(dick);
  const p = B.punkt(m, letzte.x + letzte.versatz.x, letzte.y + letzte.versatz.y);
  ox.beginPath(); ox.arc(p.x * b, p.y * h, 15 * dpr, 0, 7); rand(dick);
  if (letzte.zustand === 'ruht' && !gelesen) {
    ox.beginPath(); ox.arc(p.x * b, p.y * h, 15 * dpr, -Math.PI / 2, -Math.PI / 2 + Math.min(1, letzte.ruhe / (einst.weile * 1000)) * 2 * Math.PI);
    ox.strokeStyle = '#fff'; ox.lineWidth = dick + dpr; ox.stroke();
  }
}

// --- Antippen und Ecken ziehen -------------------------------------------------------------------
let zieht = -1;
const stelle = ev => { const r = oben.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height }; };
oben.addEventListener('pointerdown', ev => {
  if (!eckModus) return;
  const p = stelle(ev), r = oben.getBoundingClientRect();
  const d = ecken.map(e => Math.hypot((e.x - p.x) * r.width, (e.y - p.y) * r.height)), n = d.indexOf(Math.min(...d));
  if (d[n] < 60) { zieht = n; oben.setPointerCapture(ev.pointerId); }
});
oben.addEventListener('pointermove', ev => {
  if (zieht < 0) return;
  const p = stelle(ev);
  ecken = ecken.map((e, i) => i === zieht ? { x: Math.max(0, Math.min(1, p.x)), y: Math.max(0, Math.min(1, p.y)) } : e);
});
for (const art of ['pointerup', 'pointercancel']) oben.addEventListener(art, () => { zieht = -1; });
oben.addEventListener('click', ev => {
  if (eckModus || rolle === 'start' || !quelle || performance.now() - gekniffen < 600) return;
  const p = stelle(ev);
  if (farbWahl) return nimmFarbe(p);
  const q = B.punkt(B.umkehr(B.matrix(ecken)), p.x, p.y);
  if (q.x < 0 || q.y < 0 || q.x > 1 || q.y > 1 || !finder) return;
  const t = performance.now();
  finder.setzeHand(q.x, q.y, t - 300); letzte = finder.ergebnis(t); gelesen = true; lese(true);
});
function nimmFarbe(p) {
  const n = 9, x = B.stift(B.leinwand(n, n));
  x.drawImage(quelle.el, Math.round(p.x * quelle.b) - 4, Math.round(p.y * quelle.h) - 4, n, n, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data; let best = null, wert = -1;
  for (let i = 0; i < d.length; i += 4) {
    const w = Math.hypot(d[i] - d[i + 1], d[i + 2] - d[i + 1]);
    if (w > wert) { wert = w; best = [d[i], d[i + 1], d[i + 2]]; }
  }
  if (!farbeTaugt(best)) return melde('Diese Stelle ist zu grau. Stell am Rechner einen knallbunten Zeiger ein und tipp genau darauf.');
  einst.farbe = best; farbWahl = false; sichere(); melde('Farbe gemerkt. Die App folgt jetzt diesem Zeiger.');
}
function eckenAn(an) {
  eckModus = an; $('rahmen').classList.toggle('ecken', an);
  $('eckleiste').hidden = !an; $('leiste').hidden = an;
  if (!an) { finder = null; letzte = null; gelesen = true; }
}

// --- Kopplung ------------------------------------------------------------------------------------
let paar = null;
async function koppeln() {
  paar ??= paarFuer('zeigerleser.paar');
  const link = `${location.origin}${location.pathname}#anzeige-${paar.kennung}-${paar.geheim}`;
  $('d-koppeln').showModal();
  $('b-link').onclick = ev => kopiere(link, ev.target);
  $('koppelstand').textContent = gaeste ? 'Verbunden.' : 'Verbindung wird vorbereitet …';
  try {
    $('qr').innerHTML = await qrSvg(link);
    leitung ??= await oeffne({ ...paar,
      melde: (n, was) => {
        if (n > gaeste) { melde('Handy verbunden.'); $('d-koppeln').close(); }
        else if (n < gaeste) melde('Handy getrennt. Es verbindet sich wieder, sobald die Seite dort offen ist.');
        const mehr = n > gaeste;
        gaeste = n;
        if (mehr && leitung) reicheNach(leitung);
        $('b-koppeln').textContent = n ? 'Gekoppelt' : 'Handy koppeln';
        $('koppelstand').textContent = { bereit: 'Wartet auf das Handy …', verbunden: 'Verbunden.', 'neuer Versuch': 'Vermittler nicht erreichbar, neuer Versuch …' }[was];
      },
      beiNachricht: beiAuftrag,
    });
  } catch (e) { $('koppelstand').textContent = e.message; }
}
async function sendeLupe() {
  if (!letzte) return;
  const { zustand } = letzte, a = ausschnitt(einst.bereich === 'alles' ? 'alles' : 'absatz');
  const c = B.entzerre(quelle.el, quelle.b, quelle.h, ecken, a.r, 560, form());
  leitung?.sende({ art: 'lupe', bild: await alsJpeg(c, .6), x: a.x, y: a.y, zustand, bereich: einst.bereich }, true);
}
async function werdeAnzeige(kennung, geheim) {
  setzeRolle('anzeige'); wach(); lage('verbindet …');
  const lupe = $('lupe'), lx = lupe.getContext('2d');
  try {
    leitung = await verbinde({ kennung, geheim,
      melde: s => lage(s === 'verbunden' ? 'verbunden' : 'sucht das filmende Gerät …'),
      beiNachricht: async d => {
        if (d.art !== 'lupe') return vonKamera(d);
        const b = await createImageBitmap(new Blob([d.bild], { type: 'image/jpeg' }));
        if (lupe.width !== b.width || lupe.height !== b.height) { lupe.width = b.width; lupe.height = b.height; }
        lx.drawImage(b, 0, 0); b.close();
        if (d.x != null) {
          lx.beginPath(); lx.arc(d.x * lupe.width, d.y * lupe.height, 16, 0, 7);
          lx.strokeStyle = '#10201f'; lx.lineWidth = 5; lx.stroke(); lx.strokeStyle = '#ffe98a'; lx.lineWidth = 2.5; lx.stroke();
        }
        if (Object.hasOwn(GROESSE, d.bereich)) $(`ber-${d.bereich}`).checked = true;
        lage(LAGEN[d.zustand] ?? 'verbunden');
      },
    });
  } catch (e) { lage(e.message); }
}

// --- Bedienung -----------------------------------------------------------------------------------
function setzeBereich(w) { einst.bereich = w; $(`ber-${w}`).checked = true; sichere(); }
const zeigeWeile = () => { $('weile-wert').textContent = `${Number($('weile').value).toLocaleString('de-DE', { minimumFractionDigits: 1 })} s`; };
function einstellungen() {
  $('schluessel').value = zugang.claude; $('merken').checked = einst.merken; $('modell').value = einst.ki; $('auto').value = einst.auto; $('antwort').value = einst.antwort;
  $('suche').value = einst.suche; $('weile').value = einst.weile; zeigeWeile();
  $('kosten').textContent = ausgaben ? `Seit dem Öffnen etwa ${(ausgaben * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} US-Cent verbraucht (geschätzt).` : '';
  $('d-einst').showModal();
}
function zeigeKiLage() {
  $('ki-lage').firstElementChild.textContent = schluessel() ? `Antworten: Claude am Laptop über den Helfer, sonst ${MODELLE[einst.ki].name} über die API`
    : 'Antworten: Claude am Laptop über den Claude-Helfer. Lesen geht auch ohne.';
  $('b-ki').textContent = 'Einstellungen';
}
$('modell').append(...Object.entries(MODELLE).map(([id, m]) => new Option(m.name, id)));
$('b-ki').onclick = () => einstellungen();
$('weile').oninput = zeigeWeile;
$('b-einst').onclick = einstellungen;
function uebernimm() {
  const alteKamera = einst.kamera, alteSuche = einst.suche;
  zugang.claude = $('schluessel').value.trim();
  Object.assign(einst, { merken: $('merken').checked, ki: $('modell').value, auto: $('auto').value, antwort: $('antwort').value, suche: $('suche').value, weile: Number($('weile').value), kamera: $('kamerawahl').value || (rolle === 'kamera' ? '' : einst.kamera) });
  $('schluessel').value = ''; sichere(); zeigeKiLage();
  farbWahl = rolle === 'kamera' && einst.suche === 'farbe' && (alteSuche !== 'farbe' || !einst.farbe);
  if (farbWahl) melde('Tipp im Kamerabild genau auf den bunten Mauszeiger.', 0);
  if (rolle === 'kamera' && alteKamera !== einst.kamera) starteKamera();
}
$('d-einst').querySelector('form').addEventListener('submit', uebernimm);
$('d-einst').addEventListener('cancel', uebernimm);
$('b-laptop').onclick = richteLaptopEin;
$('b-efertig').onclick = () => schliesseEinrichtung(true);
$('b-fenster').onclick = oeffneFenster;
$('b-neu').onclick = richteLaptopEin;
$('mehr').onchange = () => { einst.mehr = $('mehr').checked; sichere(); zeigeMehr(); };
$('b-helfer').onclick = () => { einst.helfer = !einst.helfer; sichere(); pruefeHelfer(); };
$('b-nochmal').onclick = pruefeHelfer;
zeigeMehr();
$('b-kamera').onclick = () => { bekannteForm = null; starteKamera(); };
const erste = $(matchMedia('(pointer: fine)').matches ? 'b-laptop' : 'b-kamera');
erste.classList.add('erste'); $('anfang').querySelector('h2').after(erste);
$('b-probe').onclick = () => { setzeRolle('probe'); zeigeProbe(); ladeErkennung(); wach(); };
$('b-anzeige').onclick = () => {
  $('b-anzeige').lastElementChild.textContent = 'Öffne diese Seite am filmenden Gerät, wähle „Es filmt den anderen Bildschirm“ und dann „Handy koppeln“. Den QR-Code, der dort erscheint, mit der Kamera-App dieses Handys scannen.';
};
$('b-lesen').onclick = () => rolle === 'anzeige' ? leitung?.sende({ art: 'lies' }) : lese(true);
for (const r of document.getElementsByName('bereich')) r.onchange = () => {
  setzeBereich(r.value);
  if (rolle === 'anzeige') leitung?.sende({ art: 'bereich', wert: r.value });
};
$('b-ecken').onclick = () => eckenAn(true);
$('b-eckfertig').onclick = () => { eckenAn(false); melde('Beweg jetzt kurz die Maus.'); };
$('b-finden').onclick = () => sucheEcken();
$('b-voll').onclick = () => { ecken = B.VOLLBILD; };
$('b-koppeln').onclick = koppeln;
$('b-ende').onclick = () => {
  if (amLaptop()) trenneHandy(); else leitung?.schliesse();
  leitung = null; gaeste = 0; trenneLaptop();
  bekannteForm = null; eingerichtet = false; markenZeit = -1e9; stoppeKamera(); sperre?.release?.(); eckenAn(false); melde(null);
  if (rolle === 'anzeige') history.replaceState(null, '', location.pathname);
  $('b-koppeln').textContent = 'Handy koppeln';
  setzeRolle('start'); zeigeProbe(); lage('Vorführung');
};

function ausLink() {
  const t = /^#anzeige-([a-z0-9]{16})-([a-z0-9]{20})$/.exec(location.hash);
  if (t) { stoppeKamera(); leitung?.schliesse(); werdeAnzeige(t[1], t[2]); return true; }
  const f = /^#filmen-([a-z0-9]{16})-([a-z0-9]{20})-(\d{3,5})x(\d{3,5})$/.exec(location.hash);
  if (f) {
    history.replaceState(null, '', location.pathname);
    bekannteForm = f[3] / f[4]; setzeRolle('start'); zeigeProbe(); starteKamera();
    trenneLaptop();
    verbinde({ kennung: f[1], geheim: f[2], beiNachricht: vomLaptop, melde: s => {
      if (s !== 'verbunden') { drin = false; laptopHilft = false; return; }
      if (!laptop) return;
      if (schriftStand) laptop.sende({ art: 'stand', stufe: 'fertig', ...schriftStand }); else if (schriftTest) laptop.sende({ art: 'stand', stufe: 'prueft' });
      laptop.sende({ art: 'lage', text: $('lage').textContent }); meldeAusrichtung(true); meldeZoom(); reicheNach(laptop);
    } }).then(l => { laptop = l; }, e => console.error(e));
    return true;
  }
  return false;
}
addEventListener('hashchange', ausLink);
setzeBereich(Object.hasOwn(GROESSE, einst.bereich) ? einst.bereich : 'absatz');
zeigeKiLage();
if (!ausLink()) { setzeRolle('start'); zeigeProbe(); }
schleife();
