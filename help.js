// Einweisung und Lexikon. Texte bewusst einfach gehalten – sie ersetzen keinen Kurs.

export const ONBOARDING = [
  {
    title: 'Willkommen bei Zyklusblatt',
    body: `<p>Zyklusblatt hilft dir, deinen Zyklus nach der <b>symptothermalen Methode</b> zu beobachten und auszuwerten. Deine Daten bleiben nur auf diesem Gerät.</p>
<p>Die Methode beobachtet zwei Körperzeichen: deine <b>Aufwachtemperatur</b> und deinen <b>Zervixschleim</b>. Erst wenn beide übereinstimmen, gilt die Zeit nach dem Eisprung als unfruchtbar.</p>`,
  },
  {
    title: 'Bitte zuerst lernen',
    body: `<p>Die App ist eine Hilfe zum Dokumentieren, <b>kein Verhütungsmittel</b> und kein Ersatz für einen Kurs.</p>
<ul><li>Beobachte die ersten <b>3 Zyklen</b> nur und lerne deinen Körper kennen.</li>
<li>Wenn du die Methode zur Verhütung nutzen willst, lerne sie in einem <b>Sensiplan-Kurs</b> oder mit dem Buch „Natürlich und sicher“ und besprich deine ersten Kurven mit einer Beraterin.</li>
<li>Prüfe jede Auswertung selbst. Wenn du unsicher bist: Die Zeit gilt als fruchtbar.</li></ul>`,
  },
  {
    title: 'Temperatur messen',
    body: `<ul><li>Jeden Morgen <b>direkt nach dem Aufwachen</b>, vor dem Aufstehen, nach mindestens 1 Stunde Ruhe.</li>
<li>Möglichst immer zur <b>gleichen Uhrzeit</b>, mit demselben Thermometer.</li>
<li><b>Oral:</b> Spitze tief unter die Zunge, Mund geschlossen, etwa 3 Minuten bzw. wie in der Anleitung deines Thermometers. Den Messort im Zyklus nicht wechseln.</li>
<li>Trage den Wert mit zwei Nachkommastellen ein, z. B. 36,45.</li>
<li>Notiere <b>Störungen</b>: kurze Nacht, viel später gemessen, Alkohol, Krankheit, Reise, Stress. Werte, die deshalb aus der Reihe fallen, klammerst du aus.</li></ul>`,
  },
  {
    title: 'Zervixschleim beobachten',
    body: `<p>Achte tagsüber beim Toilettengang darauf, was du am Scheideneingang <b>fühlst</b>, und schau nach, ob du Schleim <b>siehst</b> (z. B. auf dem Toilettenpapier). Abends trägst du die beste Beobachtung des Tages ein.</p>
<table class="cat"><tr><td><b>t</b></td><td>trocken, rau, juckend</td></tr>
<tr><td><b>ø</b></td><td>nichts gefühlt, nichts gesehen</td></tr>
<tr><td><b>f</b></td><td>feucht, aber nichts gesehen</td></tr>
<tr><td><b>S</b></td><td>dicklich, weißlich, trüb, cremig, klebrig, nicht ziehbar</td></tr>
<tr><td><b>S+</b></td><td>glasig, durchsichtig, spinnbar wie rohes Eiweiß – oder ein nasses, glitschiges Gefühl</td></tr></table>`,
  },
  {
    title: 'So wertet die App aus',
    body: `<ul><li><b>Zyklusbeginn:</b> Die ersten 5 Tage gelten als unfruchtbar (5-Tage-Regel), aber nur, solange kein Schleim und kein feuchtes Gefühl auftritt. Nach 12 Zyklen kann die App genauer rechnen (Minus-8-Regel).</li>
<li><b>Temperatur:</b> 3 höhere Werte über den 6 vorherigen, der dritte mindestens 0,20 °C über der Hilfslinie.</li>
<li><b>Schleim:</b> der letzte Tag mit der besten Qualität (Höhepunkt) plus 3 Tage.</li>
<li><b>Unfruchtbar</b> ist es erst am Abend, an dem <b>beide</b> Zeichen ausgewertet sind.</li></ul>
<p>Unter jeder Kurve zeigt die App, welche Regel gegriffen hat. Im Lexikon unter „Mehr“ findest du alles noch einmal.</p>`,
  },
];

export const LEXIKON = [
  { id: 'zyklus', title: 'Zyklusbeginn', body: 'Ein neuer Zyklus beginnt am ersten Tag einer echten Menstruation (nicht bei einer Schmierblutung). Markiere diesen Tag unter „Heute“ mit „Neuer Zyklus beginnt hier“.' },
  { id: 'temp', title: 'Temperatur messen', body: ONBOARDING[2].body },
  { id: 'stoerung', title: 'Störungen und Ausklammern', body: '<p>Störungen können die Temperatur verfälschen: zu wenig Schlaf, deutlich früher oder später gemessen, Alkohol am Vorabend, Krankheit oder Fieber, Reisen mit Zeitverschiebung, Stress, manche Medikamente.</p><p>Notiere die Störung. Fällt der Wert dadurch aus der Reihe, <b>klammere ihn aus</b>. Er wird dann in der Auswertung übersprungen. Im Zweifel lieber ausklammern.</p>' },
  { id: 'schleim', title: 'Zervixschleim', body: ONBOARDING[3].body },
  { id: 'hilfslinie', title: 'Hilfslinie und höhere Messungen', body: '<p>Eine <b>erste höhere Messung</b> ist ein Wert, der höher ist als jeder der 6 gültigen Werte davor. Auf den höchsten dieser 6 Werte legt die App die <b>Hilfslinie</b>.</p><p><b>Normalfall:</b> 3 aufeinanderfolgende höhere Messungen über der Hilfslinie, die dritte mindestens 0,20 °C darüber.</p><p><b>Ausnahme 1:</b> Liegt die dritte nicht 0,20 °C darüber, muss eine vierte Messung über der Hilfslinie liegen.</p><p><b>Ausnahme 2:</b> Eine der höheren Messungen darf auf oder unter die Hilfslinie fallen. Sie zählt nicht mit, die dritte gezählte Messung muss dann 0,20 °C über der Hilfslinie liegen.</p><p>Beide Ausnahmen dürfen nicht kombiniert werden.</p>' },
  { id: 'hoehepunkt', title: 'Schleimhöhepunkt', body: '<p>Der Höhepunkt ist der <b>letzte Tag mit der besten Schleimqualität</b> in diesem Zyklus. Man erkennt ihn erst im Nachhinein, wenn die Qualität wieder abnimmt.</p><p>Die Schleimauswertung ist am Abend des <b>3. Tages nach dem Höhepunkt</b> abgeschlossen. Kommt vorher wieder die beste Qualität, verschiebt sich der Höhepunkt.</p>' },
  { id: 'doppelt', title: 'Doppelte Kontrolle', body: 'Die Zeit nach dem Eisprung gilt erst als unfruchtbar, wenn Temperatur <b>und</b> Schleim ausgewertet sind – ab dem Abend des Tages, an dem das spätere der beiden Zeichen abgeschlossen ist.' },
  { id: 'start', title: '5-Tage- und Minus-8-Regel', body: '<p><b>5-Tage-Regel:</b> Die ersten 5 Zyklustage gelten als unfruchtbar.</p><p><b>Minus-8-Regel:</b> Sobald 12 Zyklen mit Temperaturauswertung vorliegen, nimmt die App den frühesten Zyklustag, an dem je eine erste höhere Messung lag, und zieht 8 ab. Liegt schon vorher eine erste höhere Messung am 12. Zyklustag oder früher, gilt die Minus-8-Regel sofort.</p><p>In beiden Fällen endet die unfruchtbare Zeit sofort, wenn du Schleim oder ein feuchtes Gefühl bemerkst.</p><p>Im ersten Zyklus nach hormoneller Verhütung gelten am Anfang keine Tage als unfruchtbar.</p>' },
  { id: 'grenzen', title: 'Grenzen der App', body: '<p>Die Regeln sind nach bestem Wissen umgesetzt, aber nicht offiziell geprüft. Besondere Situationen wie Stillzeit, Wechseljahre, die Zeit nach dem Absetzen der Pille, Zyklen ohne Temperaturanstieg oder sehr unregelmäßige Zyklen haben eigene Regeln – besprich sie mit einer NFP-Beraterin.</p>' },
];
