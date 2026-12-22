# Zeigerleser

Eine Web-App, die mit der Kamera einen anderen Bildschirm filmt, dem Mauszeiger darauf folgt und den Text an dieser Stelle liest. Auf Wunsch beantwortet eine KI die Fragen, die dort stehen: kostenlos mit offenen Modellen oder mit Claude.

## Benutzen

1. Am Laptop, der gelesen werden soll, die Seite öffnen und „Es soll gelesen werden“ wählen. Er zeigt vier Marken und einen QR-Code.
2. Den Code mit dem Handy scannen, die Kamera erlauben und das Handy schräg neben oder vor den Laptop stellen, gern auch etwas von unten. Es muss alle vier Marken sehen. Hochkant, quer oder kopfüber ist egal: Die Richtung erkennt die App beim Einrichten am QR-Code.
3. Das Handy prüft, wie klein die Schrift sein darf. Ist sie lesbar, wechselt der Laptop von selbst zur Live-Anzeige. Das Handy stehen lassen.
4. Die Maus kurz bewegen. Bleibt der Zeiger stehen, wird dort gelesen. Die KI beantwortet jede Frage, die im Bild zu sehen ist, in einer eigenen Zeile mit Nummer und Buchstabe, etwa „Frage 3: b“, bei mehreren richtigen Antworten alle, etwa „Frage 8: a, c, d“; ist sie unsicher, etwa „Frage 12: d?“, denkt Claude von selbst noch einmal länger nach. Steht eine Frage mit Nummer später wieder im Bild, kommt die gemerkte Antwort ohne neue Anfrage („gemerkt“). Zeigt die Seite nach dem Abgeben die Lösungen, nennt die KI sie mit „(Lösung)“ und die Karte zeigt, wie viele der vorherigen Antworten stimmten. Schon gesetzte Haken vergleicht sie mit ihrer Antwort („✓“). Ist ein Bild zu unscharf und die Texterkennung liest nichts, geht es nicht an die KI; es wird gleich noch einmal gelesen. mit Begründung lässt es sich unter Einstellungen, „Antwort der KI“, wählen. Erkennt die Texterkennung nichts Sicheres, geht das Foto trotzdem an die KI, und sie liest es selbst. Die Frage, auf der oder unter der die Maus steht, steht oben auf der Karte. Mit „Alles“ statt „Absatz“ bekommt die KI den ganzen Bildschirm und beantwortet alle Fragen darauf. Die Antwort erscheint am Handy und am Laptop.
5. Sollen die Ergebnisse zusätzlich auf ein weiteres Gerät: „Handy koppeln“ und den QR-Code mit dem Handy scannen.

**Anzeige am Laptop:** Drei Zeilen zeigen live, ob das Handy verbunden ist, was es liest und wo die KI-Prüfung steht. Darunter stehen Frage und Antwort, auf Wunsch auch Bild und gelesener Text. In Chrome und Edge öffnet „Kleines Fenster“ die Anzeige in einem Fenster, das über allen anderen bleibt. Es lässt sich verschieben und vergrößern. Das Handy weiß, wo es liegt, und liest dort nicht mit. Steht die Maus darin, pausiert das Lesen. In anderen Browsern bleibt die Anzeige auf der Seite selbst: Fenster neben das legen, was gelesen werden soll. Der Tab muss offen bleiben. „Neu ausrichten“ zeigt die Marken noch einmal, etwa wenn das Handy verrutscht ist.

Ohne Einrichtung am Laptop geht es auch: auf dem Handy „Es filmt den anderen Bildschirm“ wählen. Die App sucht den Bildschirm dann an seiner Helligkeit, notfalls zieht man die vier Ecken von Hand.

**Wie schräg?** In der Simulation blieb normale Schrift (20 Pixel) mit einer 1080p-Kamera bis etwa 50° lesbar, mit 4K bis etwa 60° (0° = genau davor). Das gilt von der Seite wie von unten. Spiegelungen und blasse Bildschirme senken die Grenze.

**Schlecht gelesen?** Dunkle, verrauschte oder spiegelnde Bilder sind kein großes Problem, Unschärfe schon. Das Handy fest anlehnen und quer stellen, sodass der Bildschirm das Kamerabild möglichst füllt. Füllt er es nicht, zoomt die App beim Ausrichten selbst heran, wenn Handy und Browser das können. Von Hand geht es mit + und − im Kamerabild, mit zwei Fingern oder vom Einrichtungsbildschirm am Laptop aus. Chrome fragt dafür unter Umständen einmal, ob die Seite die Kamera „bewegen“ darf: erlauben. Unter den Einstellungen am Handy steht, wie groß das Kamerabild ist und ob sich zoomen lässt. Safari auf dem iPhone lässt keinen Zoom zu, dann das Handy näher stellen. Solange die Maus ruht, sammelt die App Bilder und liest das schärfste. Ist sie sich trotzdem unsicher, nimmt sie ein schärferes, sobald es eins gibt, oder rechnet aus bis zu vier Aufnahmen die Unschärfe heraus. Das hilft gegen Wackeln und kurzes Suchen des Autofokus, nicht gegen dauerhaft starke Unschärfe.

Verliert die App den Zeiger, hilft am gefilmten Rechner ein großer, knallbunter Mauszeiger. Dann in den Einstellungen „An der Farbe“ wählen und den Zeiger im Kamerabild antippen.

## KI

Eingerichtet wird sie auf dem Handy, am besten vor dem Aufstellen. Das filmende Gerät fragt und schickt die Antworten an alle gekoppelten Geräte. Hat es keinen Zugang, fragt ein gekoppeltes Gerät, das einen hat.

- **Offene KI, kostenlos:** in den Einstellungen „Kostenlos bei OpenRouter anmelden“. Bis zu 50 Fragen am Tag, 20 in der Minute; 1000 am Tag, wenn man einmal mindestens 10 Dollar Guthaben gekauft hat. Die App fragt Gemma 4. Ist es überlastet (Fehler 503), weicht sie von selbst auf Modelle anderer Anbieter aus und meidet das überlastete Modell eine Weile, bei wiederholtem Ausfall bis zu 15 Minuten. Einige davon bekommen nur den erkannten Text, kein Bild. Antwortet keines, versucht sie es nach 30 Sekunden noch einmal. Auf der Karte steht, was mit dem Modell war, etwa dass der Anbieter drosselt oder nach 25 Sekunden keine Antwort kam. Deren Anbieter dürfen Anfragen unter Umständen speichern und zum Training nutzen. Läuft der Claude-Helfer am Laptop, fragt die App zuerst ihn und nimmt die kostenlose KI nur als Ersatz (umstellbar unter Einstellungen, „Zuerst fragen“).
- **Claude auf dem Laptop als Ersatz (Windows):** Ist Claude Code auf dem Laptop installiert und angemeldet, kann es einspringen, wenn die kostenlose KI ausfällt oder gar nicht eingerichtet ist. Dazu `helfer/Claude-Helfer.cmd` starten, das Fenster offen lassen und in der Anzeige am Laptop „Einschalten“ klicken. Der Browser fragt einmal, ob die Seite auf diesen Rechner zugreifen darf. Die Antworten zählen zum Verbrauch des Claude-Kontos. Meldet Claude sich ab, hilft `claude auth login` in PowerShell.
- **Claude:** API-Schlüssel aus der Claude Console eintragen. Abgerechnet wird nach Verbrauch, getrennt vom claude.ai-Abo.
- **Ohne Zugang:** „An Claude-App teilen“ schickt Foto und Text über das Teilen-Menü des Handys. Das geht nur von Hand, Ausschnitt für Ausschnitt.

## Welche Daten wohin gehen

- Kamerabild und Texterkennung bleiben auf dem filmenden Gerät.
- Ausschnitte, Texte und Antworten liegen nur im Arbeitsspeicher der geöffneten Seite (höchstens die letzten 40) und sind nach dem Schließen weg.
- Gekoppelte Geräte sprechen verschlüsselt direkt miteinander (WebRTC). PeerJS stellt den Kontakt her und leitet verschlüsselt weiter, wenn das Netz keine direkte Verbindung zulässt.
- An die gewählte KI (OpenRouter und dessen Modellanbieter oder Anthropic) gehen nur der Ausschnitt, der gelesene Text und eigene Rückfragen, und nur mit eingerichtetem Zugang.
- Der Claude-Helfer ist nur vom selben Rechner erreichbar und antwortet nur dieser Seite. Er gibt den Ausschnitt und den Text an Claude Code weiter, das dabei keine Werkzeuge und keinen Zugriff auf Dateien hat. Von dort gehen sie an Anthropic. Jeden Ausschnitt legt der Helfer mit dem gelesenen Text und der Antwort in `Downloads\Zeigerleser-Bilder` ab, nur auf diesem Rechner und höchstens die neuesten 300. Wer das nicht will, startet ihn mit `-OhneAblage`. Textdateien (.txt, .md) in `Downloads\Zeigerleser-Unterlagen`, etwa Übungen mit Lösungsskizzen aus dem Kurs, gibt der Helfer bei jeder Frage an Claude mit. Claude richtet sich bei Fachfragen dann nach diesen Unterlagen. Sie bleiben auf dem Rechner und gehen nur an Claude, nicht an die kostenlose KI.
- Bibliotheken und Schrift kommen mit fester Version von cdn.jsdelivr.net, die Modelle der Texterkennung (PP-OCR, rund 10 MB, einmalig) mit Prüfsumme von huggingface.co.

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
| `js/zeigerfrei.js` | Text unter dem Mauszeiger aus früheren Aufnahmen ergänzen |
| `js/lesen.js` | Texterkennung wählen (PP-OCR, ersatzweise Tesseract), Fragen erkennen, Schriftprobe |
| `js/leser-worker.js` | PP-OCR im Hintergrund: Zeilen finden und lesen, Unschärfe herausrechnen |
| `js/zeilen.js` | gelesene Felder zu Zeilen zusammensetzen, Arbeit auf Prozesse verteilen |
| `js/kamera.js` | Autofokus und Zoom der Handykamera |
| `js/scharf.js` | Hebt die schärfsten Kamerabilder der letzten Sekunde auf |
| `js/ki.js` | Anfragen an offene Modelle (OpenRouter) und Claude |
| `helfer/` | Claude-Helfer: lässt die Seite das installierte Claude Code fragen |
| `js/anmelden.js` | Anmeldung bei OpenRouter |
| `js/verbindung.js` | Kopplung der Geräte, QR-Code |
| `js/szene.js` | nachgestellter Monitor und Seitenkamera für Probelauf und Prüfseite |
| `js/main.js` | Oberfläche und Ablauf |
