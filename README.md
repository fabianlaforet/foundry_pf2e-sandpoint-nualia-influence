# PF2e Ritual Influence

Ein kleines unabhängiges Foundry-VTT-Modul für einen einzelnen sozialen
Ritual-Encounter, vorkonfiguriert für Nualia. Zielplattform: **Foundry VTT V14,
Pathfinder 2e 8.x**. Sprache: Deutsch (PF2e-Skillnamen folgen dem Charakterbogen).

## Installation (lokal, ohne GitHub)

1. Das Modulverzeichnis `pf2e-ritual-influence` in den Foundry-User-Data-Ordner
   unter `Data/modules/` kopieren. Die Datei `module.json` muss unmittelbar
   in diesem Verzeichnis liegen.
2. Foundry neu starten. Die PF2e-Welt öffnen und das Modul in
   **Configure Settings → Manage Modules** aktivieren. Alle Clients neu laden.
3. In der Macro-Leiste ein neues **Script Macro** mit folgendem Inhalt anlegen:

   ```js
   await game.modules.get("pf2e-ritual-influence").api.open();
   ```

   Nur der aktive SL benötigt das Macro. Die Spieler verwenden die Chat-Buttons,
   nicht das Macro. Das Modul wird auf allen Clients geladen.

4. Macro als SL starten und die teilnehmenden SC auswählen (zugeordnete
   Spielercharaktere sind standardmäßig ausgewählt).
   Es werden die **Spielerkarte für Runde 1**, eine **private SL-Karte** sowie
   ein **neues, SL-exklusives Journal** angelegt.

## Ablauf

### Spieler

- Im Chat **Influence** oder **Discover** anklicken.
- Bei mehreren eigenen SC den handelnden SC wählen.
- Fertigkeit vom eigenen Charakterbogen wählen. Bei Discover werden Demon Lore,
  Society und Perception angeboten (nicht auf dem Bogen vorhandene Skills sind
  deaktiviert); **Weitere Skills** öffnet die übrigen Fertigkeiten für kreative
  Ansätze. Dann die gewünschte Erkenntniskategorie und optional eine zweite
  Kategorie für einen kritischen Erfolg wählen. Optional Ansatz in Textform
  angeben; er darf auch mündlich beschrieben werden.
- **An SL senden**. Das ist zunächst nur eine Wurfanfrage, kein Wurf.
- Nach der Auswertung kommt eine neutrale Bestätigung. Erfolgsgrad, Ziel-DC
  und IP bleiben verborgen; der SL kann die Reaktion ausspielen.
- Eine Aktion pro SC und Runde. Anfragen aus älteren Runden oder nach einer
  ausgeführten Aktion werden vom SL-Client nicht gewertet.
- Bei unpassendem Vorschlag kann der SL ablehnen. Der Aktion-Slot bleibt frei.

### Spielleiter

Auf die private Spieleranfrage **Wurf prüfen** klicken. Du kannst den
Basis-DC, einen einmaligen situativen DC-Modifikator und die drei Auslöser
festlegen, **bevor** der Wurf erfolgt. Abbrechen kostet keine Aktion.

- Gelistete Influence-DCs: Society 18, Religion/Diplomacy 19,
  Deception 20, Intimidation 22. Andere Skills werden mit DC 22
  vorgeschlagen; den Ansatz ausdrücklich erlauben oder ablehnen.
- Discovery: Demon Lore 18, Society 19, Perception 20. Nicht gelistete
  Fertigkeiten erhalten DC 20 als bloßen Vorschlag; du entscheidest, ob sie
  zulässig sind. Lokalisierte Lore-Namen können abweichen; korrigiere den
  Basis-DC gegebenenfalls.
- Sandpoint: bei erstem entsprechenden Failure +2 bzw. Critical Failure +4
  auf weitere Influence-DCs; bei Erfolg kein Auslöser.
- Ezakien: erstmalige Erwähnung +2 auf sämtliche Influence-DCs schon beim
  auslösenden Wurf. Diese zeitliche Auslegung ist bewusst gewählt.
- Glaubhafte Verurteilung von Ezakien: bei erfolgreichem Influence Check
  nach Auslösung des Ezakien-Effekts einmalig −4 auf weitere Influence-DCs.
  Wenn beides im selben Gespräch geschieht, kannst du beide Felder setzen.
- Die Modifikatoren sind kumulativ, einmalig und betreffen **nicht** Discovery.

**Geheim würfeln:** Der aktive GM würfelt über die native PF2e-Statistik
des Actors mit dessen Modifikatoren; die reguläre PF2e-Chatnachricht wird
unterdrückt. Eine separate private SL-Nachricht enthält Würfelwert,
Erfolgsgrad, Ziel-DC, Punkte und Veränderungen. Der native Erfolgsgrad
wird verwendet, soweit vorhanden; ein einfacher +10/−10- und Nat-1/20-
Fallback ist enthalten. Ein Hero-Point-Reroll wird nicht automatisch
angeboten; Sonderfälle als SL adjudizieren.

**Discover:** bei Erfolg 1, kritisch 2, Fehlschlag 0, kritisch misslungen
1 falscher Hinweis. Der Spieler wählt Skills, Weaknesses, Resistances oder persönliche
Voreingenommenheit und kann bei kritischem Erfolg eine zweite (auch dieselbe) Kategorie angeben.
Die private SL-Anfrage enthält die gewünschte Kategorie. Nach dem Wurf
öffnet **Discovery-Hinweis senden** eine Liste passender, noch nicht
mitgeteilter Hinweise. Bei Fertigkeiten erscheinen zuerst die Skills mit
dem niedrigsten noch unbekannten Basis-DC; bei Gleichstand beide.
Ein kritischer Fehlschlag bietet plausible falsche Hinweise an, die im
Journal als falsch markiert werden, aber nicht im Spielerchat. Du kannst
jederzeit stattdessen einen eigenen Hinweis formulieren. Die drei
voreingestellten persönlichen Voreingenommenheiten behandeln Nualias Groll
gegen Sandpoint, Scham und Zorn, sowie ihre Furcht vor dem Urteil. Sie sind
erzählerische Erkenntnisse, keine zusätzlichen mechanischen DC-Auslöser.

**Keine weiteren Hinweise:** Erst wenn alle richtigen Standardhinweise einer
Kategorie bereits vor einem neuen erfolgreichen Discovery Check bekannt waren,
bietet der SL-Dialog die entsprechende Nachricht an. Die Bekanntgabe geschieht
nicht automatisch beim letzten Fund, nicht bei Failure/Critical Failure und
nicht im zweiten Slot desselben Checks, der erst den letzten Hinweis gefunden
hat. Wenn der zweite Slot oder ein falscher Hinweis keine passende Vorlage
mehr hat, kann der SL eine andere Kategorie mit dem Spieler abstimmen oder
einen eigenen Hinweis formulieren. Falsche Erkenntnisse zählen nie als richtige
Funde; bei frei formulierten Hinweisen zählt eine zugeordnete Standardfertigkeit
für die Skills-Kategorie. Andere Standardhinweise müssen für automatisches
Erkennen über die Vorlage vergeben oder über die Erkenntniskorrektur
zugeordnet werden.

Die Sichtbarkeit ist standardmäßig die ganze Gruppe. Private Hinweise
bleiben optional. Jede neue Runde enthält alle bisher gemeinsam
mitgeteilten Erkenntnisse; private Erkenntnisse werden nur ihren jeweiligen
Empfängern erneut zugestellt. SL-Karten und Journal enthalten die vollständige
Liste einschließlich falscher Hinweise. Bereits entdeckte Skills sind ein
SL-Hilfsvermerk, kein Freischaltmechanismus; ein unentdeckter Skill darf
weiterhin für Influence vorgeschlagen werden. Das Modul deutet
Rollenspieltexte nicht automatisch.

Die jeweils letzte SL-Karte enthält:

- den Status und die aktuellen DCs,
- die Liste bereits abgehandelter SC,
- die erreichten 3/6/9-Punkte-Schwellen und XP (kurze SL-Erinnerungen,
  keine eingebetteten Abenteuertexte),
- **Spieler-Buttons senden**: Chatkarte derselben Runde erneut veröffentlichen,
- **Nächste Runde / Ende**: eine Minute vergeht; ausgelassene Aktionen werden
  protokolliert, gegebenenfalls nach Bestätigung verworfen. Runde 10 ist das
  Ende; wenn alle SC in Runde 10 gehandelt haben, erfolgt es automatisch.
- **Letzte Aktion rückgängig**: setzt den letzten ausgewerteten Check zurück,
  einschließlich IP, erreichten Schwellen, bleibenden DC-Auslösern, der Aktion
  des SC und ihrer Erkenntnisse. Spätere leere Runden werden mit zurückgesetzt,
  nach expliziter Bestätigung. Neue Chatkarten werden gesendet; alle offenen
  Anfragen müssen darauf neu gestellt werden. Nach einer späteren manuellen
  IP-/Auslöser-Korrektur oder einem bewusst vorzeitigen Ende wird kein Undo
  über diese Grenze angeboten. Eine automatisch erreichte Endbedingung kann
  dagegen rückgängig gemacht werden.
- **Erkenntnis korrigieren**: wähle einen bereits mitgeteilten Hinweis, editiere
  den Text unter Beibehaltung seiner Zuordnung, ersetze ihn durch eine
  passende Standardvorlage oder ziehe ihn zurück. Ein zurückgezogener Hinweis
  öffnet seinen ursprünglichen Discovery-Slot erneut. Bekanntheitsstatus und
  ggf. Ausschöpfungs-Meldungen werden neu berechnet. Korrekturen gehen nur an
  die ursprünglichen Empfänger; die alte Nachricht bleibt im Chatverlauf.
  Das SL-Journal protokolliert alte und neue Fassungen. Die Wahrheitskennzeichnung
  des ursprünglichen Wurfs bleibt dabei erhalten.
- **SL-Wurf**: falls du stellvertretend für einen SC würfeln möchtest,
- **IP / Auslöser korrigieren**: laufenden Zustand explizit korrigieren, mit
  Begründung im Journal; bereits ausgeführte Würfe werden nicht neu bewertet,
- **SL-Journal**: Journal öffnen,
- **Aktualisieren**: neuen aktuellen Status senden, z. B. nach Reload,
- **Vorzeitig beenden**: unter 9 IP als Scheitern protokollieren.

Ab 9 IP endet der Encounter sofort; bei bis zu 8 IP am Ende von Runde 10
scheitert er. Die XP-Schwellenerinnerungen rechnen je 40 XP pro erstmals
erreichter Schwelle, darunter ist keine erneute Vergabe bei Punktverlust
und Wiedererreichen vorgesehen. Wird eine Aktion rückgängig gemacht,
wird auch eine von ihr erreichte Schwelle rückgängig gemacht; bereits
manuell gewährte XP oder andere erzählte Ereignisse müssen am Spieltisch
separat korrigiert werden. IP sind auf mindestens 0 begrenzt. XP,
Reputation und der anschließende Kampf werden **nicht automatisch gebucht
oder gestartet**; die SL-Karte nennt das Ergebnis. Die Gruppe erhält in beiden
Fällen +1 Reputation bei der Kathedrale.

## Journal, Geheimhaltung und Fortsetzen

Jeder neue Durchlauf erzeugt ein eigenes Journal mit Default-Ownership NONE
sowie einer Seite "SL-Protokoll" mit dem vollständigen chronologischen Verlauf.
Die Journal-Flags enthalten den autoritativen Zustand. Es gibt keine
öffentliche Welt-Einstellung mit den Ergebnissen. Bitte ändere die
Journal-Berechtigungen nicht, wenn du Geheimhaltung erhalten möchtest.

Wurf-Anfragen nutzen private Foundry-Chatnachrichten an die GMs, Ergebnisse
ebenfalls private GM-Nachrichten. Nur der aktive GM wertet aus. Dafür müssen
Spieler private Chatnachrichten senden dürfen; keine externen Dienste,
Sockets oder zusätzlichen Module erforderlich. Geheimhaltung entspricht
Foundrys regulären Dokument- und Whisper-Berechtigungen, sie ist keine
separate kryptografische Sicherheitsgrenze.

Nach einem Reload das SL-Macro erneut ausführen. Ein aktiver Encounter wird
fortgesetzt statt überschrieben. Unbearbeitete Anfragen befinden sich
weiterhin im Verlauf (alte und doppelte werden bei Auswertung geprüft).
Abgeschlossene Journale bleiben erhalten; ein neues Macro startet dann einen
neuen Durchlauf. Falls ein Spieler die Karte nicht findet, "Spieler-Buttons
senden" verwenden.

Weitere Script Macros (optional):

```js
// Neue Spielerkarte zur laufenden Runde
await game.modules.get("pf2e-ritual-influence").api.repost();
```

```js
// Protokoll öffnen
await game.modules.get("pf2e-ritual-influence").api.journal();
```

## Auf GitHub veröffentlichen

Bei einem Update eines bestehenden Repositorys nur die aktualisierten
Dateien übernehmen. Eine bereits angepasste Release-Workflowdatei beibehalten.
Für Version 0.1.1 einen neuen Tag `v0.1.1` verwenden; bei einem Workflow mit
manueller Auslösung diesen Tag im GitHub-Browserdialog eintragen.

Inhalt dieses Verzeichnisses (einschließlich `.github`) in ein neues
GitHub-Repository übernehmen. Nicht das Oberverzeichnis als zusätzliche
Repository-Ebene anlegen. Den Autor in `module.json` anpassen.

Die enthaltene GitHub-Actions-Workflowdatei baut bei einem Tag wie `v0.1.0`
automatisch ein Release mit `module.json` und dem Modul-ZIP. Die Manifest-
und Download-URLs werden dabei automatisch aus dem tatsächlichen GitHub-
Repository erstellt. In der Repo-Konfiguration GitHub Actions zulassen.
Optional Workflow unter Actions kontrollieren. Kein PAT nötig.

```bash
git init
git add .
git commit -m "Initial release"
git branch -M main
git remote add origin https://github.com/DEIN-NAME/DEIN-REPO.git
git push -u origin main
git tag v0.1.0
git push origin v0.1.0
```

Nach erfolgreichem Release in Foundry unter **Install Module** die Manifest-URL
angeben:

```
https://github.com/DEIN-NAME/DEIN-REPO/releases/latest/download/module.json
```

Das installiert ein über URL angebotenes Modul. Die Auflistung im offiziellen
Foundry-Paketverzeichnis ist davon getrennt und erfordert dessen eigene
Einreichungs- und Lizenzregeln. Vor einer öffentlichen Veröffentlichung
prüfe deine Veröffentlichungsrechte und verwende keine übernommenen
Abenteuertexte, Bilder, Karten oder andere Paizo-Assets. Der mitgelieferte
Code enthält nur die vom Anwender gewünschten Mechanikwerte, knappe eigene
SL-Erinnerungen und Referenznamen; keine reproduzierten Abenteuerseiten.

## Entwicklungsstand und Tests

`node --test tests/*.test.mjs`

Die Tests prüfen den unabhängigen Regelskern und einen simulierten
Foundry-Client-Ablauf mit Spieleranfrage, GM-Auswertung, privaten
Empfängern, Journalpersistenz, Discovery-Hinweis, Ausschöpfungsmeldungen, Biases,
Hinweiskorrektur, Undo und Rundensperre. Das ist
**kein Test auf einer echten Foundry-Serverinstanz**. Die Modulkompatibilität
V14/PF2e 8.x ist anhand der API-Dokumentation und PF2e-Quellen entworfen;
die genaue bei dir installierte Build-Version und andere Add-ons wurden
nicht praktisch getestet.

### Empfohlener Live-Smoke-Test (in einer Testwelt, vor der Spielrunde)

1. Einen GM und einen Spieler in getrennten Browserprofilen einloggen.
2. Macro starten, SC auswählen; Spieler sieht nur die öffentliche Karte.
3. Als Spieler Influence/Society anfragen, als GM würfeln.
4. Über SL-Korrektur Ezakien aktivieren; prüfen, ob der nächste Influence-DC
   +2 höher ist (alternativ regulären Auslöser verwenden).
5. Erneute Aktion desselben SC in derselben Runde prüfen: muss abgelehnt werden.
6. Nächste Runde, Discover: Primärliste, Weitere Skills und Kategorien
   kontrollieren. Basis-DC bleibt unabhängig von Auslösern.
7. Einen Discovery-Hinweis aus der Liste senden; bei kritischem Erfolg einen
   zweiten wählen. Einen privaten Hinweis getrennt senden. In der Folgerunde
   öffentliche und private Zusammenfassungen kontrollieren. Sicherstellen,
   dass der Spieler weder Wurfergebnis noch SL-Journal sieht.
8. Welt neu laden und Macro erneut öffnen. IP/Runden/Auslöser müssen bestehen.
9. Eine Erkenntnis korrigieren/zurückziehen, die Chat-Zusammenfassungen und
   das Journal prüfen. Einen weiteren Check derselben ausgeschöpften Kategorie
   erfolgreich ausführen und die Meldung testen.
10. Letzte Aktion rückgängig machen; Punkte, Auslöser, Hinweisliste und
    neue Anfrage über die neue Spielerkarte überprüfen.
11. Per SL-Korrektur IP auf 9 setzen. Erfolg und Journal prüfen.

## Rechtliches

Unabhängiges, inoffizielles Hilfsmodul. Foundry VTT, Pathfinder und die
referenzierten Abenteuerfiguren gehören ihren jeweiligen Rechteinhabern.
Keine offiziellen Abenteuertexte oder Illustrationen enthalten.
