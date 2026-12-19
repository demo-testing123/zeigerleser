// Anmeldung bei OpenRouter (OAuth mit PKCE): Der Nutzer meldet sich dort an und gibt einen Zugang frei.
// Passwörter sieht diese Seite nie. Der Zugang ist auf 1 Dollar begrenzt, kostenlose Modelle verbrauchen nichts.
const MERK = 'zeigerleser.anmeldung';
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function anmeldeAdresse() {
  const pruefer = b64url(crypto.getRandomValues(new Uint8Array(32))), stand = b64url(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem(MERK, JSON.stringify({ pruefer, stand, hash: location.hash }));
  const u = new URL('https://openrouter.ai/auth');
  u.search = new URLSearchParams({
    callback_url: location.origin + location.pathname, code_challenge_method: 'S256', state: stand, key_label: 'Zeigerleser', limit: '1',
    code_challenge: b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pruefer)))),
  });
  return u.href;
}

/** Nach der Rückkehr von OpenRouter: tauscht den Code gegen den Zugang. Sonst null. */
export async function zurueckVonAnmeldung(abruf = (...a) => fetch(...a)) {
  const p = new URLSearchParams(location.search), code = p.get('code');
  if (!code) return null;
  let merk = null;
  try { merk = JSON.parse(sessionStorage.getItem(MERK)); sessionStorage.removeItem(MERK); } catch { /* ohne Speicher */ }
  history.replaceState(null, '', location.pathname + (merk?.hash ?? ''));
  if (!merk || p.get('state') !== merk.stand) throw new Error('Die Anmeldung passt nicht zu dieser Sitzung. Bitte noch einmal anmelden.');
  const r = await abruf('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: merk.pruefer, code_challenge_method: 'S256' }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.key) throw new Error('OpenRouter hat die Anmeldung nicht bestätigt. Bitte noch einmal versuchen.');
  return d.key;
}

/** Wie viele kostenlose Fragen sind heute noch übrig? null = unbekannt. */
export async function restHeute(schluessel) {
  try {
    const r = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${schluessel}` } });
    return (await r.json()).data?.free_model_daily_requests?.remaining ?? null;
  } catch { return null; }
}
