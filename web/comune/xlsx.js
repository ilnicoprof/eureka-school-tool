// Un file Excel (.xlsx) costruito nel browser, senza librerie esterne.
//
// Un .xlsx è un archivio zip di file XML. Qui l'archivio è «senza compressione»
// (metodo store): più grande di qualche kB, ma semplice e letto da Excel,
// LibreOffice e Fogli Google.
//
// Uso:
//   creaXlsx([{ nome: "Foglio", righe: [["testo", 3, { v: "grassetto", s: { grassetto: true } }]],
//              larghezze: [20, 8], unioni: ["A1:C1"], blocca: { righe: 1, colonne: 1 },
//              altezze: { 1: 24 }, orizzontale: true, interruzioni: [12] }])
// (interruzioni: le righe dopo le quali la stampa va a pagina nuova)
// restituisce un Uint8Array con il file.
//
// Stile di una cella (tutto facoltativo): grassetto, corsivo, dimensione, colore
// ("RRGGBB"), sfondo ("RRGGBB"), allinea ("centro" | "sinistra" | "destra"),
// acapo (testo su più righe), bordo (sottile intorno), bordoSinistro ("medio").

// ---------------------------------------------------------------------------
// Lo zip

const TABELLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(byte) {
  let c = 0xffffffff;
  for (const b of byte) c = TABELLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// file: [{ nome, dati: Uint8Array }]
export function creaZip(file) {
  const testo = new TextEncoder();
  const parti = [];
  const centrale = [];
  let posizione = 0;
  // Data e ora fisse (1 gennaio 2020): il file non dipende da quando lo si crea.
  const ora = 0;
  const data = ((2020 - 1980) << 9) | (1 << 5) | 1;
  for (const { nome, dati } of file) {
    const n = testo.encode(nome);
    const crc = crc32(dati);
    const locale = new DataView(new ArrayBuffer(30));
    locale.setUint32(0, 0x04034b50, true);
    locale.setUint16(4, 20, true);
    locale.setUint16(6, 0x0800, true); // nomi in UTF-8
    locale.setUint16(8, 0, true); // nessuna compressione
    locale.setUint16(10, ora, true);
    locale.setUint16(12, data, true);
    locale.setUint32(14, crc, true);
    locale.setUint32(18, dati.length, true);
    locale.setUint32(22, dati.length, true);
    locale.setUint16(26, n.length, true);
    locale.setUint16(28, 0, true);
    parti.push(new Uint8Array(locale.buffer), n, dati);

    const voce = new DataView(new ArrayBuffer(46));
    voce.setUint32(0, 0x02014b50, true);
    voce.setUint16(4, 20, true);
    voce.setUint16(6, 20, true);
    voce.setUint16(8, 0x0800, true);
    voce.setUint16(10, 0, true);
    voce.setUint16(12, ora, true);
    voce.setUint16(14, data, true);
    voce.setUint32(16, crc, true);
    voce.setUint32(20, dati.length, true);
    voce.setUint32(24, dati.length, true);
    voce.setUint16(28, n.length, true);
    voce.setUint32(42, posizione, true);
    centrale.push(new Uint8Array(voce.buffer), n);
    posizione += 30 + n.length + dati.length;
  }
  const lunghezzaCentrale = centrale.reduce((s, x) => s + x.length, 0);
  const fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true);
  fine.setUint16(8, file.length, true);
  fine.setUint16(10, file.length, true);
  fine.setUint32(12, lunghezzaCentrale, true);
  fine.setUint32(16, posizione, true);
  const tutto = [...parti, ...centrale, new Uint8Array(fine.buffer)];
  const uscita = new Uint8Array(tutto.reduce((s, x) => s + x.length, 0));
  let k = 0;
  for (const x of tutto) { uscita.set(x, k); k += x.length; }
  return uscita;
}

// ---------------------------------------------------------------------------
// Il foglio di calcolo

const xml = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
  // Caratteri di controllo non ammessi in XML (a capo e tabulazione sì).
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

// Il nome di colonna di Excel: 0 → A, 25 → Z, 26 → AA.
export function colonna(n) {
  let s = "";
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// Raccoglie gli stili usati, senza doppioni, nelle tabelle che Excel vuole.
function raccoltaStili() {
  const font = ['<font><sz val="11"/><name val="Calibri"/></font>'];
  const sfondi = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const bordi = ["<border><left/><right/><top/><bottom/><diagonal/></border>"];
  const xf = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const indice = (lista, voce) => {
    const k = lista.indexOf(voce);
    if (k >= 0) return k;
    lista.push(voce);
    return lista.length - 1;
  };
  const chiavi = new Map([["{}", 0]]);
  return {
    id(s) {
      if (!s) return 0;
      const chiave = JSON.stringify(s);
      if (chiavi.has(chiave)) return chiavi.get(chiave);
      const f = indice(font, `<font>${s.grassetto ? "<b/>" : ""}${s.corsivo ? "<i/>" : ""}<sz val="${s.dimensione || 11}"/>`
        + `${s.colore ? `<color rgb="FF${s.colore}"/>` : ""}<name val="Calibri"/></font>`);
      const r = s.sfondo
        ? indice(sfondi, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.sfondo}"/><bgColor indexed="64"/></patternFill></fill>`)
        : 0;
      const lato = (nome, tipo) => (tipo ? `<${nome} style="${tipo}"><color rgb="FF8A8A8A"/></${nome}>` : `<${nome}/>`);
      const sottile = s.bordo ? "thin" : "";
      const b = s.bordo || s.bordoSinistro
        ? indice(bordi, `<border>${lato("left", s.bordoSinistro === "medio" ? "medium" : sottile)}${lato("right", sottile)}`
          + `${lato("top", sottile)}${lato("bottom", sottile)}<diagonal/></border>`)
        : 0;
      const orizzontale = { centro: "center", sinistra: "left", destra: "right" }[s.allinea];
      const allineamento = orizzontale || s.acapo
        ? `<alignment${orizzontale ? ` horizontal="${orizzontale}"` : ""} vertical="center"${s.acapo ? ' wrapText="1"' : ""}/>`
        : "";
      xf.push(`<xf numFmtId="0" fontId="${f}" fillId="${r}" borderId="${b}" xfId="0"`
        + `${f ? ' applyFont="1"' : ""}${r ? ' applyFill="1"' : ""}${b ? ' applyBorder="1"' : ""}`
        + `${allineamento ? ` applyAlignment="1">${allineamento}</xf>` : "/>"}`);
      chiavi.set(chiave, xf.length - 1);
      return xf.length - 1;
    },
    xml() {
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + `<fonts count="${font.length}">${font.join("")}</fonts>`
        + `<fills count="${sfondi.length}">${sfondi.join("")}</fills>`
        + `<borders count="${bordi.length}">${bordi.join("")}</borders>`
        + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        + `<cellXfs count="${xf.length}">${xf.join("")}</cellXfs>`
        + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
        + "</styleSheet>";
    },
  };
}

function foglioXml(foglio, stili) {
  const righe = foglio.righe.map((riga, r) => {
    const celle = (riga || []).map((cella, c) => {
      if (cella === null || cella === undefined || cella === "") return "";
      const { v, s } = typeof cella === "object" ? cella : { v: cella };
      const rif = `${colonna(c)}${r + 1}`;
      const st = stili.id(s);
      const attr = `r="${rif}"${st ? ` s="${st}"` : ""}`;
      if (v === null || v === undefined || v === "") return `<c ${attr}/>`;
      if (typeof v === "number" && Number.isFinite(v)) return `<c ${attr}><v>${v}</v></c>`;
      return `<c ${attr} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    }).join("");
    const altezza = foglio.altezze?.[r + 1];
    return `<row r="${r + 1}"${altezza ? ` ht="${altezza}" customHeight="1"` : ""}>${celle}</row>`;
  }).join("");
  const { righe: br = 0, colonne: bc = 0 } = foglio.blocca || {};
  const riquadro = br || bc
    ? `<pane${bc ? ` xSplit="${bc}"` : ""}${br ? ` ySplit="${br}"` : ""} topLeftCell="${colonna(bc)}${br + 1}" `
      + `activePane="${br && bc ? "bottomRight" : br ? "bottomLeft" : "topRight"}" state="frozen"/>`
    : "";
  const colonne = (foglio.larghezze || []).map((l, k) => (l ? `<col min="${k + 1}" max="${k + 1}" width="${l}" customWidth="1"/>` : ""))
    .join("");
  const unioni = foglio.unioni || [];
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
    + 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + `<sheetViews><sheetView workbookViewId="0">${riquadro}</sheetView></sheetViews>`
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + (colonne ? `<cols>${colonne}</cols>` : "")
    + `<sheetData>${righe}</sheetData>`
    + (unioni.length ? `<mergeCells count="${unioni.length}">${unioni.map((u) => `<mergeCell ref="${u}"/>`).join("")}</mergeCells>` : "")
    + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
    + `<pageSetup paperSize="9" orientation="${foglio.orizzontale ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/>`
    + (foglio.interruzioni?.length
      ? `<rowBreaks count="${foglio.interruzioni.length}" manualBreakCount="${foglio.interruzioni.length}">`
        + foglio.interruzioni.map((r) => `<brk id="${r}" max="16383" man="1"/>`).join("") + "</rowBreaks>"
      : "")
    + "</worksheet>";
}

// Excel vuole nomi di foglio brevi e senza alcuni caratteri.
const nomeFoglio = (nome, k) => (String(nome).replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31) || `Foglio${k + 1}`);

export function creaXlsx(fogli) {
  const stili = raccoltaStili();
  const testo = new TextEncoder();
  const fogliXml = fogli.map((f) => foglioXml(f, stili));
  const nomi = fogli.map((f, k) => nomeFoglio(f.nome, k));
  const intestazione = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const file = [
    ["[Content_Types].xml", intestazione
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + fogli.map((_, k) => `<Override PartName="/xl/worksheets/sheet${k + 1}.xml" `
        + 'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")
      + "</Types>"],
    ["_rels/.rels", intestazione
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
      + 'Target="xl/workbook.xml"/></Relationships>'],
    ["xl/workbook.xml", intestazione
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
      + 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + nomi.map((n, k) => `<sheet name="${xml(n)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join("")
      + "</sheets></workbook>"],
    ["xl/_rels/workbook.xml.rels", intestazione
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + fogli.map((_, k) => `<Relationship Id="rId${k + 1}" `
        + 'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        + `Target="worksheets/sheet${k + 1}.xml"/>`).join("")
      + `<Relationship Id="rId${fogli.length + 1}" `
      + 'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
      + "</Relationships>"],
    ["xl/styles.xml", stili.xml()],
    ...fogliXml.map((x, k) => [`xl/worksheets/sheet${k + 1}.xml`, x]),
  ];
  return creaZip(file.map(([nome, contenuto]) => ({ nome, dati: testo.encode(contenuto) })));
}
