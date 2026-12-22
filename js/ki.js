// Fragt eine KI direkt vom Gerät aus, mit dem Zugang des Nutzers: offene Modelle über OpenRouter
// (kostenlos, mit Tagesgrenze) oder Claude (nach Verbrauch).
const SDK = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.23.0/+esm';

// Kostenlose Modelle sind oft überlastet. Deshalb mehrere Stufen bei verschiedenen Anbietern: Fällt eine aus, fragt die App
// die nächste. Innerhalb einer Stufe wechselt OpenRouter selbst. Stufen ohne Bild bekommen nur den erkannten Text.
// denkt: Nachdenken aus, wo es geht, sonst kurz, damit die Antwort schnell kommt.
export const STUFEN = [
  { modelle: ['google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free'], bild: true, denkt: { enabled: false } },
  { modelle: ['nvidia/nemotron-3.5-lightning:free', 'nvidia/nemotron-3-ultra-550b-a55b:free'], bild: false, denkt: { enabled: false } },
  { modelle: ['prime-intellect/intellect-4:free', 'z-ai/glm-5.3:free'], bild: false, denkt: { effort: 'low' } },
  { modelle: ['nvidia/nemotron-3.5-super-vl:free', 'openrouter/free'], bild: true, denkt: null },
];

// Preise in US-Dollar je Million Tokens, Stand November 2026 (nur für die Schätzung in der App).
export const MODELLE = {
  kostenlos: { name: 'Offene KI, kostenlos (Gemma 4 und andere)', dienst: 'openrouter' },
  'claude-opus-5-5': { name: 'Claude Opus 5.5 (am gründlichsten)', dienst: 'claude', ein: 4, aus: 20, ausweich: true },
  'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5 (flott)', dienst: 'claude', ein: 2, aus: 10, ausweich: true },
  'claude-haiku-5-5': { name: 'Claude Haiku 5.5 (am günstigsten)', dienst: 'claude', ein: .1, aus: .5, ausweich: false },
};

/** So soll die KI antworten: kurz = nur der Buchstabe bei Auswahlfragen, lang = mit kurzer Begründung */
export const ANTWORTEN = {
  kurz: `Beantworte jede Frage im Ausschnitt, jede Frage in einer eigenen Zeile, in der Reihenfolge wie auf dem Bildschirm. Nenne zuerst die Frage, dann nach einem Doppelpunkt die Antwort. Hat die Frage eine Nummer, nimm die, etwa „Frage 3: b“. Sonst nimm zwei bis vier Wörter aus der Frage, etwa „Planet nächster Sonne: b“.
Bei einer Auswahlfrage steht hinter dem Doppelpunkt nur der Buchstabe oder die Nummer der richtigen Antwort, bei mehreren richtigen etwa „Frage 3: a, c“. Schreib keine Begründung und nicht den Wortlaut der Antwort dazu. Bei einer anderen Frage oder Aufgabe steht dort nur das Ergebnis, höchstens ein kurzer Satz.
Bei Auswahlfragen sind oft mehrere Antworten richtig, vor allem bei eckigen Kästchen. Prüf jede Antwortmöglichkeit einzeln und nenne alle richtigen. Genau eine ist nur richtig, wenn runde Knöpfe davorstehen oder die Frage es sagt. Achte auf Wörter wie „nicht“, „kein“ oder „unabhängig“ in der Frage.
Fragen, die am Rand abgeschnitten sind, lässt du weg, außer der am Mauszeiger.
Zeigt die Seite schon die Auswertung mit den richtigen Lösungen, etwa „Die richtige Antwort ist …“, nenne je Frage die angezeigte Lösung mit „(Lösung)“ dahinter, etwa „Frage 4: b (Lösung)“.
Sind bei einer Frage schon Antworten angekreuzt, vergleiche sie mit deiner: Stimmen sie, setz „✓“ dahinter, etwa „Frage 14: b, c ✓“. Sonst schreib dahinter, was angekreuzt ist, etwa „Frage 8: a, c, d (angekreuzt: a, b)“.
Steht keine Frage da, sag in einem Satz, worum es geht.
Bist du dir nicht sicher, setz ein Fragezeichen dahinter, etwa „Frage 3: b?“. Ist bei einer Frage Entscheidendes unscharf oder abgeschnitten, schreib dort „?“ und in wenigen Worten, was fehlt.
Stellt man dir danach eine eigene Frage dazu, antworte darauf normal und knapp.`,
  lang: `Beantworte jede Frage oder Aufgabe im Ausschnitt, in der Reihenfolge wie auf dem Bildschirm. Beginne jede in einer neuen Zeile mit der Nummer der Frage, etwa „Frage 3:“, oder, wenn sie keine hat, mit zwei bis vier Wörtern aus der Frage. Dann folgt die Antwort in einem Satz, bei Auswahlmöglichkeiten mit Buchstabe und Wortlaut, danach höchstens zwei kurze Sätze Begründung. Fragen, die am Rand abgeschnitten sind, lässt du weg, außer der am Mauszeiger.
Bei Auswahlfragen sind oft mehrere Antworten richtig, vor allem bei eckigen Kästchen. Prüf jede Antwortmöglichkeit einzeln und nenne alle richtigen. Genau eine ist nur richtig, wenn runde Knöpfe davorstehen oder die Frage es sagt. Achte auf Wörter wie „nicht“, „kein“ oder „unabhängig“ in der Frage.
Zeigt die Seite schon die Auswertung mit den richtigen Lösungen, nenne je Frage die angezeigte Lösung und schreib „(Lösung)“ dazu. Sind schon Antworten angekreuzt, sag, ob sie zu deiner Antwort passen.
Steht keine Frage da, sag in ein bis zwei Sätzen, worum es geht.
Ist etwas Entscheidendes unscharf oder abgeschnitten, sag genau, was fehlt, statt zu raten. Wenn du dir bei der Antwort nicht sicher bist, sag das.`
};
const rolle = (antwort = 'kurz') => `Du hilfst jemandem, der mit einer Kamera einen anderen Bildschirm filmt und deine Antwort auf dem Handy liest.
Du bekommst einen Ausschnitt rund um den Mauszeiger als Foto und dazu den Text, den eine einfache Texterkennung gelesen hat. Das Foto ist maßgeblich, der erkannte Text kann Fehler enthalten. Das Foto kann schräg, gedreht oder etwas unscharf sein.

${ANTWORTEN[antwort] ?? ANTWORTEN.kurz}
Antworte in der Sprache des Ausschnitts, als reinen Text ohne Markdown.`;

let sdk;
const lade = () => (sdk ??= import(SDK).catch(e => { sdk = null; throw e; }));

/**
 * lesung: { bild: Uint8Array (JPEG), text, x, y (Zeiger im Ausschnitt, 0..1), gespraech? }
 * Das Gespräch wird nur verlängert, nie geändert: So bleiben Rückfragen im Zusammenhang.
 * Wechselt man den Dienst, beginnt ein neues Gespräch mit Bild.
 */
export function frage(o) {
  const { dienst } = MODELLE[o.modell], alt = o.lesung.gespraech;
  return (dienst === 'claude' ? frageClaude : frageOffen)({ ...o, verlauf: alt?.dienst === dienst ? alt.verlauf : [] });
}

/** Vorübergehender Ausfall einer Stufe: Die nächste ist dran. */
class Ausfall extends Error { constructor(nr, text, warten = 0) { super(text); this.nr = nr; this.warten = warten; } }

let liste = null, listeZeit = -1e9;
/** Welche kostenlosen Modelle gibt es gerade? null = unbekannt. Kostet keine Anfrage vom Tageslimit. */
function verfuegbar() {
  if (Date.now() - listeZeit > 18e5) {
    listeZeit = Date.now();
    liste = fetch('https://openrouter.ai/api/v1/models').then(r => r.json()).then(d => new Set(d.data.map(m => m.id))).catch(() => null);
  }
  return Promise.race([liste, new Promise(ok => setTimeout(ok, 1500, null))]);
}

/** knapp: Es gibt einen Ersatz, deshalb nach zwei Ausfällen aufgeben statt alle Stufen und eine Pause zu durchlaufen. */
async function frageOffen({ schluessel, lesung, verlauf, antwort, eigene = '', knapp = false, beiText = () => {}, beiStand = () => {}, signal, abruf = (...a) => fetch(...a), modelle = verfuegbar, warte = ms => new Promise(r => setTimeout(r, ms)) }) {
  const inhalt = verlauf.length ? eigene : [
    { type: 'text', text: auftrag(lesung, eigene) },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + base64(lesung.bild) } },
  ];
  const neu = [...verlauf, { role: 'user', content: inhalt }], da = await modelle(), jetzt = Date.now();
  const textReicht = (lesung.text ?? '').length >= 12 && !(lesung.guete < 75);
  const stufen = STUFEN.map(st => ({ st, ids: st.modelle.filter(m => m === 'openrouter/free' || !da || da.has(m)) }))
    .filter(({ st, ids }) => ids.length && (st.bild || textReicht))
    .sort((a, b) => (a.st.pause > jetzt) - (b.st.pause > jetzt));                  // eben ausgefallene nach hinten
  const ausfaelle = [];
  for (const { st, ids } of knapp ? stufen.slice(0, 2) : [...stufen, stufen[0]]) {
    const zuletzt = ausfaelle.at(-1);
    if (zuletzt) { beiText(''); beiStand(`${zuletzt.modell} ${grund(zuletzt)}. Ich frage ${kurz(ids[0])} …`); } else beiStand(`${kurz(ids[0])} prüft …`);
    if (ausfaelle.length === stufen.length) await warte(Math.min(8000, Math.max(3000, ausfaelle[0].warten)));   // zum Schluss die erste noch einmal
    try {
      const a = await frageStufe({ st, ids, neu, schluessel, antwort, beiText, signal, abruf });
      st.pause = st.folge = 0;
      lesung.gespraech = { dienst: 'openrouter', verlauf: [...neu, { role: 'assistant', content: a.text }] };
      return a;
    } catch (e) {
      if (!(e instanceof Ausfall)) throw e;
      console.warn(`${ids[0]}: ${e.nr} ${e.message}`); e.modell = kurz(ids[0]);
      st.folge = (st.folge ?? 0) + 1; st.pause = Date.now() + Math.min(9e5, 3e4 * 2 ** st.folge); ausfaelle.push(e);      // 1, 2, 4 … höchstens 15 Minuten meiden
    }
  }
  if (ausfaelle.every(e => e.nr === 404)) throw new Hinweis('Dein OpenRouter-Konto lässt gerade kein kostenloses Modell zu. Erlaube kostenlose Modelle auf openrouter.ai unter Settings, Privacy.');
  const liste = [...new Map(ausfaelle.map(e => [e.modell, `${e.modell} ${grund(e)}`])).values()].join(', ');
  throw Object.assign(new Hinweis(`Kostenlose KI fällt aus: ${liste}.`), { spaeter: 30000 });
}
/** Was ist mit dem Modell? So steht es auf der Karte, statt immer nur „überlastet“. */
const GRUENDE = { 408: 'antwortet nicht innerhalb von 25 Sekunden', 429: 'ist überlastet, der Anbieter drosselt kostenlose Anfragen', 404: 'ist für dein Konto nicht freigegeben', 400: 'lehnt die Anfrage ab', 413: 'nimmt so große Bilder nicht an' };
export const grund = e => GRUENDE[e.nr] ?? (e.nr >= 500 ? 'ist überlastet' : /leer|abgebrochen/.test(e.message) ? 'bricht die Antwort ab' : 'ist nicht erreichbar');
const kurz = id => id.replace(/^.*\//, '').replace(/:free$/, '').replace(/^free$/, 'ein anderes Modell');

async function frageStufe({ st, ids, neu, schluessel, antwort, beiText, signal, abruf }) {
  const nurText = c => typeof c === 'string' ? c : c.filter(t => t.type === 'text').map(t => t.text).join('\n');
  const messages = [
    { role: 'system', content: st.bild ? rolle(antwort) : rolle(antwort) + '\n\nDiesmal bekommst du kein Foto, nur den erkannten Text. Offensichtliche Lesefehler darin darfst du stillschweigend berichtigen.' },
    ...(st.bild ? neu : neu.map(m => ({ ...m, content: nurText(m.content) }))),
  ];
  const halt = new AbortController(), ab = () => halt.abort();
  signal?.addEventListener('abort', ab);
  let uhr, zuLange = false;
  const geduld = ms => { clearTimeout(uhr); uhr = setTimeout(() => { zuLange = true; halt.abort(); }, ms); };
  geduld(25000);
  try {
    const r = await abruf('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: halt.signal, headers: { Authorization: `Bearer ${schluessel}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ models: ids, messages, stream: true, max_tokens: 4000, ...(st.denkt && { reasoning: st.denkt }) }),
    });
    if (!r.ok) {
      const f = (await r.json().catch(() => ({}))).error ?? {};
      throw deuteOffen(r.status, f, Number(r.headers.get('Retry-After')) * 1000 || 0);
    }
    const leser = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '', text = '', von = '', grund = null;
    for (;;) {
      const { done, value } = await leser.read();
      const zeilen = (rest + (value ?? '')).split('\n'); rest = done ? '' : zeilen.pop();
      for (const z of zeilen) {
        if (!z.startsWith('data:')) continue;                         // Lebenszeichen und Leerzeilen
        const roh = z.slice(5).trim();
        if (!roh || roh === '[DONE]') continue;
        const d = JSON.parse(roh);
        if (d.error) throw deuteOffen(Number(d.error.code), d.error);
        geduld(20000);
        von = d.model ?? von;
        const w = d.choices?.[0];
        if (w?.delta?.content) { text += w.delta.content; beiText(text); }
        grund = w?.finish_reason ?? grund;
      }
      if (done) break;
    }
    text = text.trim();
    if (!text || grund === 'error') throw new Ausfall(0, 'leere oder abgebrochene Antwort');
    return { text, gekuerzt: grund === 'length', dollar: 0, von: kurz(von) };
  } catch (e) {
    if (e instanceof Hinweis || e instanceof Ausfall) throw e;
    if (zuLange) throw new Ausfall(408, 'keine Antwort');
    if (signal?.aborted) throw new Hinweis('Abgebrochen.');
    if (globalThis.navigator?.onLine === false) throw new Hinweis('Kein Internet. Verbindung prüfen.');
    throw new Ausfall(0, e.message);
  } finally { clearTimeout(uhr); signal?.removeEventListener('abort', ab); }
}
/** Fehler am Konto melden, alles andere gilt als Ausfall dieser Stufe. */
function deuteOffen(nr, { message: text = '', metadata } = {}, warten = 0) {
  if (nr === 401) return new Hinweis('Die Anmeldung bei OpenRouter gilt nicht mehr. Bitte in den Einstellungen neu anmelden.');
  if (nr === 402) return new Hinweis('Das OpenRouter-Konto ist im Minus oder das Limit des Zugangs ist erreicht.');
  if (nr === 429 && /per.?day|daily/i.test(text)) return new Hinweis('Die kostenlosen Fragen für heute sind aufgebraucht. Nach Mitternacht (Weltzeit) geht es weiter.');
  if (nr === 429 && /per.?min/i.test(text)) return Object.assign(new Hinweis('Das waren zu viele Fragen in einer Minute.'), { spaeter: 30000 });
  return new Ausfall(nr, String(metadata?.raw ?? text), warten);
}

async function frageClaude({ schluessel, modell, lesung, verlauf, antwort, eigene = '', aufwand, beiText = () => {}, signal, abruf }) {
  const { default: Anthropic } = await lade();
  const wahl = MODELLE[modell];
  const client = new Anthropic({ apiKey: schluessel, dangerouslyAllowBrowser: true, ...(abruf && { fetch: abruf }) });
  const inhalt = verlauf.length ? [{ type: 'text', text: eigene }] : [
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64(lesung.bild) } },
    { type: 'text', text: auftrag(lesung, eigene) },
  ];
  const messages = [...verlauf, { role: 'user', content: inhalt }];
  const anfrage = { model: modell, max_tokens: 16000, system: rolle(antwort), output_config: { effort: aufwandVon(aufwand) }, messages };
  try {
    const strom = wahl.ausweich
      ? client.beta.messages.stream({ ...anfrage, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
      : client.messages.stream(anfrage, { signal });
    let text = '';
    strom.on('text', t => { text += t; beiText(text); });
    const m = await strom.finalMessage();
    if (m.stop_reason === 'refusal') throw new Hinweis('Claude hat diese Anfrage abgelehnt.');
    text = m.content.filter(c => c.type === 'text').map(c => c.text).join('').trim();
    lesung.gespraech = { dienst: 'claude', verlauf: [...messages, { role: 'assistant', content: m.content }] };
    const u = m.usage;
    return { text, von: m.model, gekuerzt: m.stop_reason === 'max_tokens', dollar: (u.input_tokens * wahl.ein + u.output_tokens * wahl.aus) / 1e6 };
  } catch (e) {
    throw e instanceof Hinweis ? e : deute(e, Anthropic);
  }
}

export class Hinweis extends Error {}

// --- Claude auf dem eigenen Rechner, über das kleine Programm im Ordner helfer ---
const HELFER = 'http://127.0.0.1:8779';
/** Wie lange Claude nachdenkt. Mehr bei einer zweiten Meinung. */
const aufwandVon = a => ['low', 'medium', 'high', 'xhigh', 'max'].includes(a) ? a : 'medium';
/** Kurzantwort mit „?“ wie „Frage 12: d?“: Dann lohnt eine zweite Meinung. Nicht bei „?, abgeschnitten“. */
export const unsicher = (t = '') => t.split('\n').some(z => { const r = z.split(':').pop().trim(); return r.length > 1 && r.length <= 30 && r.endsWith('?') && !r.startsWith('?'); });
const HELFER_FEHLER = {
  abgemeldet: 'Claude ist am Laptop abgemeldet. Gib dort in PowerShell „claude auth login“ ein und frag dann neu.',
  limit: 'Das Nutzungslimit deines Claude-Kontos ist gerade erreicht.', zeit: 'Claude am Laptop hat zu lange gebraucht.',
};
/** Läuft der Helfer? Der Browser fragt beim ersten Mal, ob die Seite auf diesen Rechner zugreifen darf. */
export const helferDa = (abruf = (...a) => fetch(...a)) => abruf(`${HELFER}/zustand`, { signal: AbortSignal.timeout(60000) }).then(r => r.json()).then(d => d.helfer === 1).catch(() => false);
export async function frageHelfer({ lesung, antwort, eigene = '', bisher = '', aufwand, beiText = () => {}, abruf = (...a) => fetch(...a) }) {
  let r;
  try {
    r = await abruf(`${HELFER}/frage`, { method: 'POST', signal: AbortSignal.timeout(100000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rolle: rolle(antwort), text: auftrag(lesung, eigene) + (bisher ? `\n\nDeine bisherige Antwort:\n${bisher.slice(-6000)}` : ''), bild: base64(lesung.bild), aufwand: aufwandVon(aufwand) }) });
  } catch { throw new Hinweis('Der Claude-Helfer am Laptop antwortet nicht. Läuft er noch?'); }
  if (!r.ok) throw new Hinweis(`Der Claude-Helfer am Laptop lehnt die Anfrage ab (${r.status}).`);
  const leser = r.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let rest = '', text = ''; ;) {
    const { done, value } = await leser.read().catch(() => ({ done: true }));
    const zeilen = (rest + (value ?? '')).split('\n'); rest = done ? '' : zeilen.pop();
    for (const z of zeilen) {
      if (!z.trim()) continue;
      const d = JSON.parse(z);
      if (d.mehr) { text += d.mehr; beiText(text); }
      if (d.fehler) throw new Hinweis(HELFER_FEHLER[d.fehler] ?? 'Claude am Laptop konnte nicht antworten.');
      if (d.fertig != null) return { text: d.fertig.trim() || text.trim(), gekuerzt: false, dollar: 0, von: 'Claude am Laptop' };
    }
    if (done) throw new Hinweis('Claude am Laptop hat die Antwort abgebrochen.');
  }
}

function deute(e, A) {
  if (e instanceof A.APIUserAbortError) return new Hinweis('Abgebrochen.');
  if (e instanceof A.AuthenticationError) return new Hinweis('Der API-Schlüssel stimmt nicht. Bitte in den Einstellungen prüfen.');
  if (e instanceof A.PermissionDeniedError) return new Hinweis('Der Schlüssel darf dieses Modell nicht nutzen.');
  if (e instanceof A.RateLimitError) return new Hinweis('Zu viele Anfragen. Kurz warten, dann erneut fragen.');
  if (e instanceof A.PaymentRequiredError || /credit balance/i.test(e.message)) return new Hinweis('Auf dem API-Konto ist kein Guthaben.');
  if (e instanceof A.APIConnectionError) return new Hinweis('Claude ist nicht erreichbar. Internetverbindung prüfen.');
  if (e instanceof A.APIError) return new Hinweis(`Claude meldet einen Fehler (${e.status ?? 'ohne Nummer'}): ${e.message}`);
  return new Hinweis(`Unerwarteter Fehler: ${e.message}`);
}

export function auftrag({ text, x, y, frage = '', guete = 100 }, eigene) {
  const ort = x == null ? '' : `Der Mauszeiger steht im Ausschnitt bei ${Math.round(x * 100)} % von links und ${Math.round(y * 100)} % von oben.\n`;
  const unsicher = !text?.trim() || guete < 75 ? 'Die Texterkennung hat hier nichts oder nur unsicher gelesen. Lies den Text selbst aus dem Foto.\n' : '';
  return `${ort}${unsicher}${frage ? `Am Mauszeiger steht diese Frage: ${frage}\n` : ''}Erkannter Text:\n<erkannt>\n${text || '(nichts erkannt)'}\n</erkannt>${eigene ? `\n\nMeine Frage dazu: ${eigene}` : ''}`;
}

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
