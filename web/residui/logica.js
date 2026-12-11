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
//       intervalli: [2, 4],            // dopo quali ore c'è un intervallo
//       durateIntervalli: [10, 10],    // quanto dura ciascun intervallo
//       anno: "2026/27",
//       voci: [{ voce: "Vacanze di Natale", dal: "2026-12-23", al: "2027-01-06" }, ...],
//                                      // sospensioni: un giorno (al vuoto) o un intervallo
//       inizio: "2026-10-05", fine: "2027-06-08",  // periodo del conteggio: di solito
//                                      // dall'orario definitivo all'ultimo giorno di lezione
//     },
//     orario: { lun: ["2B", "", "D", ...], ... },
//     intervalli: { lun: ["1A", ""], ... },  // sorveglianze, una casella per intervallo
//     recuperi: [{ n, data, minuti, causale }],
//     scuola: { data: "2026-12-11", docenti: [{ nome, orario, intervalli }] },  // tutta la scuola
//     ultimoBackup: "2026-12-11" | null,
//   }
//
// Una cella dell'orario è "" (libera) oppure qualunque testo: la classe, "D" per
// a disposizione, "mensa"... Ogni cella piena è un'ora di servizio e conta.
// Il residuo di un'ora è riferimento − durata: 60 − 55 = 5 minuti a debito.
// Un'ora più lunga del riferimento (es. 65) dà minuti a credito, che si
// sottraggono.
//
// L'intervallo è fuori dai 55 minuti: chi lo sorveglia fa servizio in più, e
// ogni intervallo sorvegliato toglie la sua durata (es. 10 minuti) dal residuo.
// Conta la casella dell'intervallo piena (la classe o il luogo sorvegliato),
// come nel modello d'orario delle sostituzioni ("Lun intervallo 1").

import { interpretaOrario, intestazioneModello } from "../comune/orario.js?v=__VERSIONE__";

export const VERSIONE = 3;

export const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab"];

export const NOMI_GIORNI = {
  lun: "Lunedì", mar: "Martedì", mer: "Mercoledì",
  gio: "Giovedì", ven: "Venerdì", sab: "Sabato",
};

export const MAX_ORE = 12;

// Voci di sospensione proposte la prima volta: si cambiano, tolgono, aggiungono.
// Le feste nazionali sono già fuori dai giorni feriali: qui vanno solo i giorni
// di lezione persi (Natale e Santo Stefano, per esempio, non si contano).
export const VOCI_PREDEFINITE = [
  "Vacanze di Natale",
  "Vacanze di Pasqua",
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
    // Dopo la 2ª e dopo la 4ª ora, da 10 minuti.
    intervalli: [2, 4],
    durateIntervalli: [10, 10],
    // I dati dell'anno cambiano ogni anno: si decidono con il calendario
    // scolastico regionale e le delibere del Consiglio d'istituto.
    anno: annoScolasticoDi(oggi()),
    // L'anno si conta così: giorni feriali tra inizio e fine (tolte le feste
    // nazionali) meno quelli che cadono nelle sospensioni, giorno per giorno.
    voci: VOCI_PREDEFINITE.map((voce) => ({ voce, dal: "", al: "" })),
    inizio: "",
    fine: "",
  };
}

export function orarioVuoto(oreGiorno = 9) {
  return Object.fromEntries(GIORNI.map((g) => [g, Array(oreGiorno).fill("")]));
}

// Le caselle delle sorveglianze: una per intervallo, per ogni giorno.
export function intervalliVuoti(quanti = 2) {
  return Object.fromEntries(GIORNI.map((g) => [g, Array(quanti).fill("")]));
}

export function datiVuoti() {
  const impostazioni = impostazioniPredefinite();
  return {
    versione: VERSIONE,
    docente: "",
    impostazioni,
    orario: orarioVuoto(impostazioni.oreGiorno),
    intervalli: intervalliVuoti(impostazioni.intervalli.length),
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

// Durata in minuti del k-esimo intervallo (da 0): 10 se non impostata.
export function durataIntervallo(impostazioni, k) {
  const d = Number(impostazioni.durateIntervalli?.[k]);
  return Number.isFinite(d) && d >= 0 ? d : 10;
}

// Dopo quali ore c'è l'intervallo: numeri interi tra 1 e l'ultima ora meno una,
// senza doppioni, in ordine. Accetta anche il testo "2, 4".
export function normalizzaIntervalli(valore, oreGiorno) {
  const lista = Array.isArray(valore) ? valore : String(valore ?? "").split(/[^\d]+/);
  return [...new Set(lista.map((v) => Math.trunc(Number(v))))]
    .filter((n) => n >= 1 && n < oreGiorno)
    .sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// La settimana

// Quante ore, quanti intervalli sorvegliati e quanti minuti di residuo in ogni
// giorno della settimana.
//   { giorni: { lun: { ore, intervalli, minuti }, ... }, ore, intervalli, minuti }
export function settimana(dati) {
  return settimanaDi(dati.impostazioni, dati.orario, dati.intervalli);
}

// Lo stesso conto per un orario qualunque (anche di un collega).
export function settimanaDi(imp, orario, sorveglianze = {}) {
  const giorni = {};
  let ore = 0, intervalli = 0, minuti = 0;
  for (const g of imp.giorni) {
    const celle = orario[g] ?? [];
    let oreG = 0, intG = 0, minG = 0;
    for (let i = 0; i < imp.oreGiorno; i++) {
      if (!String(celle[i] ?? "").trim()) continue;
      oreG += 1;
      minG += residuoOra(imp, i + 1);
    }
    const pause = sorveglianze?.[g] ?? [];
    for (let k = 0; k < imp.intervalli.length; k++) {
      if (!String(pause[k] ?? "").trim()) continue;
      intG += 1;
      minG -= durataIntervallo(imp, k);
    }
    giorni[g] = { ore: oreG, intervalli: intG, minuti: minG };
    ore += oreG;
    intervalli += intG;
    minuti += minG;
  }
  return { giorni, ore, intervalli, minuti };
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

const CODICI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];

const DATA = /^\d{4}-\d{2}-\d{2}$/;

// Feste nazionali tra due anni solari compresi.
function festeTra(daAnno, aAnno) {
  const feste = {};
  for (let a = daAnno; a <= aAnno; a++) Object.assign(feste, festeNazionali(a));
  return feste;
}

// Giorni feriali di lezione tra inizio e fine compresi: solo i giorni della
// settimana in cui c'è lezione, tolte le feste nazionali.
//   { giorni: 171, conteggio: { lun: 34, ... }, feste: [{ data, nome }], valido }
// Senza date valide (o con la fine prima dell'inizio) non è valido.
export function giorniFeriali(impostazioni) {
  const { inizio, fine } = impostazioni;
  if (!DATA.test(inizio ?? "") || !DATA.test(fine ?? "") || fine < inizio) {
    return { giorni: 0, conteggio: {}, feste: [], valido: false };
  }
  const feste = festeTra(Number(inizio.slice(0, 4)), Number(fine.slice(0, 4)));
  const conteggio = Object.fromEntries(impostazioni.giorni.map((g) => [g, 0]));
  const tolte = [];
  for (let d = dataUTC(inizio); isoDa(d) <= fine; d.setUTCDate(d.getUTCDate() + 1)) {
    const codice = CODICI[d.getUTCDay()];
    if (!(codice in conteggio)) continue;
    const iso = isoDa(d);
    if (feste[iso]) { tolte.push({ data: iso, nome: feste[iso] }); continue; }
    conteggio[codice] += 1;
  }
  const giorni = Object.values(conteggio).reduce((s, n) => s + n, 0);
  return { giorni, conteggio, feste: tolte, valido: true };
}

// I giorni di lezione che ogni sospensione fa saltare davvero: solo quelli
// dentro il periodo del conteggio, nei giorni della settimana di lezione e che
// non sono già feste nazionali. Un giorno coperto da due voci conta una volta
// sola, per la prima.
//   [{ giorni: 8, conteggio: { lun: 2, ... }, stato: "ok" | "vuota" | "errore" | "fuori" }]
export function giorniSospesi(impostazioni) {
  const { inizio, fine } = impostazioni;
  const periodo = DATA.test(inizio ?? "") && DATA.test(fine ?? "") && inizio <= fine;
  const visti = new Set();
  let feste = {};
  if (periodo) feste = festeTra(Number(inizio.slice(0, 4)), Number(fine.slice(0, 4)));
  return impostazioni.voci.map((v) => {
    const conteggio = Object.fromEntries(impostazioni.giorni.map((g) => [g, 0]));
    const dal = v.dal ?? "";
    const al = v.al || dal;
    if (!dal) return { giorni: 0, conteggio, stato: "vuota" };
    if (!DATA.test(dal) || !DATA.test(al) || al < dal) return { giorni: 0, conteggio, stato: "errore" };
    if (!periodo || al < inizio || dal > fine) return { giorni: 0, conteggio, stato: "fuori" };
    const da = dal < inizio ? inizio : dal;
    const a = al > fine ? fine : al;
    let giorni = 0;
    for (let d = dataUTC(da); isoDa(d) <= a; d.setUTCDate(d.getUTCDate() + 1)) {
      const codice = CODICI[d.getUTCDay()];
      const iso = isoDa(d);
      if (!(codice in conteggio) || feste[iso] || visti.has(iso)) continue;
      visti.add(iso);
      conteggio[codice] += 1;
      giorni += 1;
    }
    return { giorni, conteggio, stato: "ok" };
  });
}

// ---------------------------------------------------------------------------
// L'anno

// Giorni di lezione effettivi nel periodo del conteggio, in tutto e per giorno
// della settimana:
//   { feriali, feste, sospesi, tolti, effettivi,
//     perGiorno: { lun: { feriali, tolti, effettivi }, ... }, date, valido }
// feriali sono i giorni di lezione tra le due date (feste nazionali escluse),
// tolti quelli che cadono nelle sospensioni (sospesi: il dettaglio per voce).
export function giorniEffettivi(impostazioni) {
  const f = giorniFeriali(impostazioni);
  const sospesi = giorniSospesi(impostazioni);
  const perGiorno = {};
  for (const g of impostazioni.giorni) {
    const feriali = f.conteggio[g] ?? 0;
    const tolti = sospesi.reduce((s, x) => s + x.conteggio[g], 0);
    perGiorno[g] = { feriali, tolti, effettivi: Math.max(0, feriali - tolti) };
  }
  const tolti = sospesi.reduce((s, x) => s + x.giorni, 0);
  const effettivi = Object.values(perGiorno).reduce((s, x) => s + x.effettivi, 0);
  return {
    feriali: f.giorni, feste: f.feste, sospesi, tolti, effettivi, perGiorno,
    date: f.valido,
    valido: effettivi > 0,
  };
}

// Il conto completo, con ogni passaggio per poterlo spiegare.
//   {
//     settimana: (vedi settimana()),
//     righe: [{ giorno, ore, intervalli, minutiGiorno, volte, minuti }],
//     totale, recuperati, saldo, valido, giorni
//   }
// "volte" è quante volte quel giorno della settimana c'è davvero lezione nel
// periodo: 31 lunedì, 33 martedì... Un lunedì di vacanza toglie il residuo
// del lunedì, un martedì quello del martedì.
export function calcola(dati) {
  const imp = dati.impostazioni;
  return calcolaOrario(imp, dati.orario, dati.recuperi, dati.intervalli);
}

// Il conto dell'anno per un orario, con i recuperi indicati (nessuno per i
// colleghi dell'elenco della scuola).
export function calcolaOrario(imp, orario, recuperi = [], sorveglianze = {}) {
  const sett = settimanaDi(imp, orario, sorveglianze);
  const giorni = giorniEffettivi(imp);
  const righe = imp.giorni.map((g) => {
    const { ore, intervalli, minuti } = sett.giorni[g];
    const volte = giorni.perGiorno[g].effettivi;
    return { giorno: g, ore, intervalli, minutiGiorno: minuti, volte, minuti: minuti * volte };
  });
  const totale = righe.reduce((s, r) => s + r.minuti, 0);
  const recuperati = recuperi.reduce((s, r) => s + r.minuti, 0);
  return {
    settimana: sett,
    righe,
    totale,
    recuperati,
    saldo: totale - recuperati,
    valido: giorni.valido,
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
// recuperi e i dati dell'anno si azzerano. Le voci di sospensione restano senza
// date, perché di solito si ripetono ma cadono in giorni diversi.
export function nuovoAnno(dati, data = oggi()) {
  const imp = dati.impostazioni;
  const [a] = imp.anno.match(/^\d{4}/) ?? [];
  imp.anno = a ? `${Number(a) + 1}/${String(Number(a) + 2).slice(2)}` : annoScolasticoDi(data);
  imp.voci = imp.voci.map((v) => ({ voce: v.voce, dal: "", al: "" }));
  imp.inizio = "";
  imp.fine = "";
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
  // Un intervallo dopo l'ultima ora non ha più senso.
  cambiaIntervalli(dati, imp.intervalli);
}

// Cambia dopo quali ore c'è l'intervallo. Le durate e le sorveglianze già
// scritte restano attaccate all'intervallo che segue la stessa ora.
export function cambiaIntervalli(dati, valore) {
  const imp = dati.impostazioni;
  const prima = imp.intervalli;
  const dopo = normalizzaIntervalli(valore, imp.oreGiorno);
  const sposta = (vecchie, vuoto) => dopo.map((ora) => {
    const k = prima.indexOf(ora);
    return k >= 0 && vecchie[k] !== undefined ? vecchie[k] : vuoto;
  });
  imp.durateIntervalli = sposta(imp.durateIntervalli, 10);
  const spostaTutte = (sorv) => Object.fromEntries(GIORNI.map((g) => [g, sposta(sorv?.[g] ?? [], "")]));
  dati.intervalli = spostaTutte(dati.intervalli);
  for (const d of dati.scuola?.docenti ?? []) d.intervalli = spostaTutte(d.intervalli);
  imp.intervalli = dopo;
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
  // I dati senza intervalli (versioni precedenti) prendono quelli di partenza,
  // con le caselle delle sorveglianze vuote: il conto non cambia.
  imp.intervalli = g.intervalli === undefined ? normalizzaIntervalli(base.intervalli, imp.oreGiorno)
    : normalizzaIntervalli(g.intervalli, imp.oreGiorno);
  const durateInt = Array.isArray(g.durateIntervalli) ? g.durateIntervalli : [];
  imp.durateIntervalli = imp.intervalli.map((_, k) => {
    const d = Math.round(Number(durateInt[k]));
    return d >= 0 && d <= 120 ? d : 10;
  });
  imp.anno = /^\d{4}\/\d{2}$/.test(g.anno ?? "") ? g.anno : base.anno;
  imp.voci = Array.isArray(g.voci)
    ? g.voci.filter((v) => v && typeof v === "object").slice(0, 30).map((v) => ({
      voce: String(v.voce ?? "").slice(0, 80),
      // Le voci vecchie avevano solo il numero di giorni: restano senza date.
      dal: DATA.test(v.dal ?? "") ? v.dal : "",
      al: DATA.test(v.al ?? "") ? v.al : "",
    }))
    : base.voci;
  imp.inizio = /^\d{4}-\d{2}-\d{2}$/.test(g.inizio ?? "") ? g.inizio : "";
  imp.fine = /^\d{4}-\d{2}-\d{2}$/.test(g.fine ?? "") ? g.fine : "";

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
    intervalli: celleIntervalli(grezzi.intervalli, imp.intervalli.length),
    recuperi,
    scuola: normalizzaScuola(grezzi.scuola, imp),
    ultimoBackup: /^\d{4}-\d{2}-\d{2}$/.test(grezzi.ultimoBackup ?? "") ? grezzi.ultimoBackup : null,
  };
}

// ---------------------------------------------------------------------------
// Tutta la scuola: l'orario di tutti i docenti, dallo stesso modello delle
// sostituzioni (web/comune/orario.js), per vedere i residui di ciascuno.

function normalizzaScuola(grezza, imp) {
  const docenti = (Array.isArray(grezza?.docenti) ? grezza.docenti : [])
    .filter((d) => d && String(d.nome ?? "").trim())
    .map((d) => ({
      nome: String(d.nome).trim().slice(0, 80),
      orario: allunga(d.orario, imp.oreGiorno),
      intervalli: celleIntervalli(d.intervalli, imp.intervalli.length),
    }));
  return { data: /^\d{4}-\d{2}-\d{2}$/.test(grezza?.data ?? "") ? grezza.data : null, docenti };
}

// Le caselle delle sorveglianze, ripulite e della lunghezza giusta.
function celleIntervalli(grezze, quanti) {
  return allunga(grezze, quanti);
}

function allunga(orario, oreGiorno) {
  return Object.fromEntries(GIORNI.map((g) => {
    const celle = Array.isArray(orario?.[g]) ? orario[g] : [];
    return [g, Array.from({ length: oreGiorno }, (_, i) => String(celle[i] ?? "").trim().slice(0, 20))];
  }));
}

// Legge l'orario di tutti i docenti incollato o da file.
//   { docenti: [{ nome, orario, intervalli }], avvisi, oreGiorno }
// Le colonne "Lun intervallo 1", "Lun intervallo 2"... sono le sorveglianze:
// contano, come nel proprio orario.
export function leggiOrarioScuola(testo, impostazioni) {
  const { docenti, avvisi, oreGiorno } = interpretaOrario(testo, impostazioni);
  let ore = oreGiorno;
  if (ore > MAX_ORE) {
    avvisi.push(`Il file arriva alla ${ore}ª ora: tengo le prime ${MAX_ORE}.`);
    ore = MAX_ORE;
  }
  const quanti = impostazioni.intervalli.length;
  return {
    docenti: docenti.map((d) => ({
      nome: d.nome, orario: allunga(d.orario, ore), intervalli: celleIntervalli(d.intervalli, quanti),
    })),
    avvisi, oreGiorno: ore,
  };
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
      .map((d) => ({
        nome: d.nome, orario: allunga(d.orario, ore),
        intervalli: celleIntervalli(d.intervalli, dati.impostazioni.intervalli.length),
      })),
  };
}

// I residui di ogni docente con le impostazioni della pagina (durate, mensa,
// giorni dell'anno). { righe: [{ nome, ore, intervalli, settimana, totale }], totale, valido }
export function residuiScuola(dati) {
  const imp = dati.impostazioni;
  let valido = true;
  const righe = dati.scuola.docenti.map((d, i) => {
    const c = calcolaOrario(imp, d.orario, [], d.intervalli);
    valido = c.valido;
    return {
      i, nome: d.nome, ore: c.settimana.ore, intervalli: c.settimana.intervalli,
      settimana: c.settimana.minuti, totale: c.totale,
    };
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
    // Nello stesso ordine dell'intestazione: dopo l'ora, il suo intervallo.
    righe.push([d.nome, ...imp.giorni.flatMap((g) =>
      Array.from({ length: imp.oreGiorno }, (_, o) => {
        const k = imp.intervalli.indexOf(o + 1);
        return k >= 0 ? [d.orario[g]?.[o] ?? "", d.intervalli?.[g]?.[k] ?? ""] : [d.orario[g]?.[o] ?? ""];
      }).flat())]);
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
  if (!d) return;
  dati.orario = allunga(d.orario, dati.impostazioni.oreGiorno);
  dati.intervalli = celleIntervalli(d.intervalli, dati.impostazioni.intervalli.length);
}

// Un orario di esempio da 18 ore del mattino, con ore da 55 minuti, e un anno
// che si conta dal 5 ottobre all'8 giugno (settimana corta), con le vacanze.
export function datiEsempio() {
  const dati = datiVuoti();
  const imp = dati.impostazioni;
  const a = Number(imp.anno.slice(0, 4));
  imp.inizio = `${a}-10-05`;
  imp.fine = `${a + 1}-06-08`;
  const p = dataUTC(pasqua(a + 1));
  const pasquaPiu = (n) => { const d = new Date(p); d.setUTCDate(d.getUTCDate() + n); return isoDa(d); };
  Object.assign(imp.voci[0], { dal: `${a}-12-23`, al: `${a + 1}-01-06` });
  Object.assign(imp.voci[1], { dal: pasquaPiu(-3), al: pasquaPiu(2) });
  Object.assign(imp.voci[2], { dal: `${a}-12-07`, al: "" });
  // Le ore del mattino; mensa e pomeriggio restano vuoti.
  const riga = (...celle) => [...celle, ...Array(dati.impostazioni.oreGiorno - celle.length).fill("")];
  dati.orario.lun = riga("1A", "1A", "2B", "", "3C", "3C");
  dati.orario.mar = riga("", "2B", "2B", "1A", "1A", "");
  dati.orario.mer = riga("3C", "3C", "", "D", "", "");
  dati.orario.gio = riga("", "", "1A", "3C", "2B", "");
  dati.orario.ven = riga("2B", "3C", "1A", "", "", "");
  // Due sorveglianze: il 1° intervallo del lunedì, il 2° del giovedì.
  dati.intervalli.lun[0] = "1A";
  dati.intervalli.gio[1] = "cortile";
  return dati;
}

export function oggi() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
