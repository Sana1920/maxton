# Zyklusblatt

Web-App zur Zyklusbeobachtung nach der symptothermalen Methode (Sensiplan). Läuft offline, alle Daten bleiben auf dem Gerät.

## Auf GitHub Pages veröffentlichen

1. Auf github.com einloggen, oben rechts **+** → **New repository**.
2. Name z. B. `zyklusblatt`, **Public** auswählen (GitHub Pages ist für private Repositories nur mit bezahltem Konto verfügbar; deine Zyklusdaten landen nie im Repository, nur der Programmcode), **Create repository**.
3. Auf der neuen Seite **uploading an existing file** anklicken.
4. Den **Inhalt** des entpackten Ordners hineinziehen (index.html, app.js, … und den Ordner `icons`), nicht den Ordner selbst. Unten **Commit changes**.
5. Im Repository **Settings** → links **Pages** → bei *Branch* `main` und `/ (root)` wählen → **Save**.
6. Nach 1–2 Minuten erscheint oben die Adresse, z. B. `https://DEINNAME.github.io/zyklusblatt/`.

## Auf dem iPhone installieren

1. Die Adresse in **Safari** öffnen.
2. Teilen-Symbol → **Zum Home-Bildschirm** → **Hinzufügen**.
3. Die App ab jetzt **immer über das Icon** öffnen. Safari und die Home-Bildschirm-App haben getrennte Speicher.

## Updates einspielen

Neue Dateien im Repository hochladen (gleiche Namen überschreiben) und in `sw.js` die Zeile `VERSION` erhöhen. Die App holt sich die neue Version beim nächsten Öffnen mit Internet; deine Daten bleiben erhalten.

## Sicherung

Unter **Mehr → Sicherung exportieren** eine JSON-Datei erzeugen und in der Dateien-App oder iCloud Drive speichern. Die App erinnert alle 14 Tage daran.

## Aufbau

- `engine.js` – Auswerteregeln (reine Funktionen, ohne Oberfläche)
- `app.js` – Oberfläche, Speicherung (IndexedDB), Export/Import
- `help.js` – Einweisung und Lexikon
- `sw.js`, `manifest.webmanifest` – Offline-Betrieb und Installation

Hinweis: Kein Medizinprodukt und kein Ersatz für einen NFP-Kurs.
