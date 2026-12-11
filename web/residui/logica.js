// Logica dei residui: nessun accesso alla pagina, solo dati in ingresso e in uscita.
// Così si prova con Node (tests/residui/).
//
// Il problema: se ogni ora di lezione dura 55 minuti invece di 60, il docente ogni
// ora "deve" 5 minuti alla scuola. Sommati sulla settimana e sull'anno diventano
// ore da recuperare (di solito con supplenze o attività).
//
// Modello dei dati (salvato nel browser e nel file di backup):
//
//   {
//     versione: 1,
//     docente: "M. Rossi",             // solo per il prospetto da stampare
//     impostazioni: {
//       giorni: ["lun", ..., "ven"],
//       oreGiorno: 9,
//       oraMensa: 7,                   // 0 = nessuna mensa
//       riferimento: 60,               // quanto dura un'ora "piena" di servizio
//       durate: [55, 55, ...],         // quanto dura davvero la 1ª, 2ª, ... ora
//       anno: "2026/27",
//       periodo: "giorni" | "settimane" | "calendario",
//       giorniLezione: 206,            // previsti dal calendario scolastico
//       voci: [{ voce: "Santo patrono", giorni: 1 }, ...],  // giorni tolti
//       settimane: 33,
//       inizio: "2026-09-14", fine: "2027-06-08",
//       sospensioni: "23/12 - 6/1 vacanze di Natale\n...",
//       festeNazionali: true,
//     },
//     orario: { lun: ["2B", "", "D", ...], ... },
//     recuperi: [{ n, data, minuti, causale }],
//     scuola: { data: "2026-12-11", docenti: [{ nome, orario }] },  // tutta la scuola
//     ultimoBackup: "2026-12-11" | null,
//   }
//
// Una cella dell'orario è "" (libera) oppure qualunque testo: la classe, "D" per
// a disposizione, "mensa"... Ogni cella piena è un'ora di servizio e conta.
// Il residuo di un'ora è riferimento − durata: 60 − 55 = 5 minuti a debito.
// Un'ora più lunga del riferimento (es. 65) dà minuti a credito, che si
// sottraggono.

import { interpretaOrario, intestazioneModello } from "../comune/orario.js";

export const VERSIONE = 2;

export const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab"];

export const NOMI_GIORNI = {
  lun: "Lunedì", mar: "Martedì", mer: "Mercoledì",
  gio: "Giovedì", ven: "Venerdì", sab: "Sabato",
};

export const MAX_ORE = 12;

// Voci di sospensione proposte la prima volta: si cambiano, tolgono, aggiungono.
export const VOCI_PREDEFINITE = [
  "Santo patrono",
  "Ponti e chiusure deliberati dal Consiglio d'istituto",
  "Altre sospensioni (elezioni, eventi…)",
];

// "2026/27": da agosto in poi l'anno che comincia, prima quello in corso.
export function annoScolasticoDi(data) {
  const a = Number(data.slice(0, 4)), m = Number(data.slice(5, 7));
  const inizio = m >= 8 ? a : a - 1;
  return `${inizio}/${String(inizio + 1).slice(2)}`;
}

export function impostazioniPredefinite() {
  return {
    giorni: ["lun", "mar", "mer", "gio", "ven"],
    // Fino alla 9ª, come nelle sostituzioni: sei ore del mattino, la mensa (7ª) e
    // le due ore del pomeriggio del tempo prolungato. Nei giorni senza rientro
    // quelle caselle restano vuote e non contano.
    oreGiorno: 9,
    oraMensa: 7,
    riferimento: 60,
    durate: Array(9).fill(55),
    // I dati dell'anno cambiano ogni anno: si decidono con il calendario
    // scolastico regionale e le delibere del Consiglio d'istituto.
    anno: annoScolasticoDi(oggi()),
    // Come si conta l'anno:
    // "giorni": giorni di lezione previsti meno quelli di sospensione, divisi per
    //   i giorni di lezione della settimana (settimane "equivalenti");
    // "settimane": minuti di una settimana × un numero fisso di settimane;
    // "calendario": i giorni veri tra inizio e fine, tolte feste e vacanze.
    periodo: "giorni",
    giorniLezione: 0,
    voci: VOCI_PREDEFINITE.map((voce) => ({ voce, giorni: 0 })),
    settimane: 33,
    inizio: "",
    fine: "",
    sospensioni: "",
    festeNazionali: true,
  };
}

export function orarioVuoto(oreGiorno = 9) {
  return Object.fromEntries(GIORNI.map((g) => [g, Array(oreGiorno).fill("")]));
}

export function datiVuoti() {
  const impostazioni = impostazioniPredefinite();
  return {
    versione: VERSIONE,
    docente: "",
    impostazioni,
    orario: orarioVuoto(impostazioni.oreGiorno),
    recuperi: [],
    scuola: { data: null, docenti: [] },
    ultimoBackup: null,
  };
}

// ---------------------------------------------------------------------------
// Minuti

// Minuti scritti come "1:50", "1h50", "1 h 50 min", "1,5 h", "50 min", "50'".
// Un numero da solo sono MINUTI: chi registra un recupero pensa di solito "55".
// Vuoto o illeggibile = 0.
export function leggiMinuti(v) {
  const t = String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!t) return 0;
  let m = t.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(?:(\d+(?:[.,]\d+)?)\s*(?:h|ore|ora|o)\.?)?\s*(?:(\d+)\s*(?:m|min|minuti|')?\.?)?$/);
  if (m && (m[1] || m[2])) {
    const ore = m[1] ? Number(m[1].replace(",", ".")) : 0;
    return Math.max(0, Math.round(ore * 60 + (m[2] ? Number(m[2]) : 0)));
  }
  return 0;
}

// "1 h 50 min", "55 min", "2 h", "0". Con segno se richiesto: "+55 min", "−1 h".
export function formattaMinuti(minuti, segno = false) {
  const m = Math.round(Number(minuti) || 0);
  const a = Math.abs(m);
  const h = Math.floor(a / 60), r = a % 60;
  let testo = h && r ? `${h} h ${r} min` : h ? `${h} h` : r ? `${r} min` : "0";
  if (segno && m > 0) testo = "+" + testo;
  if (m < 0) testo = "−" + testo;
  return testo;
}

// Come si chiama un'ora: "3ª", oppure "mensa".
export function nomeOra(impostazioni, ora) {
  return ora === impostazioni.oraMensa ? "mensa" : `${ora}ª`;
}

// Residuo di un'ora: riferimento − durata. Positivo = minuti da recuperare.
export function residuoOra(impostazioni, ora) {
  const durata = Number(impostazioni.durate?.[ora - 1]);
  const rif = Number(impostazioni.riferimento) || 60;
  return rif - (Number.isFinite(durata) && durata > 0 ? durata : rif);
}

// ---------------------------------------------------------------------------
// La settimana

// Quante ore e quanti minuti di residuo in ogni giorno della settimana.
//   { giorni: { lun: { ore, minuti }, ... }, ore, minuti }
export function settimana(dati) {
  return settimanaDi(dati.impostazioni, dati.orario);
}

// Lo stesso conto per un orario qualunque (anche di un collega).
export function settimanaDi(imp, orario) {
  const giorni = {};
  let ore = 0, minuti = 0;
  for (const g of imp.giorni) {
    const celle = orario[g] ?? [];
    let oreG = 0, minG = 0;
    for (let i = 0; i < imp.oreGiorno; i++) {
      if (!String(celle[i] ?? "").trim()) continue;
      oreG += 1;
      minG += residuoOra(imp, i + 1);
    }
    giorni[g] = { ore: oreG, minuti: minG };
    ore += oreG;
    minuti += minG;
  }
  return { giorni, ore, minuti };
}

// ---------------------------------------------------------------------------
// Il calendario

const pad = (n) => String(n).padStart(2, "0");
const isoDa = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const dataUTC = (iso) => { const [a, m, g] = iso.split("-").map(Number); return new Date(Date.UTC(a, m - 1, g)); };

// Domenica di Pasqua (algoritmo di Meeus/Jones/Butcher, calendario gregoriano).
export function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return `${anno}-${pad(mese)}-${pad(giorno)}`;
}

// Feste nazionali in un anno solare: { "2026-12-08": "Immacolata", ... }.
// Il santo patrono cambia da comune a comune: va tra le sospensioni.
export function festeNazionali(anno) {
  const lunediAngelo = dataUTC(pasqua(anno));
  lunediAngelo.setUTCDate(lunediAngelo.getUTCDate() + 1);
  return {
    [`${anno}-01-01`]: "Capodanno",
    [`${anno}-01-06`]: "Epifania",
    [isoDa(lunediAngelo)]: "Lunedì dell'Angelo",
    [`${anno}-04-25`]: "Festa della Liberazione",
    [`${anno}-05-01`]: "Festa del Lavoro",
    [`${anno}-06-02`]: "Festa della Repubblica",
    [`${anno}-08-15`]: "Ferragosto",
    [`${anno}-11-01`]: "Ognissanti",
    [`${anno}-12-08`]: "Immacolata",
    [`${anno}-12-25`]: "Natale",
    [`${anno}-12-26`]: "Santo Stefano",
  };
}

// Una data scritta come "23/12/2026", "23/12/26", "23-12", "23.12" o
// "2026-12-23". Senza anno: lo si deduce dall'anno scolastico che comincia
// in annoInizio (da settembre a dicembre quell'anno, poi il successivo).
export function leggiData(testo, annoInizio) {
  const t = String(testo ?? "").trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let a, mese, g;
  if (m) { [a, mese, g] = [m[1], m[2], m[3]].map(Number); }
  else {
    m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
    if (!m) return null;
    [g, mese] = [Number(m[1]), Number(m[2])];
    if (m[3]) a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    else if (annoInizio) a = mese >= 8 ? annoInizio : annoInizio + 1;
    else return null;
  }
  const d = new Date(Date.UTC(a, mese - 1, g));
  if (d.getUTCMonth() !== mese - 1 || d.getUTCDate() !== g) return null;
  return isoDa(d);
}

// Righe come "23/12 - 6/1 vacanze di Natale" o "7/12 Sant'Ambrogio": un giorno
// o un intervallo, poi una descrizione facoltativa.
//   { periodi: [{ da, a, nome, riga }], errori: [{ riga, testo }] }
export function leggiSospensioni(testo, annoInizio) {
  const periodi = [], errori = [];
  String(testo ?? "").split(/\r?\n/).forEach((grezza, i) => {
    const riga = grezza.trim();
    if (!riga) return;
    // L'anno va scritto con lo stesso separatore di giorno e mese: così in
    // "23/12-06/01" il trattino separa le due date e non introduce un anno.
    const data = (n) => String.raw`(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}([/.-])\d{1,2}(?:\${n}(?:\d{4}|\d{2}))?)`;
    const m = riga.match(new RegExp(
      String.raw`^(?:dal\s+|il\s+)?${data(2)}(?:\s*(?:-|–|—|al|a)\s*${data(4)})?(?![\d/.])\s*[:,;]?\s*(.*)$`, "i"));
    const da = m && leggiData(m[1], annoInizio);
    const a = m && (m[3] ? leggiData(m[3], annoInizio) : da);
    if (!da || !a || a < da) { errori.push({ riga: i + 1, testo: riga }); return; }
    periodi.push({ da, a, nome: m[5].trim(), riga: i + 1 });
  });
  return { periodi, errori };
}

const CODICI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];

// Giorni di lezione effettivi tra inizio e fine compresi, per giorno della
// settimana, tolte le feste nazionali (se richiesto) e le sospensioni.
//   { conteggio: { lun: 31, ... }, tolti: [{ data, nome }], errori, valido }
export function giorniDiLezione(impostazioni) {
  const { inizio, fine } = impostazioni;
  const vuoto = { conteggio: {}, tolti: [], errori: [], valido: false };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inizio ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(fine ?? "") || fine < inizio) {
    return vuoto;
  }
  const annoInizio = Number(inizio.slice(0, 4));
  const { periodi, errori } = leggiSospensioni(impostazioni.sospensioni, annoInizio);
  const feste = {};
  if (impostazioni.festeNazionali) {
    for (let a = annoInizio; a <= Number(fine.slice(0, 4)); a++) Object.assign(feste, festeNazionali(a));
  }
  const conteggio = Object.fromEntries(impostazioni.giorni.map((g) => [g, 0]));
  const tolti = [];
  for (let d = dataUTC(inizio); isoDa(d) <= fine; d.setUTCDate(d.getUTCDate() + 1)) {
    const codice = CODICI[d.getUTCDay()];
    if (!(codice in conteggio)) continue;
    const iso = isoDa(d);
    const periodo = periodi.find((p) => p.da <= iso && iso <= p.a);
    const motivo = periodo ? (periodo.nome || "sospensione") : feste[iso];
    if (motivo) { tolti.push({ data: iso, nome: motivo }); continue; }
    conteggio[codice] += 1;
  }
  return { conteggio, tolti, errori, valido: true };
}

// ---------------------------------------------------------------------------
// L'anno

// Giorni di lezione effettivi dai totali dell'anno:
//   { previsti, tolti, effettivi, settimane, valido }
// "settimane" sono le settimane equivalenti: giorni effettivi diviso i giorni di
// lezione della settimana (203 giorni con la settimana corta = 40,6 settimane).
export function giorniEffettivi(impostazioni) {
  const previsti = Math.max(0, Math.round(Number(impostazioni.giorniLezione) || 0));
  const tolti = impostazioni.voci.reduce((s, v) => s + Math.max(0, Number(v.giorni) || 0), 0);
  const effettivi = Math.max(0, previsti - tolti);
  return {
    previsti, tolti, effettivi,
    settimane: effettivi / impostazioni.giorni.length,
    valido: effettivi > 0,
  };
}

// Il conto completo, con ogni passaggio per poterlo spiegare.
//   {
//     settimana: (vedi settimana()),
//     righe: [{ giorno, ore, minutiGiorno, volte, minuti }],
//     totale, recuperati, saldo, valido, calendario, giorni
//   }
// "volte" è quante volte quel giorno si ripete nell'anno: le settimane
// (anche con la virgola, se equivalenti), oppure i lunedì (martedì, ...) di
// lezione effettivi. Il totale si arrotonda al minuto solo alla fine.
export function calcola(dati) {
  const imp = dati.impostazioni;
  return calcolaOrario(imp, dati.orario, dati.recuperi);
}

// Il conto dell'anno per un orario, con i recuperi indicati (nessuno per i
// colleghi dell'elenco della scuola).
export function calcolaOrario(imp, orario, recuperi = []) {
  const sett = settimanaDi(imp, orario);
  const calendario = imp.periodo === "calendario" ? giorniDiLezione(imp) : null;
  const giorni = imp.periodo === "giorni" ? giorniEffettivi(imp) : null;
  const settimane = giorni ? giorni.settimane : Math.max(0, Number(imp.settimane) || 0);
  const righe = imp.giorni.map((g) => {
    const { ore, minuti } = sett.giorni[g];
    const volte = calendario ? (calendario.conteggio[g] ?? 0) : settimane;
    return { giorno: g, ore, minutiGiorno: minuti, volte, minuti: minuti * volte };
  });
  const totale = Math.round(righe.reduce((s, r) => s + r.minuti, 0));
  const recuperati = recuperi.reduce((s, r) => s + r.minuti, 0);
  return {
    settimana: sett,
    righe,
    totale,
    recuperati,
    saldo: totale - recuperati,
    valido: calendario ? calendario.valido : giorni ? giorni.valido : settimane > 0,
    calendario,
    giorni,
  };
}

// Quante ore da "durata" minuti servono per coprire i minuti: 135 minuti con
// ore da 55 sono 2 ore e 25 minuti. { ore, resto }
export function inUnita(minuti, durata) {
  const d = Math.max(1, Math.round(Number(durata) || 60));
  const m = Math.max(0, Math.round(minuti));
  return { ore: Math.floor(m / d), resto: m % d };
}

// La durata più frequente tra le ore impostate: è l'ora "tipica" con cui di
// solito si recupera (una supplenza dura quanto un'ora di lezione).
export function durataTipica(impostazioni) {
  const conta = new Map();
  for (const d of impostazioni.durate.slice(0, impostazioni.oreGiorno)) {
    conta.set(d, (conta.get(d) ?? 0) + 1);
  }
  return [...conta].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 60;
}

// ---------------------------------------------------------------------------
// Recuperi

export function registraRecupero(dati, { data, minuti, causale }) {
  const m = Math.round(Number(minuti) || 0);
  if (m <= 0) throw new Error("Indica quanti minuti hai recuperato.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data ?? "")) throw new Error("Indica la data del recupero.");
  const n = dati.recuperi.reduce((max, r) => Math.max(max, r.n), 0) + 1;
  dati.recuperi.push({ n, data, minuti: m, causale: String(causale ?? "").trim() });
  return n;
}

// Nuovo anno scolastico: l'orario resta (si corregge a mano se cambia), i
// recuperi e i dati dell'anno si azzerano. Le voci di sospensione restano con
// 0 giorni, perché di solito si ripetono.
export function nuovoAnno(dati, data = oggi()) {
  const imp = dati.impostazioni;
  const [a] = imp.anno.match(/^\d{4}/) ?? [];
  imp.anno = a ? `${Number(a) + 1}/${String(Number(a) + 2).slice(2)}` : annoScolasticoDi(data);
  imp.giorniLezione = 0;
  imp.voci = imp.voci.map((v) => ({ voce: v.voce, giorni: 0 }));
  imp.inizio = "";
  imp.fine = "";
  imp.sospensioni = "";
  dati.recuperi = [];
}

export function eliminaRecupero(dati, n) {
  dati.recuperi = dati.recuperi.filter((r) => r.n !== n);
}

// Recuperi dal più recente, ciascuno con quanto resta da recuperare dopo di lui.
export function registroRecuperi(dati, totale) {
  const ordine = [...dati.recuperi].sort((a, b) => a.data.localeCompare(b.data) || a.n - b.n);
  let resta = totale;
  return ordine.map((r) => ({ ...r, resta: (resta -= r.minuti) })).reverse();
}

// ---------------------------------------------------------------------------
// Impostazioni e caricamento

// Cambia il numero di ore al giorno tenendo le durate e l'orario già scritti.
export function cambiaOreGiorno(dati, n) {
  const ore = Math.min(MAX_ORE, Math.max(1, Math.trunc(Number(n)) || 1));
  const imp = dati.impostazioni;
  const ultima = imp.durate[imp.durate.length - 1] ?? 55;
  imp.durate = Array.from({ length: ore }, (_, i) => imp.durate[i] ?? ultima);
  imp.oreGiorno = ore;
  for (const g of GIORNI) {
    const celle = dati.orario[g] ?? [];
    dati.orario[g] = Array.from({ length: ore }, (_, i) => celle[i] ?? "");
  }
  if (dati.scuola) {
    for (const d of dati.scuola.docenti) d.orario = allunga(d.orario, ore);
  }
}

// Ripulisce i dati letti dal browser o da un backup: valori mancanti o strani
// tornano a quelli predefiniti, così la pagina non si rompe.
export function normalizzaDati(grezzi) {
  if (!grezzi || typeof grezzi !== "object" || !grezzi.impostazioni || !grezzi.orario) {
    throw new Error("Non è un file di Eureka! Residui.");
  }
  const base = impostazioniPredefinite();
  const g = grezzi.impostazioni;
  const imp = { ...base };
  imp.giorni = GIORNI.filter((x) => (Array.isArray(g.giorni) ? g.giorni : base.giorni).includes(x));
  if (!imp.giorni.length) imp.giorni = base.giorni;
  imp.oreGiorno = Math.min(MAX_ORE, Math.max(1, Math.trunc(Number(g.oreGiorno)) || base.oreGiorno));
  // I dati della prima versione non avevano mensa e pomeriggio (6 ore): si
  // aggiungono le ore fino alla 9ª, vuote, così il conto non cambia.
  if (g.oraMensa === undefined) imp.oreGiorno = Math.max(imp.oreGiorno, base.oreGiorno);
  imp.oraMensa = g.oraMensa === undefined ? base.oraMensa
    : Math.max(0, Math.min(MAX_ORE, Math.trunc(Number(g.oraMensa)) || 0));
  imp.riferimento = Math.max(1, Math.round(Number(g.riferimento)) || 60);
  const durate = Array.isArray(g.durate) ? g.durate : [];
  imp.durate = Array.from({ length: imp.oreGiorno }, (_, i) => {
    const d = Math.round(Number(durate[i]));
    return d > 0 && d <= 240 ? d : 55;
  });
  imp.anno = /^\d{4}\/\d{2}$/.test(g.anno ?? "") ? g.anno : base.anno;
  imp.periodo = ["giorni", "settimane", "calendario"].includes(g.periodo) ? g.periodo : base.periodo;
  imp.giorniLezione = Math.max(0, Math.min(366, Math.round(Number(g.giorniLezione)) || 0));
  imp.voci = Array.isArray(g.voci)
    ? g.voci.filter((v) => v && typeof v === "object").slice(0, 30).map((v) => ({
      voce: String(v.voce ?? "").slice(0, 80),
      giorni: Math.max(0, Math.min(366, Math.round(Number(v.giorni)) || 0)),
    }))
    : base.voci;
  imp.settimane = g.settimane === undefined ? base.settimane : Math.max(0, Math.min(60, Number(g.settimane) || 0));
  imp.inizio = /^\d{4}-\d{2}-\d{2}$/.test(g.inizio ?? "") ? g.inizio : "";
  imp.fine = /^\d{4}-\d{2}-\d{2}$/.test(g.fine ?? "") ? g.fine : "";
  imp.sospensioni = String(g.sospensioni ?? "");
  imp.festeNazionali = g.festeNazionali !== false;

  const orario = {};
  for (const giorno of GIORNI) {
    const celle = Array.isArray(grezzi.orario[giorno]) ? grezzi.orario[giorno] : [];
    orario[giorno] = Array.from({ length: imp.oreGiorno }, (_, i) => String(celle[i] ?? "").trim().slice(0, 20));
  }
  const recuperi = (Array.isArray(grezzi.recuperi) ? grezzi.recuperi : [])
    .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(r.data) && Number(r.minuti) > 0)
    .map((r, i) => ({
      n: Number.isInteger(r.n) && r.n > 0 ? r.n : i + 1,
      data: r.data, minuti: Math.round(Number(r.minuti)), causale: String(r.causale ?? ""),
    }));
  return {
    versione: VERSIONE,
    docente: String(grezzi.docente ?? "").slice(0, 80),
    impostazioni: imp,
    orario,
    recuperi,
    scuola: normalizzaScuola(grezzi.scuola, imp.oreGiorno),
    ultimoBackup: /^\d{4}-\d{2}-\d{2}$/.test(grezzi.ultimoBackup ?? "") ? grezzi.ultimoBackup : null,
  };
}

// ---------------------------------------------------------------------------
// Tutta la scuola: l'orario di tutti i docenti, dallo stesso modello delle
// sostituzioni (web/comune/orario.js), per vedere i residui di ciascuno.

function normalizzaScuola(grezza, oreGiorno) {
  const docenti = (Array.isArray(grezza?.docenti) ? grezza.docenti : [])
    .filter((d) => d && String(d.nome ?? "").trim())
    .map((d) => ({ nome: String(d.nome).trim().slice(0, 80), orario: allunga(d.orario, oreGiorno) }));
  return { data: /^\d{4}-\d{2}-\d{2}$/.test(grezza?.data ?? "") ? grezza.data : null, docenti };
}

function allunga(orario, oreGiorno) {
  return Object.fromEntries(GIORNI.map((g) => {
    const celle = Array.isArray(orario?.[g]) ? orario[g] : [];
    return [g, Array.from({ length: oreGiorno }, (_, i) => String(celle[i] ?? "").trim().slice(0, 20))];
  }));
}

// Legge l'orario di tutti i docenti incollato o da file.
//   { docenti: [{ nome, orario }], avvisi, oreGiorno }
// Le colonne degli intervalli, se ci sono, si leggono e si ignorano: la
// sorveglianza non cambia i residui.
export function leggiOrarioScuola(testo, impostazioni) {
  const imp = { ...impostazioni, intervalli: Array.from({ length: MAX_ORE }, (_, i) => i + 1) };
  const { docenti, avvisi, oreGiorno } = interpretaOrario(testo, imp);
  let ore = oreGiorno;
  if (ore > MAX_ORE) {
    avvisi.push(`Il file arriva alla ${ore}ª ora: tengo le prime ${MAX_ORE}.`);
    ore = MAX_ORE;
  }
  return { docenti: docenti.map((d) => ({ nome: d.nome, orario: allunga(d.orario, ore) })), avvisi, oreGiorno: ore };
}

// Sostituisce l'elenco della scuola con quello letto. Se il file ha più ore al
// giorno di quelle impostate, crescono anche quelle (e l'orario personale).
export function applicaScuola(dati, letti, data = oggi()) {
  if (letti.oreGiorno > dati.impostazioni.oreGiorno) cambiaOreGiorno(dati, letti.oreGiorno);
  const ore = dati.impostazioni.oreGiorno;
  dati.scuola = {
    data,
    docenti: [...letti.docenti]
      .sort((a, b) => a.nome.localeCompare(b.nome, "it", { sensitivity: "base" }))
      .map((d) => ({ nome: d.nome, orario: allunga(d.orario, ore) })),
  };
}

// I residui di ogni docente con le impostazioni della pagina (durate, mensa,
// giorni dell'anno). { righe: [{ nome, ore, settimana, totale }], totale, valido }
export function residuiScuola(dati) {
  const imp = dati.impostazioni;
  let valido = true;
  const righe = dati.scuola.docenti.map((d, i) => {
    const c = calcolaOrario(imp, d.orario);
    valido = c.valido;
    return { i, nome: d.nome, ore: c.settimana.ore, settimana: c.settimana.minuti, totale: c.totale };
  });
  if (!righe.length) valido = calcolaOrario(imp, {}).valido;
  return { righe, totale: righe.reduce((s, r) => s + r.totale, 0), valido };
}

// Modello da scaricare e compilare in Excel: stessa intestazione delle
// sostituzioni, con i docenti già caricati (o una riga d'esempio).
export function modelloScuola(dati) {
  const imp = dati.impostazioni;
  const righe = [intestazioneModello(imp)];
  for (const d of dati.scuola.docenti) {
    righe.push([d.nome, ...imp.giorni.flatMap((g) =>
      Array.from({ length: imp.oreGiorno }, (_, o) => d.orario[g]?.[o] ?? ""))]);
  }
  return righe;
}

// Le ore da recuperare nell'anno, nel formato che la pagina delle
// sostituzioni importa ("Ore da recuperare": nome · ore:minuti).
export function tabellaPerSostituzioni(dati) {
  const { righe } = residuiScuola(dati);
  const oreMinuti = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  return [["Docente", "Ore da recuperare (ore:minuti)"], ...righe.map((r) => [r.nome, oreMinuti(Math.max(0, r.totale))])];
}

// Copia l'orario di un docente dell'elenco nel proprio orario.
export function usaComeMio(dati, indice) {
  const d = dati.scuola.docenti[indice];
  if (d) dati.orario = allunga(d.orario, dati.impostazioni.oreGiorno);
}

// Un orario di esempio da 18 ore del mattino, con ore da 55 minuti, e un anno con 172
// giorni di lezione previsti (settimana corta) e 3 di sospensione.
export function datiEsempio() {
  const dati = datiVuoti();
  dati.impostazioni.giorniLezione = 172;
  dati.impostazioni.voci[0].giorni = 1;
  dati.impostazioni.voci[1].giorni = 2;
  // Le ore del mattino; mensa e pomeriggio restano vuoti.
  const riga = (...celle) => [...celle, ...Array(dati.impostazioni.oreGiorno - celle.length).fill("")];
  dati.orario.lun = riga("1A", "1A", "2B", "", "3C", "3C");
  dati.orario.mar = riga("", "2B", "2B", "1A", "1A", "");
  dati.orario.mer = riga("3C", "3C", "", "D", "", "");
  dati.orario.gio = riga("", "", "1A", "3C", "2B", "");
  dati.orario.ven = riga("2B", "3C", "1A", "", "", "");
  return dati;
}

export function oggi() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
