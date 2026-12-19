// Fragt Claude direkt vom Gerät aus, mit dem Schlüssel des Nutzers.
const SDK = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.23.0/+esm';

// Preise in US-Dollar je Million Tokens, Stand November 2026 (nur für die Schätzung in der App)
export const MODELLE = {
  'claude-opus-5-5': { name: 'Opus 5.5 (gründlich)', ein: 4, aus: 20, ausweich: true },
  'claude-sonnet-5-5': { name: 'Sonnet 5.5 (flott)', ein: 2, aus: 10, ausweich: true },
  'claude-haiku-5-5': { name: 'Haiku 5.5 (am schnellsten, am günstigsten)', ein: .1, aus: .5, ausweich: false },
};

const ROLLE = `Du hilfst jemandem, der mit einer Kamera einen anderen Bildschirm filmt und deine Antwort auf dem Handy liest.
Du bekommst einen Ausschnitt rund um den Mauszeiger als Foto und dazu den Text, den eine einfache Texterkennung gelesen hat. Das Foto ist maßgeblich, der erkannte Text kann Fehler enthalten.

Steht im Ausschnitt eine Frage oder Aufgabe, dann beantworte sie: zuerst die Antwort in einem Satz, danach höchstens drei kurze Sätze Begründung. Bei Auswahlmöglichkeiten nenne die richtige mit ihrem Buchstaben und Wortlaut. Stehen mehrere Fragen da, beantworte die, die dem Mauszeiger am nächsten ist.
Steht keine Frage da, sag in ein bis zwei Sätzen, worum es geht.
Ist etwas Entscheidendes unscharf oder abgeschnitten, sag genau, was fehlt, statt zu raten. Wenn du dir bei der Antwort nicht sicher bist, sag das.
Antworte in der Sprache des Ausschnitts, als reinen Text ohne Markdown.`;

let sdk;
const lade = () => (sdk ??= import(SDK).catch(e => { sdk = null; throw e; }));

/**
 * lesung: { bild: Uint8Array (JPEG), text, x, y (Zeiger im Ausschnitt, 0..1), gespraech? }
 * Das Gespräch wird nur verlängert, nie geändert: So bleiben Rückfragen im Zusammenhang.
 */
export async function frage({ schluessel, modell, lesung, eigene = '', beiText = () => {}, signal, abruf }) {
  const { default: Anthropic } = await lade();
  const wahl = MODELLE[modell];
  const client = new Anthropic({ apiKey: schluessel, dangerouslyAllowBrowser: true, ...(abruf && { fetch: abruf }) });
  const verlauf = lesung.gespraech ?? [];
  const inhalt = verlauf.length ? [{ type: 'text', text: eigene }] : [
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64(lesung.bild) } },
    { type: 'text', text: auftrag(lesung, eigene) },
  ];
  const messages = [...verlauf, { role: 'user', content: inhalt }];
  const anfrage = { model: modell, max_tokens: 16000, system: ROLLE, output_config: { effort: 'low' }, messages };
  try {
    const strom = wahl.ausweich
      ? client.beta.messages.stream({ ...anfrage, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
      : client.messages.stream(anfrage, { signal });
    let text = '';
    strom.on('text', t => { text += t; beiText(text); });
    const m = await strom.finalMessage();
    if (m.stop_reason === 'refusal') throw new Hinweis('Claude hat diese Anfrage abgelehnt.');
    text = m.content.filter(c => c.type === 'text').map(c => c.text).join('').trim();
    lesung.gespraech = [...messages, { role: 'assistant', content: m.content }];
    const u = m.usage;
    return { text, gekuerzt: m.stop_reason === 'max_tokens', dollar: (u.input_tokens * wahl.ein + u.output_tokens * wahl.aus) / 1e6 };
  } catch (e) {
    throw e instanceof Hinweis ? e : deute(e, Anthropic);
  }
}

export class Hinweis extends Error {}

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

export function auftrag({ text, x, y }, eigene) {
  const ort = x == null ? '' : `Der Mauszeiger steht im Ausschnitt bei ${Math.round(x * 100)} % von links und ${Math.round(y * 100)} % von oben.\n`;
  return `${ort}Erkannter Text:\n<erkannt>\n${text || '(nichts erkannt)'}\n</erkannt>${eigene ? `\n\nMeine Frage dazu: ${eigene}` : ''}`;
}

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
