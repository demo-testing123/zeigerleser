// Fragt Claude: über den Claude-Helfer am Laptop (Claude Code mit dem eigenen Konto) oder, mit eigenem
// Schlüssel, direkt über die Claude-API (nach Verbrauch).
const SDK = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.23.0/+esm';

// Preise in US-Dollar je Million Tokens, Stand November 2026 (nur für die Schätzung in der App).
export const MODELLE = {
  'claude-opus-5-5': { name: 'Claude Opus 5.5 (am gründlichsten)', ein: 4, aus: 20, ausweich: true },
  'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5 (flott)', ein: 2, aus: 10, ausweich: true },
  'claude-haiku-5-5': { name: 'Claude Haiku 5.5 (am günstigsten)', ein: .1, aus: .5, ausweich: false },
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
 */
export function frage(o) {
  const alt = o.lesung.gespraech;
  return frageClaude({ ...o, verlauf: alt?.dienst === 'claude' ? alt.verlauf : [] });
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
/** Wie lange Claude nachdenkt. Mehr bei einer zweiten Meinung, die dann auch Opus gibt. */
const aufwandVon = a => ['low', 'medium', 'high', 'xhigh', 'max'].includes(a) ? a : 'medium';
/** Kurzantwort mit „?“ wie „Frage 12: d?“: Dann lohnt eine zweite Meinung. Nicht bei „?, abgeschnitten“. */
export const unsicher = (t = '') => t.split('\n').some(z => { const r = z.split(':').pop().trim(); return r.length > 1 && r.length <= 30 && r.endsWith('?') && !r.startsWith('?'); });
const HELFER_FEHLER = {
  abgemeldet: 'Claude ist am Laptop abgemeldet. Gib dort in PowerShell „claude auth login“ ein und frag dann neu.',
  limit: 'Das Nutzungslimit deines Claude-Kontos ist gerade erreicht.', zeit: 'Claude am Laptop hat zu lange gebraucht.',
};
/** Läuft der Helfer? Der Browser fragt beim ersten Mal, ob die Seite auf diesen Rechner zugreifen darf. */
export const helferDa = (abruf = (...a) => fetch(...a)) => abruf(`${HELFER}/zustand`, { signal: AbortSignal.timeout(60000) }).then(r => r.json()).then(d => d.helfer === 1).catch(() => false);
export async function frageHelfer({ lesung, antwort, eigene = '', bisher = '', aufwand, modell, beiText = () => {}, abruf = (...a) => fetch(...a) }) {
  let r;
  try {
    r = await abruf(`${HELFER}/frage`, { method: 'POST', signal: AbortSignal.timeout(100000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rolle: rolle(antwort), text: auftrag(lesung, eigene) + (bisher ? `\n\nDeine bisherige Antwort:\n${bisher.slice(-6000)}` : ''), bild: base64(lesung.bild), aufwand: aufwandVon(aufwand), modell: modell === 'opus' ? 'opus' : 'sonnet' }) });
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
