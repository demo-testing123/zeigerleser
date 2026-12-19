import * as B from './bild.js';
import { BewegungsFinder, FarbFinder, farbeTaugt } from './zeiger.js';
import { bereite, lies, enthaeltFrage, aehnlich, SCHRIFTPROBE, kleinsteSchrift, einrichtungsText } from './lesen.js';
import { frage, auftrag, MODELLE, Hinweis } from './ki.js';
import { anmeldeAdresse, zurueckVonAnmeldung, restHeute } from './anmelden.js';
import { oeffne, verbinde, qrSvg, zufall } from './verbindung.js';
import { Szene } from './szene.js';

const $ = id => document.getElementById(id);
const oben = $('oben'), ox = oben.getContext('2d');

// --- Einstellungen -----------------------------------------------------------------------------
const einst = { ki: 'kostenlos', auto: 'frage', suche: 'bewegung', weile: 0.8, bereich: 'absatz', kamera: '', farbe: null, merken: false };
let zugang = { openrouter: '', claude: '' };
const schluessel = () => zugang[MODELLE[einst.ki].dienst];
try {
  Object.assign(einst, JSON.parse(localStorage.getItem('zeigerleser.einst') ?? '{}'));
  Object.assign(zugang, JSON.parse(localStorage.getItem('zeigerleser.zugang') ?? '{}'));
} catch { /* ohne Speicher */ }
if (!Object.hasOwn(MODELLE, einst.ki)) einst.ki = 'kostenlos';
function sichere() {
  try {
    localStorage.setItem('zeigerleser.einst', JSON.stringify(einst));
    if (einst.merken && (zugang.openrouter || zugang.claude)) localStorage.setItem('zeigerleser.zugang', JSON.stringify(zugang));
    else localStorage.removeItem('zeigerleser.zugang');
  } catch { /* ohne Speicher */ }
}

// --- Zustand -----------------------------------------------------------------------------------
let rolle = 'start';                 // start | kamera | probe | anzeige | laptop
let quelle = null;                   // { el, b, h }
let ecken = B.VOLLBILD, finder = null, finderArt = '', letzte = null;
let gelesen = true, eckModus = false, farbWahl = false, leitung = null, gaeste = 0, ausgaben = 0;
let eingerichtet = false, bekannteForm = null, laptop = null;
let markenZeit = -1e9, markenSuche = 0, schriftStand = null, schriftTest = false;
const filmt = () => rolle !== 'anzeige' && rolle !== 'laptop';
let formFuer = null, formWert = 1.6;
/** Echtes Seitenverhältnis des gefilmten Bildschirms: von der Einrichtung bekannt oder geschätzt. */
function form() {
  if (bekannteForm) return bekannteForm;
  if (formFuer !== ecken) { formFuer = ecken; formWert = B.schaetze(ecken, quelle.b, quelle.h).form; }
  return formWert;
}
const szene = new Szene(), arbeit = new B.Arbeitsbild(), lesungen = [];
const GROESSE = { zeile: [.62, .15], absatz: [.62, .44], alles: [1, 1] };
const LAGEN = { sucht: 'Maus kurz bewegen', bewegt: 'folgt dem Zeiger', ruht: 'Zeiger ruht', wechsel: 'Seite wechselt' };

const lage = t => { if ($('lage').textContent !== t) $('lage').textContent = t; };
let meldeUhr;
function melde(text, ms = 5000) {
  clearTimeout(meldeUhr);
  $('meldung').textContent = text ?? ''; $('meldung').hidden = !text;
  if (text && ms) meldeUhr = setTimeout(() => { $('meldung').hidden = true; }, ms);
}
function setzeRolle(r) {
  rolle = r; document.body.dataset.rolle = r;
  $('anfang').hidden = r !== 'start';
  letzte = null; finder = null; gelesen = true;
  leerText();
}
function leerText() {
  const t = {
    kamera: 'Beweg die Maus am anderen Rechner kurz hin und her. Bleibt der Zeiger stehen, wird dort gelesen. Du kannst auch im Kamerabild auf eine Stelle tippen.',
    probe: 'Sobald der Zeiger ruht, wird dort gelesen. Beim ersten Mal lädt die Texterkennung einige Megabyte.',
    anzeige: 'Hier erscheint, was am anderen Bildschirm gelesen wird.',
  }[rolle];
  $('leer').hidden = !t || lesungen.length > 0;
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
    const strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
      ...(einst.kamera ? { deviceId: { exact: einst.kamera } } : { facingMode: { ideal: 'environment' } }),
      width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 30 },
    } });
    const v = $('video'); v.srcObject = strom;
    await v.play();
    strom.getVideoTracks()[0].addEventListener('ended', () => rolle === 'kamera' && melde('Die Kamera wurde beendet.', 0));
    setzeRolle('kamera'); setzeQuelle(v, v.videoWidth, v.videoHeight);
    melde(null); wach(); fuelleKameras(); ladeErkennung();
    // Die Belichtung braucht einen Moment, erst dann nach dem Bildschirm suchen
    eingerichtet = false; schriftStand = null; markenZeit = -1e9;
    if (bekannteForm) melde('Richte das Handy so aus, dass alle vier Marken im Bild sind.', 0);
    else setTimeout(() => { if (rolle === 'kamera' && !eingerichtet) sucheEcken(true); }, 900);
  } catch (e) {
    if (einst.kamera && e.name === 'OverconstrainedError') { einst.kamera = ''; sichere(); return starteKamera(); }
    melde(e.name === 'NotAllowedError' ? 'Ohne Kamera-Erlaubnis geht es nicht. Du kannst sie in den Website-Einstellungen des Browsers erteilen.'
      : e.name === 'NotFoundError' ? 'Dieses Gerät hat keine Kamera.' : `Die Kamera startet nicht: ${e.message}`, 0);
  }
}
function stoppeKamera() { $('video').srcObject?.getTracks().forEach(t => t.stop()); $('video').srcObject = null; }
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
  if (e) { ecken = e; finder = null; eingerichtet = true; melde('Bildschirm gefunden. Beweg jetzt kurz die Maus.'); return; }
  melde('Bildschirm nicht sicher erkannt. Öffne diese Seite am Laptop und wähle „Es soll gelesen werden“, oder zieh die Ecken von Hand.', 9000);
  if (vonSelbst) { ecken = [{ x: .1, y: .1 }, { x: .9, y: .1 }, { x: .9, y: .9 }, { x: .1, y: .9 }]; eckenAn(true); }
}

// --- Ausschnitt --------------------------------------------------------------------------------
function ausschnitt(art = einst.bereich) {
  const [b, h] = GROESSE[art], x = letzte?.x ?? .5, y = letzte?.y ?? .5;
  const u0 = Math.max(0, Math.min(1 - b, x - b / 2)), v0 = Math.max(0, Math.min(1 - h, y - h / 2));
  const vx = letzte?.versatz.x ?? 0, vy = letzte?.versatz.y ?? 0;
  let r = { u0: u0 + vx, v0: v0 + vy, u1: u0 + b + vx, v1: v0 + h + vy };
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
      if (rolle === 'kamera') pruefeMarken(t);
      if (!eckModus) verfolge(t);
      zeichneOben();
    }
  } catch (e) { console.error(e); }
  setTimeout(schleife, Math.max(8, 70 - (performance.now() - t)));
}
function verfolge(t) {
  if (t - markenZeit < 2500) { lage('Einrichten'); finder = null; letzte = null; gelesen = true; return; }
  if (markenZeit > 0) beendeEinrichtung();
  const a = arbeit.hole(quelle.el, quelle.b, quelle.h, ecken, form());
  const nachFarbe = rolle === 'kamera' && einst.suche === 'farbe' && einst.farbe, art = nachFarbe ? 'farbe' + einst.farbe : 'bewegung';
  if (!finder || finder.b !== a.b || finder.h !== a.h || finderArt !== art) {
    const alt = finder?.pos && { x: finder.pos.x / finder.b, y: finder.pos.y / finder.h };
    finder = nachFarbe ? new FarbFinder(a.b, a.h, einst.farbe) : new BewegungsFinder(a.b, a.h);
    finderArt = art;
    if (alt) finder.setzeHand(alt.x, alt.y, t - 1000);
  }
  letzte = finder.schritt(a.grau, t, a.farbe);
  if (rolle === 'start') return;
  if (letzte.zustand === 'bewegt' || (letzte.stabil && letzte.x != null)) gelesen = false;
  if (!gelesen && letzte.zustand === 'ruht' && letzte.ruhe >= einst.weile * 1000) { gelesen = true; lese(); }
  lage(liest && letzte.zustand === 'ruht' ? 'liest …' : LAGEN[letzte.zustand]);
  if (gaeste && t - lupeZeit > 500) { lupeZeit = t; sendeLupe(); }
}

// --- Einrichten am Laptop --------------------------------------------------------------------------
let seiteNeu = false;
const weitester = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));

/** Handy: hält nach den vier Marken Ausschau. Tauchen sie später wieder auf, richtet es sich neu ein. */
function pruefeMarken(t) {
  const offen = !eingerichtet || t - markenZeit < 3000;
  if (letzte?.zustand === 'wechsel' || letzte?.stabil) seiteNeu = true;         // nur dann können Marken aufgetaucht sein
  if (!(offen || seiteNeu) || t - markenSuche < 900 || letzte?.zustand === 'bewegt' || letzte?.zustand === 'wechsel') return;
  markenSuche = t; seiteNeu = false;
  const neu = B.findeMarken(quelle.el, quelle.b, quelle.h);
  if (!neu) return;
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
      stand[seite] = kleinsteSchrift((await lies(B.fuerTexterkennung(c))).text, SCHRIFTPROBE[seite].worte);
    }
    if (weitester(fuer, ecken) < .02) {
      schriftStand = stand; melde(einrichtungsText(stand), 0); laptop?.sende({ art: 'stand', stufe: 'fertig', ...stand });
      if (Math.max(stand.links, stand.rechts) > 20) setTimeout(() => { schriftStand = null; }, 2500);   // weiter versuchen
    }
  } catch (e) { console.error(e); melde('Die Schriftprobe hat nicht geklappt. Internet prüfen.'); schriftStand = { links: 99, rechts: 99 }; }
  schriftTest = false;
}
function beendeEinrichtung() {
  markenZeit = -1e9; laptop?.schliesse(); laptop = null;
  melde('Eingerichtet. Beweg jetzt kurz die Maus.');
}

let maleQr = null;
addEventListener('resize', () => { if (rolle === 'laptop') maleQr?.().catch(() => {}); });
/** Laptop: zeigt Marken, QR-Code und Schriftprobe im Vollbild. */
async function richteLaptopEin() {
  document.documentElement.requestFullscreen?.().catch(() => { /* dann eben mit F11 */ });
  setzeRolle('laptop'); $('einrichten').hidden = false; wach();
  const p = { kennung: zufall(16), geheim: zufall(20) };
  let verbunden = false;
  // Das Handy braucht das Seitenverhältnis des ganzen Bildschirms, deshalb bei jeder Größenänderung neu
  maleQr = async () => {
    if (!verbunden) $('e-stand').textContent = innerHeight < screen.height * .97 ? 'Drück F11, damit diese Seite den ganzen Bildschirm füllt.' : 'Wartet auf das Handy …';
    $('e-qr').innerHTML = await qrSvg(`${location.origin}${location.pathname}#filmen-${p.kennung}-${p.geheim}-${innerWidth}x${innerHeight}`);
  };
  try {
    await maleQr();
    const l = await oeffne({ ...p,
      melde: n => { verbunden = n > 0; if (n) $('e-stand').textContent = 'Handy verbunden. Es sucht die vier Marken …'; },
      beiNachricht: d => {
        if (d.art !== 'stand') return;
        $('e-stand').textContent = d.stufe === 'fertig' ? einrichtungsText({ links: Number(d.links), rechts: Number(d.rechts) }) : 'Marken gefunden. Das Handy prüft die Schrift …';
      },
    });
    if (rolle === 'laptop') laptop = l; else l.schliesse();
  } catch (e) { $('e-stand').textContent = e.message; }
}
function schliesseLaptop() {
  if (rolle !== 'laptop') return;
  laptop?.schliesse(); laptop = null; sperre?.release?.();
  $('einrichten').hidden = true; setzeRolle('start'); zeigeProbe();
  if (document.fullscreenElement) document.exitFullscreen();
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) schliesseLaptop(); });
$('einrichten').insertAdjacentHTML('afterbegin', [[0, 0], [1, 0], [1, 1], [0, 1]].map(([r, u]) => {
  const { a, b } = B.MARKEN;
  return `<svg viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" style="left:${(r ? 1 - a : a) * 100}%;top:${(u ? 1 - b : b) * 100}%"><path d="M0 0h7v7H0z"/><path fill="#fff" d="M1 1h5v5H1z"/><path d="M2 2h3v3H2z"/></svg>`;
}).join(''));
for (const seite of ['links', 'rechts']) $('einrichten').querySelector(`.${seite}`).append(...SCHRIFTPROBE[seite].worte.map((w, i) => {
  const z = document.createElement('div'); z.textContent = w; z.style.fontSize = `${SCHRIFTPROBE.px[i]}px`; return z;
}));

// --- Lesen -------------------------------------------------------------------------------------
let liest = false, wartet = null, letzteSignatur = null;
const alsJpeg = (c, guete = .86) => new Promise(ok => c.toBlob(async b => ok(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', guete));

function ladeErkennung() {
  return bereite((was, f) => { if (/load|init/.test(was) && f < 1) melde(`Texterkennung wird geladen … ${Math.round(f * 100)} %`); })
    .then(() => { if (/geladen/.test($('meldung').textContent)) melde(null); })
    .catch(e => { console.error(e); melde('Die Texterkennung lädt nicht. Internet prüfen und erneut versuchen.', 0); });
}
async function lese(vonHand = false) {
  if (!quelle || rolle === 'start' || !filmt()) return;
  if (liest) { wartet = { vonHand: vonHand || !!wartet?.vonHand }; return; }
  liest = true;
  try {
    const bereich = einst.bereich, a = ausschnitt(bereich);
    const c = B.entzerre(quelle.el, quelle.b, quelle.h, ecken, a.r, bereich === 'alles' ? 2200 : 1500, form());
    const sig = B.signatur(c);
    if (!vonHand && B.unterschied(sig, letzteSignatur) < 2.2) return;      // steht schon da
    letzteSignatur = sig;
    const l = { id: zufall(8), zeit: Date.now(), bild: await alsJpeg(c), text: null, guete: 0, x: a.x, y: a.y, hand: vonHand };
    verteile(l);
    Object.assign(l, await lies(B.fuerTexterkennung(c), bereich === 'alles'));
    verteile(l);
  } catch (e) {
    console.error(e); melde('Das Lesen hat nicht geklappt. Internet prüfen und erneut versuchen.');
  } finally {
    liest = false;
    if (wartet) { const w = wartet; wartet = null; lese(w.vonHand); }
  }
}
function verteile(l) {
  if (gaeste) leitung.sende({ art: 'lesung', ...l });
  empfange(l, gaeste > 0);
}

/** Nimmt eine Lesung an (erst das Bild, dann der Text) und fragt bei Bedarf die KI. */
function empfange(l, nurZeigen = false) {
  let e = lesungen.find(x => x.id === l.id);
  if (!e) {
    e = { ...l, bild: new Uint8Array(l.bild) };
    lesungen.unshift(e); baueKarte(e);
    for (const alt of lesungen.splice(40)) { URL.revokeObjectURL(alt.url); alt.karte.remove(); }
  } else if (l.text != null) Object.assign(e, { text: l.text, guete: l.guete });
  male(e); leerText();
  if (nurZeigen || e.gefragt || !schluessel() || e.text == null) return;
  if (einst.auto === 'immer' || (einst.auto === 'frage' && enthaeltFrage(e.text))) {
    const bekannt = !e.hand && lesungen.find(x => x !== e && x.gespraech && x.text && aehnlich(x.text, e.text) > .8);
    if (bekannt) { Object.assign(e, { antwort: bekannt.antwort, gespraech: bekannt.gespraech, von: bekannt.von, gefragt: true }); male(e); } else frageKi(e);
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
  $('liste').prepend(k);
}
function male(e) {
  const q = s => e.karte.querySelector(s);
  q('.text').textContent = e.text == null ? 'wird gelesen …' : e.text || 'Kein Text erkannt.';
  q('.guete').textContent = e.text && e.guete < 65 ? 'schlecht lesbar, näher heran oder schärfer stellen' : '';
  q('.antwort').hidden = !e.antwort && !e.denkt;
  q('.antwort').textContent = e.antwort || 'KI überlegt …';
  q('.von').textContent = e.von ?? '';
  q('.hinweis').hidden = !e.fehler; q('.hinweis').textContent = e.fehler ?? '';
  q('.fragen').disabled = !!e.denkt; q('.fragen').textContent = e.gespraech ? 'Neu fragen' : 'KI fragen';
}
async function frageKi(e, eigene = '') {
  if (e.denkt) return false;
  if (!schluessel()) { einstellungen(); return false; }
  if (!eigene) e.gespraech = null;
  const vorher = eigene && e.antwort ? `${e.antwort}\n\n${eigene}\n` : '', alt = e.antwort;
  Object.assign(e, { gefragt: true, denkt: true, fehler: null, antwort: vorher }); male(e);
  try {
    const a = await frage({ schluessel: schluessel(), modell: einst.ki, lesung: e, eigene, beiText: t => { e.antwort = vorher + t; male(e); } });
    e.antwort = vorher + a.text; e.von = a.von; ausgaben += a.dollar;
    if (a.gekuerzt) e.fehler = 'Die Antwort wurde abgeschnitten.';
  } catch (f) {
    console.error(f); e.antwort = alt;
    e.fehler = f instanceof Hinweis ? f.message : 'Die KI ist gerade nicht erreichbar. Internet prüfen.';
  }
  e.denkt = false; male(e);
  return !e.fehler;
}
async function kopiere(text, knopf) {
  const alt = knopf.dataset.alt ??= knopf.textContent;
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
  if (eckModus || rolle === 'start' || !quelle) return;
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
  try { paar ??= JSON.parse(sessionStorage.getItem('zeigerleser.paar')); } catch { /* ohne Speicher */ }
  paar ??= { kennung: zufall(16), geheim: zufall(20) };
  try { sessionStorage.setItem('zeigerleser.paar', JSON.stringify(paar)); } catch { /* ohne Speicher */ }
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
        gaeste = n;
        $('b-koppeln').textContent = n ? 'Gekoppelt' : 'Handy koppeln';
        $('koppelstand').textContent = { bereit: 'Wartet auf das Handy …', verbunden: 'Verbunden.', 'neuer Versuch': 'Vermittler nicht erreichbar, neuer Versuch …' }[was];
      },
      beiNachricht: d => {
        if (d.art === 'lies') lese(true);
        if (d.art === 'bereich' && Object.hasOwn(GROESSE, d.wert)) setzeBereich(d.wert);
      },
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
        if (d.art === 'lesung') return empfange(d);
        if (d.art !== 'lupe') return;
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
  $('schluessel').value = zugang.claude; $('merken').checked = einst.merken; $('modell').value = einst.ki; $('auto').value = einst.auto;
  zeigeDienst();
  $('suche').value = einst.suche; $('weile').value = einst.weile; zeigeWeile();
  $('kosten').textContent = ausgaben ? `Seit dem Öffnen etwa ${(ausgaben * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} US-Cent verbraucht (geschätzt).` : '';
  $('d-einst').showModal();
}
/** Zeigt zum gewählten Modell die passende Anmeldung. */
function zeigeDienst() {
  const { dienst } = MODELLE[$('modell').value], da = !!zugang.openrouter;
  $('f-openrouter').hidden = dienst !== 'openrouter'; $('f-claude').hidden = dienst !== 'claude';
  $('b-anmelden').hidden = da; $('b-abmelden').hidden = !da;
  $('or-stand').textContent = da ? 'Angemeldet.' : 'Noch nicht angemeldet.';
  if (da && dienst === 'openrouter') restHeute(zugang.openrouter).then(n => { if (n != null && zugang.openrouter) $('or-stand').textContent = `Angemeldet. Heute noch ${n} kostenlose Fragen.`; });
}
function zeigeKiLage() {
  $('ki-lage').firstElementChild.textContent = schluessel() ? `Antworten: ${MODELLE[einst.ki].name}` : 'Für Antworten fehlt noch die KI. Lesen geht auch ohne.';
  $('b-ki').textContent = schluessel() ? 'Ändern' : 'Einrichten';
}
$('modell').append(...Object.entries(MODELLE).map(([id, m]) => new Option(m.name, id)));
$('modell').onchange = zeigeDienst;
$('b-ki').onclick = () => einstellungen();
$('b-anmelden').onclick = async () => { uebernimm(); location.assign(await anmeldeAdresse()); };
$('b-abmelden').onclick = () => { zugang.openrouter = ''; sichere(); zeigeDienst(); };
$('weile').oninput = zeigeWeile;
$('b-einst').onclick = einstellungen;
function uebernimm() {
  const alteKamera = einst.kamera, alteSuche = einst.suche;
  zugang.claude = $('schluessel').value.trim();
  Object.assign(einst, { merken: $('merken').checked, ki: $('modell').value, auto: $('auto').value, suche: $('suche').value, weile: Number($('weile').value), kamera: $('kamerawahl').value || (rolle === 'kamera' ? '' : einst.kamera) });
  $('schluessel').value = ''; sichere(); zeigeKiLage();
  farbWahl = rolle === 'kamera' && einst.suche === 'farbe' && (alteSuche !== 'farbe' || !einst.farbe);
  if (farbWahl) melde('Tipp im Kamerabild genau auf den bunten Mauszeiger.', 0);
  if (rolle === 'kamera' && alteKamera !== einst.kamera) starteKamera();
}
$('d-einst').querySelector('form').addEventListener('submit', uebernimm);
$('d-einst').addEventListener('cancel', uebernimm);
$('b-laptop').onclick = richteLaptopEin;
$('b-efertig').onclick = schliesseLaptop;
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
  leitung?.schliesse(); leitung = null; gaeste = 0; laptop?.schliesse(); laptop = null;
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
    laptop?.schliesse(); laptop = null;
    verbinde({ kennung: f[1], geheim: f[2], melde: () => {}, beiNachricht: () => {} })
      .then(l => { laptop = l; if (schriftStand) setTimeout(() => laptop?.sende({ art: 'stand', stufe: 'fertig', ...schriftStand }), 1500); }, e => console.error(e));
    return true;
  }
  return false;
}
addEventListener('hashchange', ausLink);
setzeBereich(Object.hasOwn(GROESSE, einst.bereich) ? einst.bereich : 'absatz');
const anmeldung = zurueckVonAnmeldung();          // räumt den Code sofort aus der Adresse
zeigeKiLage();
if (!ausLink()) { setzeRolle('start'); zeigeProbe(); }
schleife();
anmeldung.then(k => {
  if (!k) return;
  zugang.openrouter = k; einst.ki = 'kostenlos'; einst.merken = true; sichere(); zeigeKiLage();
  melde('Angemeldet. Die kostenlose KI beantwortet jetzt deine Fragen.');
}).catch(e => melde(e.message, 0));
