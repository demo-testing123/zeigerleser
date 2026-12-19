# Zeigerleser

Eine Web-App, die mit der Kamera einen anderen Bildschirm filmt, dem Mauszeiger darauf folgt und den Text an dieser Stelle liest. Auf Wunsch beantwortet eine KI die Fragen, die dort stehen: kostenlos mit offenen Modellen oder mit Claude.

## Benutzen

1. Am Laptop, der gelesen werden soll, die Seite öffnen und „Es soll gelesen werden“ wählen. Er zeigt vier Marken und einen QR-Code.
2. Den Code mit dem Handy scannen, die Kamera erlauben und das Handy schräg neben den Laptop stellen. Es muss alle vier Marken sehen.
3. Das Handy prüft, wie klein die Schrift sein darf, und beide Geräte zeigen das Ergebnis. Steht dort „Fertig“, die Einrichtung am Laptop schließen und das Handy stehen lassen.
4. Die Maus kurz bewegen. Bleibt der Zeiger stehen, wird dort gelesen. Antippen im Kamerabild geht auch.
5. Sollen die Ergebnisse auf ein zweites Gerät: „Handy koppeln“ und den QR-Code mit dem Handy scannen.

Ohne Einrichtung am Laptop geht es auch: auf dem Handy „Es filmt den anderen Bildschirm“ wählen. Die App sucht den Bildschirm dann an seiner Helligkeit, notfalls zieht man die vier Ecken von Hand.

**Wie schräg?** In der Simulation blieb normale Schrift (20 Pixel) mit einer 1080p-Kamera bis etwa 50° lesbar, mit 4K bis etwa 60° (0° = genau davor). Spiegelungen und blasse Bildschirme senken die Grenze.

Verliert die App den Zeiger, hilft am gefilmten Rechner ein großer, knallbunter Mauszeiger. Dann in den Einstellungen „An der Farbe“ wählen und den Zeiger im Kamerabild antippen.

## KI

Eingerichtet wird sie auf dem Gerät, das die Antworten zeigt, am besten vor dem Aufstellen.

- **Offene KI, kostenlos:** in den Einstellungen „Kostenlos bei OpenRouter anmelden“. Bis zu 50 Fragen am Tag, 20 in der Minute. Die App fragt Gemma 4, bei Überlastung andere kostenlose Modelle. Deren Anbieter dürfen Anfragen unter Umständen speichern und zum Training nutzen.
- **Claude:** API-Schlüssel aus der Claude Console eintragen. Abgerechnet wird nach Verbrauch, getrennt vom claude.ai-Abo.
- **Ohne Zugang:** „An Claude-App teilen“ schickt Foto und Text über das Teilen-Menü des Handys. Das geht nur von Hand, Ausschnitt für Ausschnitt.

## Welche Daten wohin gehen

- Kamerabild und Texterkennung bleiben auf dem filmenden Gerät.
- Gekoppelte Geräte sprechen verschlüsselt direkt miteinander (WebRTC). PeerJS stellt den Kontakt her und leitet verschlüsselt weiter, wenn das Netz keine direkte Verbindung zulässt.
- An die gewählte KI (OpenRouter und dessen Modellanbieter oder Anthropic) gehen nur der Ausschnitt, der gelesene Text und eigene Rückfragen, und nur mit eingerichtetem Zugang.
- Bibliotheken, Schrift und Sprachdaten kommen mit fester Version von cdn.jsdelivr.net.

## Entwickeln

Reines HTML, CSS und JavaScript, kein Build-Schritt.

```
python werkzeuge/server.py 8778
```

Danach `http://localhost:8778/` öffnen. `test.html` prüft Entzerrung, Zeigerverfolgung, Textauswertung, den Blick von der Seite und die KI-Anfragen gegen nachgebaute Dienste. Die Kamera geht im Browser nur über https oder auf localhost.

| Datei | Aufgabe |
|---|---|
| `js/bild.js` | Bildschirm und Einrichtungsmarken finden, entzerren, Ausschnitt an Textlücken ausrichten |
| `js/zeiger.js` | Mauszeiger verfolgen, nach Bewegung oder Farbe |
| `js/lesen.js` | Texterkennung mit Tesseract, Fragen erkennen, Schriftprobe |
| `js/ki.js` | Anfragen an offene Modelle (OpenRouter) und Claude |
| `js/anmelden.js` | Anmeldung bei OpenRouter |
| `js/verbindung.js` | Kopplung der Geräte, QR-Code |
| `js/szene.js` | nachgestellter Monitor und Seitenkamera für Probelauf und Prüfseite |
| `js/main.js` | Oberfläche und Ablauf |
