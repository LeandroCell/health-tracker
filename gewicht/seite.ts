/** Aufbau der Seite „Gewicht“. Aussehen und Verhalten stehen in public/gewicht. Persönliche Werte lädt die Seite erst im Browser nach. */
export const page = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#eef1f7">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#000000">
<title>Gewicht – Health Tracker</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg">
<link rel="stylesheet" href="/gewicht/tracker.css">
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs id="defs"></defs>
<symbol id="i-home" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></symbol>
<symbol id="i-down" viewBox="0 0 24 24"><path d="m3 7 7 7 4-4 7 7M15 17h6v-6"/></symbol>
<symbol id="i-body" viewBox="0 0 24 24"><circle cx="12" cy="4.5" r="2.2"/><path d="M5 9.5c4.500 1 9.500 1 14 0M9.500 10v5L8 21.500M14.500 10v5l1.500 6.500M9.500 15h5"/></symbol>
<symbol id="i-pic" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3.500"/><circle cx="8.500" cy="9.500" r="1.600"/><path d="m4 18 5-5 3 3 4-4 5 5"/></symbol>
<symbol id="i-list" viewBox="0 0 24 24"><path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/></symbol>
<symbol id="i-back" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></symbol>
<symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
<symbol id="i-eye" viewBox="0 0 24 24"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/></symbol>
<symbol id="i-drop" viewBox="0 0 24 24"><path d="M12 3s6.500 6.800 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 9.800 12 3 12 3z"/></symbol>
<symbol id="i-tape" viewBox="0 0 24 24"><rect x="2.500" y="8" width="19" height="8.500" rx="2"/><path d="M7 8v3.500M11 8v4.500M15 8v3.500M19 8v3"/></symbol>
<symbol id="i-scale" viewBox="0 0 24 24"><rect x="3.500" y="3.500" width="17" height="17" rx="4.500"/><path d="M7.500 10a6.200 6.200 0 0 1 9 0l-2.500 2.500h-4zM12 12l1-3"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/></symbol>
</svg>
<a class="glass" id="back" href="/trends"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg>Trends</a>
<div id="state" role="status">Messungen werden geladen …</div>
<main id="setup" hidden><h1>Gewicht</h1><p class="lead">Für BMI und Körperfett braucht der Tracker deine Größe und dein Alter. Deine Werte und Fotos erscheinen nur in deinem Konto.</p>
<div id="setupProf"></div>
<div class="card"><h2 style="font-size:17px">Schon Messungen im alten Gewichts-Tracker?</h2><label class="file">Datei mit alten Messungen laden<input id="old" type="file" accept="application/json,.json"></label><p class="sm" id="oldMsg" role="status"></p></div></main>
<div id="app" hidden>
<div id="edge"></div>
<div id="bar">
  <nav id="nav" class="glass" aria-label="Bereiche"><span id="pill"></span>
    <a href="#uebersicht"><svg class="ic"><use href="#i-home"/></svg>Übersicht</a><a href="#verlauf"><svg class="ic"><use href="#i-down"/></svg>Verlauf</a><a href="#koerper"><svg class="ic"><use href="#i-body"/></svg>Körper</a><a href="#fotos"><svg class="ic"><use href="#i-pic"/></svg>Fotos</a><a href="#daten"><svg class="ic"><use href="#i-list"/></svg>Daten</a>
  </nav>
  <button class="main glass" id="add" aria-label="Neue Messung" title="Neue Messung"><svg class="ic"><use href="#i-plus"/></svg></button>
</div>
<main class="wrap">
<section id="uebersicht" style="margin:0">
  <div class="hero">
    <div>
      <h1 id="title"></h1><p id="sub"></p>
      <div class="acts"><button class="glass" id="blur" aria-pressed="false"><svg class="ic"><use href="#i-eye"/></svg><span>Fotos verbergen</span></button></div>
      <div class="goal card"><svg id="ring" viewBox="0 0 112 112" role="img"></svg><div><div class="num" id="gT"></div><p class="sm" id="gS"></p></div></div>
    </div>
    <div class="cmp">
      <div class="stage" id="stage">
        <img class="ph a" id="imgA" alt=""><img class="ph b" id="imgB" alt="">
        <i></i><span class="cap l" id="capA"></span><span class="cap r" id="capB"></span>
        <input type="range" id="slide" min="0" max="100" value="50" step="0.5" aria-label="Vorher und nachher überblenden">
        <span class="knob glass" id="knob" style="position:absolute;pointer-events:none"><svg width="34" height="20" viewBox="0 0 34 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 3 10l7 7M24 3l7 7-7 7"/></svg></span>
      </div>
      <div class="ctl">
        <div class="seg glass" id="views" role="group" aria-label="Ansicht"></div>
        <select id="selA" aria-label="Linkes Foto"></select><select id="selB" aria-label="Rechtes Foto"></select>
      </div>
    </div>
  </div>
  <div class="card tapec"><svg id="tape" role="img" aria-label="Vom Start bis zum Ziel"></svg></div>
  <dl class="facts" id="facts"></dl>
</section>

<section id="verlauf">
  <h2 id="hV"></h2><p class="lead" id="lV"></p>
  <div class="g2 wide first">
    <figure class="card"><h3>Gewicht in kg, mit BMI-Schwellen</h3><div class="seg" id="span" role="group" aria-label="Zeitraum" style="margin-top:14px" hidden></div><svg class="ch" id="cW" height="380" tabindex="0" role="img" aria-label="Gewichtskurve. Alle Werte stehen im Protokoll."></svg></figure>
    <figure class="card"><h3>Tempo in kg pro Woche</h3><div class="bars" id="cT"></div></figure>
  </div>
  <h2 id="hP" style="margin-top:56px"></h2><p class="lead">Gerechnet mit dem Tempo <span id="lP">seit der vorletzten Messung</span>. Beim Abnehmen wird es meist langsamer, die Daten sind also eher optimistisch.</p>
  <div class="g2 first"><div class="card"><h3>Nächste Etappen</h3><div class="scroll"><table id="goals"></table></div></div>
  <div class="card"><h3>Energie</h3><div class="scroll"><table id="energy"></table></div></div></div>
</section>

<section id="koerper">
  <h2 id="hK"></h2><p class="lead">Wo nicht selbst gemessen wurde, sind die Umfänge geschätzt. Die Richtung ist verlässlicher als der einzelne Zentimeter.</p>
  <div class="g2 body first">
    <div class="card"><div class="mark" id="mark"></div><select id="selM" aria-label="Termin" style="margin-top:14px"></select></div>
    <div class="stack"><div class="card"><h3>Veränderung seit dem Start in cm</h3><div class="bars" id="cU"></div></div>
    <div class="card"><h3>Verhältnisse</h3><div class="scroll" style="margin-top:0"><table id="ratio"></table></div></div></div>
  </div>
  <div class="mini" id="mini"></div>
  <h2 id="hF" style="margin-top:56px"></h2><p class="lead" id="lF"></p>
  <figure class="card first"><h3>BMI auf der WHO-Skala</h3><svg class="ch" id="cB" height="112" role="img" aria-label="BMI-Skala mit allen Messungen"></svg></figure>
  <div class="g2">
    <figure class="card"><h3>Körperfett in Prozent</h3><p class="sm">Linie: Mittel aus drei Formeln. Fläche: Spanne zwischen den Formeln.</p><svg class="ch" id="cF" height="280" tabindex="0" role="img" aria-label="Körperfettanteil über die Zeit"></svg></figure>
    <figure class="card"><h3>Fettmasse und fettfreie Masse in kg</h3><div class="key"><span style="--c:var(--org)">Fett</span><span style="--c:var(--blue)">Fettfrei: Muskeln, Wasser, Knochen, Organe</span></div><svg class="ch" id="cM" height="280" role="img" aria-label="Zusammensetzung je Messung"></svg></figure>
  </div>
  <div class="card" style="margin-top:14px"><h3 id="hS"></h3><div class="split" id="split"></div><p class="sm" style="margin-top:10px" id="tS"></p></div>
</section>

<section id="fotos">
  <h2>Alle Fotos im Vergleich</h2><p class="lead">Am besten vergleichst du Fotos mit gleichem Abstand und gleicher Haltung.</p>
  <div class="seg" id="filmV" role="group" aria-label="Ansicht" style="max-width:360px;margin-top:24px"></div>
  <div class="film" id="film"></div>
  <h2 id="hL" style="margin-top:56px"></h2><p class="lead" id="lL"></p>
  <div class="look" id="look"></div><ol class="log card" id="log"></ol>
</section>

<section id="daten">
  <h2>Protokoll</h2>
  <div class="card first"><div class="scroll" style="margin:0"><table id="table"></table></div><button id="more" style="margin-top:14px" hidden></button></div>
  <div class="g2">
    <div id="profHome"><form class="card" id="prof"><h3>Profil</h3><div class="rows">
      <label>Größe in cm<input id="pH" type="number" min="120" max="230" step="0.5" required></label>
      <label>Alter<input id="pA" type="number" min="14" max="100" required></label>
      <label>Ziel ist Normalgewicht<input class="sw" id="pN" type="checkbox" role="switch" checked></label>
      <label>Zielgewicht in kg<input id="pG" type="number" min="40" max="250" step="0.1" required disabled></label></div>
      <p class="sm" id="profText" style="margin-top:10px"></p><div class="row" style="justify-content:flex-end"><button>Profil speichern</button></div></form></div>
    <div class="card"><h3>So sind die Schätzungen entstanden</h3><div class="rows">
      <details><summary>Umfänge</summary><p>Was du einträgst, bleibt genau so stehen. Fehlt ein Umfang, rechnet ihn die Seite aus deinem Gewicht und deinen anderen Messungen hoch. In übernommenen Messungen stammen Umfänge aus Fotos: Breite von vorn und Tiefe von der Seite ergeben eine Ellipse und daraus den Umfang.</p></details>
      <details open><summary>Wie genau das ist</summary><p>Selbst gemessen ist am genauesten. Aus Fotos geschätzt sind Bauch, Brust und Hals etwa auf ± 5 cm genau, Arme und Hüfte etwas unsicherer. Hochgerechnete Werte zeigen nur die Richtung.</p></details>
      <details><summary>Körperfett</summary><p>Mittelwert aus US-Navy-Formel (Bauch, Hals, Größe), RFM (Bauch, Größe) und Deurenberg (BMI, Alter), jeweils für Männer. Realistisch sind ± 5 Prozentpunkte. Auch die Aufteilung in Fett und fettfreie Masse hängt daran.</p></details>
      <details><summary>So werden die Werte besser</summary><p>Miss Größe und Umfänge einmal mit dem Maßband und trag sie ein. Für Fotos: gleicher Abstand, Kamera auf Bauchhöhe, Arme leicht abgespreizt, ganzer Körper im Bild. Die Seite ersetzt keine ärztliche Untersuchung.</p></details></div></div>
  </div>
</section>
</main></div>

<dialog id="dlg" aria-labelledby="dT"><form id="form">
  <header><button type="button" id="cancel" aria-label="Abbrechen"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 id="dT" tabindex="-1">Neue Messung</h2><button class="main" id="save">Speichern</button><p class="msg" id="fMsg" role="status"></p></header>
  <div id="fBody">
    <div class="cell weigh"><label for="fW">Gewicht in kg</label>
      <div><button type="button" id="fLess" aria-label="0,1 weniger"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button><input id="fW" type="number" min="30" max="350" step="0.1" inputmode="decimal" required aria-describedby="fH"><button type="button" id="fMore" aria-label="0,1 mehr"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg></button></div>
      <p id="fH"></p></div>
    <div class="cell"><label class="line">Datum<input id="fD" type="date" required></label></div>
    <details class="cell" id="extra"><summary>Fotos und Umfänge</summary>
      <div id="ups"></div>
      <h3>Umfänge</h3>
      <p class="sm">Leere Felder werden aus deinem Gewicht hochgerechnet, sobald du einmal gemessen hast.</p>
      <div id="fM"></div></details>
    <div class="cell"><label class="note">Notiz<textarea id="fN" rows="2" placeholder="Optional"></textarea></label></div>
    <button type="button" class="cell" id="del" hidden>Messung löschen</button>
  </div>
</form></dialog>
<dialog id="zoom" aria-label="Foto groß"><img class="ph" id="zImg" alt=""><div class="row" style="margin:12px 6px 2px 10px"><b id="zCap"></b><button id="zClose">Schließen</button></div></dialog>
<div id="tip" class="glass" hidden></div>
<script src="/gewicht/tracker.js"></script>
</body>
</html>
`;
