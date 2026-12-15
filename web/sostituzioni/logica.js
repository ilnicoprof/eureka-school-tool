// Logica delle sostituzioni: nessun accesso alla pagina, solo dati in ingresso e in
// uscita. Così si può provare con Node (tests/sostituzioni/) e riusare l'algoritmo
// quando arriverà l'importazione da Excel.
//
// Modello dei dati (salvato nel browser e nel file di backup):
//
//   {
//     versione: 1,
//     impostazioni: { giorni, oreGiorno, tettoGiornaliero, ammessi, presenza, sostegno,
//                     criteri, stampaAssente },
//     docenti: [{ id, nome, disciplina, sostegno, eccedenti, residui,
//                 orario: { lun: ["2B", "", "D", ...], ... } }],
//     storico: [{ n, data, ora, classe, assente, nomeAssente, sostituto,
//                 nomeSostituto, tipo }],
//     movimenti: [{ n, data, docente, nomeDocente, ore, causale }],
//     giornata: { data, assenze: [{ docente, ore }], uscite, sostegnoLiberi, scelte },
//       uscite: [{ classi: ["3A", "3B"], ore: null | [1, 2, ...], accompagnatori: [id] }]
//       (ore null = tutta la giornata). Le lezioni delle classi in uscita non si
//       coprono, gli accompagnatori mancano nelle ore dell'uscita e chi aveva
//       lezione con quelle classi resta libero, a scuola: è il primo candidato.
//     ultimoBackup: "2026-12-11" | null
//   }
//
// storico registra le sostituzioni fatte; movimenti le ore da recuperare aggiunte
// (permessi brevi) o corrette a mano. Insieme spiegano ogni ora del saldo
// (docente.residui). "n" è un numero progressivo che dà l'ordine di registrazione.
//
// Dalla versione 3 le ore da recuperare sono in MINUTI: residui, movimenti.minuti
// e storico.minuti (quanto ha scalato una sostituzione a recupero). Ogni ora di
// lezione ha la sua durata (impostazioni.durate, es. 55 o 65 minuti) e una
// sostituzione scala la durata di quell'ora, senza scendere sotto zero.
//
// Una cella dell'orario è "" (libero), "D" (a disposizione) oppure il nome della
// classe. Per un docente di sostegno la classe indica la classe in cui fa sostegno.

import {
  leggiTabella, INTESTAZIONE, cellaImportata, interpretaOrario, intestazioneModello,
} from "../comune/orario.js?v=__VERSIONE__";

// La lettura degli orari è comune a più mini app (web/comune/orario.js): resta
// esportata anche da qui per chi la usava già.
export { leggiTabella, cellaImportata, interpretaOrario };

export const VERSIONE = 4;

export const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab"];

export const NOMI_GIORNI = {
  lun: "Lunedì", mar: "Martedì", mer: "Mercoledì",
  gio: "Giovedì", ven: "Venerdì", sab: "Sabato",
};

// Criteri di ordinamento dei candidati. L'ordine in cui compaiono in
// impostazioni.criteri è l'ordine di priorità: si confronta il primo, a parità
// il secondo, e così via. Ogni chiave è "più piccola = più indicato".
export const CRITERI = {
  uscita: {
    etichetta: "Avrebbe avuto la classe in uscita didattica (è libero e già in servizio)",
    chiave: (c) => (c.tipo === "uscita" ? 0 : 1),
  },
  presenza: {
    etichetta: "Già a scuola (ora buca) prima di chi si ferma o deve entrare prima",
    chiave: (c) => ({ scuola: 0, dopo: 1, prima: 2 })[c.presenza],
  },
  disposizione: {
    etichetta: "A disposizione in quell'ora",
    chiave: (c) => (c.disposizione ? 0 : 1),
  },
  residui: {
    etichetta: "Ha ore da recuperare (prima chi ha più minuti)",
    chiave: (c) => -c.residui,
  },
  classe: {
    etichetta: "Insegna in quella classe",
    chiave: (c) => (c.stessaClasse ? 0 : 1),
  },
  disciplina: {
    etichetta: "Insegna la stessa disciplina",
    chiave: (c) => (c.stessaDisciplina ? 0 : 1),
  },
  equita: {
    etichetta: "Ha fatto meno sostituzioni nel mese",
    chiave: (c) => c.sostituzioniMese,
  },
};

export const TIPI = {
  uscita: "classe in uscita",
  disposizione: "a disposizione",
  recupero: "recupero ore",
  eccedente: "ora eccedente",
};

export function impostazioniPredefinite() {
  return {
    giorni: ["lun", "mar", "mer", "gio", "ven"],
    // Fino alla 9ª: dopo la 6ª c'è la mensa (7ª), poi le due ore del pomeriggio del
    // tempo prolungato. Nei giorni senza rientro quelle ore restano vuote.
    oreGiorno: 9,
    oraMensa: 7, // 0 = nessuna ora di mensa
    // Dopo quali ore c'è l'intervallo. Per ogni intervallo il docente ha una
    // casella in più (es. la classe o il luogo che sorveglia); le proposte di
    // sostituzione per ora non la usano.
    intervalli: [2, 4],
    // Durata in minuti di ogni ora (1ª, 2ª, ...): è quanto scala un recupero.
    durate: Array(9).fill(60),
    // Massimo di sostituzioni per docente nella stessa giornata (0 = nessun limite).
    tettoGiornaliero: 2,
    // Chi può essere proposto: basta uno dei titoli attivi.
    ammessi: {
      // la sua classe è in uscita didattica: è in servizio e libero, non scala ore
      uscita: true,
      residui: true,       // ha ore da recuperare
      disposizione: false, // è a disposizione in quell'ora, anche senza ore da recuperare
      eccedenti: false,    // ha dato la disponibilità a ore eccedenti
    },
    // Dove si trova in quell'ora. Chi è a disposizione è sempre a scuola.
    presenza: {
      buca: true,   // ha lezione prima e dopo: è già a scuola
      dopo: true,   // ha appena finito: si ferma un'ora in più
      // Entrerebbe un'ora prima: va avvisato, di solito il giorno prima. Compare
      // sempre in fondo alla lista ed è proposto solo se non c'è nessun altro.
      prima: true,
    },
    // Docenti di sostegno: "mai", "residui" (solo con ore da recuperare), "come-altri".
    sostegno: "residui",
    criteri: ["uscita", "residui", "presenza", "disposizione", "classe", "disciplina", "equita"],
    // Nel foglio da affiggere si indica anche chi è assente? Di norma no.
    stampaAssente: false,
  };
}

// Come si chiama un'ora: "3ª ora", oppure "mensa" per l'ora della mensa.
// Con breve: "3ª" e "mensa".
// Normalizza l'elenco delle ore dopo cui c'è l'intervallo: numeri interi tra 1
// e l'ultima ora meno una, senza doppioni, in ordine. Accetta anche "2, 4".
export function normalizzaIntervalli(valore, oreGiorno) {
  const lista = Array.isArray(valore) ? valore : String(valore ?? "").split(/[^\d]+/);
  return [...new Set(lista.map((v) => Math.trunc(Number(v))))]
    .filter((n) => n >= 1 && n < oreGiorno)
    .sort((a, b) => a - b);
}

// Durata in minuti di un'ora di lezione (60 se non impostata).
export function durataOra(impostazioni, ora) {
  return Number(impostazioni?.durate?.[ora - 1]) || 60;
}

// Minuti scritti come "1:50", "1h50", "1 h 50 min", "50 min", "50'", "1,5"
// (ore). Un numero semplice sono ore: "2" = 120 minuti. Vuoto = 0.
export function leggiMinuti(v) {
  const t = String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!t) return 0;
  let m = t.match(/^(\d+):(\d{1,2})(:\d{1,2})?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(?:(\d+(?:[.,]\d+)?)\s*(?:h|ore|ora|o)\.?)?\s*(?:(\d+)\s*(?:m|min|minuti|')?\.?)?$/);
  if (m && (m[1] || m[2])) {
    const ore = m[1] ? Number(m[1].replace(",", ".")) : 0;
    // "50 min" o "50'": minuti; "1h50": minuti dopo le ore; un numero da solo: ore.
    const soloNumero = !m[1] && !/[a-z']/.test(t);
    if (soloNumero) return Math.max(0, Math.round(Number(m[2]) * 60));
    return Math.max(0, Math.round(ore * 60 + (m[2] ? Number(m[2]) : 0)));
  }
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? Math.max(0, Math.round(n * 60)) : 0;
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

// "1:50" per le caselle da compilare e i file CSV.
export function minutiInOre(minuti) {
  const m = Math.max(0, Math.round(Number(minuti) || 0));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

export function nomeOra(ora, impostazioni, breve = false) {
  if (ora && ora === impostazioni?.oraMensa) return "mensa";
  return breve ? `${ora}ª` : `${ora}ª ora`;
}

export function datiVuoti() {
  return {
    versione: VERSIONE,
    impostazioni: impostazioniPredefinite(),
    docenti: [],
    storico: [],
    movimenti: [],
    giornata: giornataVuota(oggi()),
    ultimoBackup: null,
  };
}

export function giornataVuota(data) {
  return { data, assenze: [], uscite: [], sostegnoLiberi: [], scelte: {} };
}

// Le uscite didattiche della giornata, ripulite. Le "classi fuori sede" delle
// versioni precedenti (un elenco di classi, tutto il giorno) diventano un'uscita.
export function normalizzaUscite(giornata) {
  const uscite = (Array.isArray(giornata?.uscite) ? giornata.uscite : []).map((u) => ({
    classi: [...new Set((u.classi || []).map(normalizzaClasse).filter(Boolean))],
    ore: Array.isArray(u.ore) && u.ore.length ? [...new Set(u.ore.map(Number))].sort((a, b) => a - b) : null,
    accompagnatori: [...new Set((u.accompagnatori || []).map(String))],
  }));
  const vecchie = (giornata?.classiAssenti || []).map(normalizzaClasse).filter(Boolean);
  if (vecchie.length) uscite.push({ classi: [...new Set(vecchie)], ore: null, accompagnatori: [] });
  return uscite;
}

// ---------------------------------------------------------------------------
// Utilità su date e celle

export function oggi() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// "2026-12-11" → "ven". Restituisce null per la domenica.
export function giornoDaData(data) {
  const [a, m, g] = data.split("-").map(Number);
  const n = new Date(a, m - 1, g).getDay(); // 0 = domenica
  return n === 0 ? null : GIORNI[n - 1];
}

export function normalizzaCella(valore) {
  return String(valore ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizzaClasse(valore) {
  return normalizzaCella(valore);
}

function cella(docente, giorno, ora) {
  return normalizzaCella(docente.orario?.[giorno]?.[ora - 1]);
}

function confrontaTesto(a, b) {
  return String(a).localeCompare(String(b), "it", { sensitivity: "base" });
}

function stessoTesto(a, b) {
  return Boolean(a) && Boolean(b) && confrontaTesto(a.trim(), b.trim()) === 0;
}

function insegnaIn(docente, classe) {
  return Object.values(docente.orario || {}).some((ore) =>
    (ore || []).some((v) => normalizzaCella(v) === classe));
}

function chiaveScoperta(ora, classe, assente) {
  return `${ora}|${classe}|${assente}`;
}

// ---------------------------------------------------------------------------
// Gestione dei docenti

export function nuovoDocente(dati, nome) {
  const numeri = dati.docenti.map((d) => Number(String(d.id).slice(1)) || 0);
  const id = "d" + (Math.max(0, ...numeri) + 1);
  const orario = {};
  const intervalli = {};
  for (const g of GIORNI) {
    orario[g] = Array(dati.impostazioni.oreGiorno).fill("");
    intervalli[g] = Array(dati.impostazioni.intervalli.length).fill("");
  }
  return {
    id, nome: nome.trim(), disciplina: "", sostegno: false, eccedenti: false,
    residui: 0, orario, intervalli,
  };
}

// ---------------------------------------------------------------------------
// Importazione da tabelle incollate (copiate da Excel o da un foglio Google) o da
// file CSV/testo. Copiando da un foglio di calcolo negli appunti arriva testo con
// le celle separate da tabulazioni: lo si legge senza librerie.


// Legge un elenco di docenti: una riga per docente, colonne facoltative
//
//   nome · disciplina · ore da recuperare
//
// Una prima riga di intestazione ("Docente", "Nome", ...) viene saltata.
// Se la disciplina contiene "sostegno" il docente è segnato come di sostegno.
export function interpretaElenco(testo) {
  const righe = leggiTabella(testo);
  if (righe.length && INTESTAZIONE.test(righe[0][0])) righe.shift();
  return righe.filter((r) => r[0]).map(([nome, disciplina = "", ore = ""]) => ({
    nome, disciplina, residui: leggiMinuti(ore), sostegno: /sostegno/i.test(disciplina),
  }));
}

// Legge le ore da recuperare: una riga per docente, "nome · ore".
export function interpretaResidui(testo) {
  const righe = leggiTabella(testo);
  if (righe.length && INTESTAZIONE.test(righe[0][0])) righe.shift();
  return righe.filter((r) => r[0]).map(([nome, ore = ""]) => ({ nome, residui: leggiMinuti(ore) }));
}

function trovaPerNome(dati, nome) {
  const chiave = nome.trim().toLocaleLowerCase("it");
  return dati.docenti.find((d) => d.nome.toLocaleLowerCase("it") === chiave);
}

// Applica un orario importato: aggiorna i docenti già presenti (stesso nome) e
// aggiunge gli altri.
export function applicaOrario(dati, importati, oreGiorno = dati.impostazioni.oreGiorno) {
  let nuovi = structuredClone(dati);
  nuovi.impostazioni.oreGiorno = Math.max(nuovi.impostazioni.oreGiorno, oreGiorno);
  const aggiornati = [], aggiunti = [];
  for (const imp of importati) {
    let d = trovaPerNome(nuovi, imp.nome);
    if (d) aggiornati.push(d.nome);
    else {
      d = nuovoDocente(nuovi, imp.nome);
      nuovi.docenti.push(d);
      aggiunti.push(d.nome);
    }
    d.orario = structuredClone(imp.orario);
    if (imp.intervalli) d.intervalli = structuredClone(imp.intervalli);
  }
  nuovi = normalizzaDati(nuovi); // stesse ore per tutti i docenti
  return { dati: nuovi, aggiornati, aggiunti };
}

// ---------------------------------------------------------------------------
// Orario dal file di FET
//
// Si parte dal risultato già letto da web/orario/risultato.js (leggiRisultato
// del file «…_data_and_timetable.fet»): giorni e ore come nomi, attività con
// docenti, materia, classi, durata e posizione. Ne esce lo stesso formato di
// interpretaOrario, più per ogni docente la disciplina e se è di materia.
//
// FET non sa chi è di sostegno: per lui è solo un secondo docente nella lezione,
// come la compresenza o Religione con Alternativa. Si considera «probabilmente
// di sostegno» chi non fa mai lezione da solo e in ogni sua lezione è insieme a
// chi quella materia la insegna da solo altrove (il titolare), oppure chi ha una
// materia che si chiama «Sostegno». Religione e Alternativa, sempre in coppia
// tra loro, restano quindi docenti di materia.

const GIORNI_FET = {
  lun: "lun", mon: "lun", mar: "mar", tue: "mar", mer: "mer", wed: "mer",
  gio: "gio", thu: "gio", ven: "ven", fri: "ven", sab: "sab", sat: "sab",
};
const MATERIA_DISPOSIZIONE = /disposizione|potenziamento/i;

export function orarioDaFet(risultato, impostazioni) {
  const r = risultato;
  const avvisi = [...(r.avvisi || [])];
  const giorni = r.giorni.map((nome, i) => GIORNI_FET[String(nome).trim().toLowerCase().slice(0, 3)] ?? GIORNI[i] ?? null);
  const fuori = r.giorni.filter((_, i) => !giorni[i] || !impostazioni.giorni.includes(giorni[i]));
  if (fuori.length) {
    avvisi.push(`${fuori.join(", ")}: non è tra i giorni di lezione impostati, le sue ore sono state ignorate.`);
  }
  const oreGiorno = Math.min(12, Math.max(impostazioni.oreGiorno, r.ore.length));
  if (r.ore.length > 12) avvisi.push("Il file ha più di 12 ore al giorno: ho letto le prime 12.");
  if (oreGiorno > impostazioni.oreGiorno) {
    avvisi.push(`Il file arriva alla ${oreGiorno}ª ora: le ore al giorno passano da ${impostazioni.oreGiorno} a ${oreGiorno}.`);
  }
  const pause = impostazioni.intervalli?.length || 0;

  const docenti = new Map();
  const docente = (nome) => {
    if (!docenti.has(nome)) {
      const orario = {}, intervalli = {};
      for (const g of GIORNI) { orario[g] = Array(oreGiorno).fill(""); intervalli[g] = Array(pause).fill(""); }
      docenti.set(nome, { nome, orario, intervalli, materie: new Map(), lezioni: [] });
    }
    return docenti.get(nome);
  };
  for (const nome of r.docenti) docente(nome);

  const diMensa = (a) => /^mensa$/i.test(a.materia.trim());
  const diDisposizione = (a) => MATERIA_DISPOSIZIONE.test(a.materia);
  // Chi insegna ogni materia da solo, almeno in una lezione.
  const titolari = new Map();
  for (const a of r.attivita) {
    if (a.docenti.length !== 1 || diMensa(a) || diDisposizione(a)) continue;
    if (!titolari.has(a.materia)) titolari.set(a.materia, new Set());
    titolari.get(a.materia).add(a.docenti[0]);
  }

  let sovrapposte = 0;
  for (const a of r.attivita) {
    if (a.giorno === null) continue;
    const g = giorni[a.giorno];
    if (!g || !impostazioni.giorni.includes(g)) continue;
    const disposizione = diDisposizione(a);
    const valore = disposizione ? "D" : a.classi.map(normalizzaClasse).filter(Boolean).join("+");
    if (!valore) continue;
    for (const nome of a.docenti) {
      const d = docente(nome);
      if (!diMensa(a) && !disposizione) {
        d.lezioni.push(a);
        d.materie.set(a.materia, (d.materie.get(a.materia) || 0) + a.durata);
      }
      for (let k = 0; k < a.durata; k++) {
        const ora = a.ora + k;
        if (ora >= oreGiorno) continue;
        if (d.orario[g][ora] && d.orario[g][ora] !== valore) sovrapposte++;
        else d.orario[g][ora] = valore;
      }
    }
  }
  if (sovrapposte) {
    avvisi.push(`${sovrapposte} ${sovrapposte === 1 ? "ora ha" : "ore hanno"} due lezioni per lo stesso docente: ho tenuto la prima.`);
  }

  const elenco = [...docenti.values()].map((d) => {
    const sostegno = [...d.materie.keys()].some((m) => /sostegno/i.test(m)) || (d.lezioni.length > 0
      && d.lezioni.every((a) => a.docenti.length > 1
        && a.docenti.some((x) => x !== d.nome && titolari.get(a.materia)?.has(x))));
    // La disciplina: la materia con più ore, contando prima quelle fatte da solo.
    const daSolo = new Map();
    for (const a of d.lezioni) if (a.docenti.length === 1) daSolo.set(a.materia, (daSolo.get(a.materia) || 0) + a.durata);
    const conta = daSolo.size ? daSolo : d.materie;
    const disciplina = sostegno ? "Sostegno"
      : [...conta.entries()].sort((x, y) => y[1] - x[1] || confrontaTesto(x[0], y[0]))[0]?.[0] || "";
    return { nome: d.nome, orario: d.orario, intervalli: d.intervalli, disciplina, sostegno };
  }).filter((d) => GIORNI.some((g) => d.orario[g].some(Boolean)))
    .sort((a, b) => confrontaTesto(a.nome, b.nome));
  return { docenti: elenco, avvisi, oreGiorno };
}

// Applica l'orario letto da FET ai docenti scelti: come applicaOrario, ma la
// sorveglianza degli intervalli già scritta resta (FET non la conosce), e ai
// docenti senza disciplina si mette quella del file. I nuovi docenti di
// sostegno vengono segnati come tali.
export function applicaOrarioFet(dati, importati, oreGiorno) {
  const senzaIntervalli = importati.map(({ intervalli, ...d }) => d);
  const esito = applicaOrario(dati, senzaIntervalli, oreGiorno);
  for (const imp of importati) {
    const d = trovaPerNome(esito.dati, imp.nome);
    if (!d.disciplina) d.disciplina = imp.disciplina;
    if (esito.aggiunti.includes(d.nome) && imp.sostegno) d.sostegno = true;
  }
  return esito;
}

// Applica le ore da recuperare importate: il saldo di ciascun docente diventa
// quello indicato, e la differenza resta nel registro come movimento. I nomi
// che non corrispondono a nessun docente sono restituiti a parte.
export function applicaResidui(dati, importati, data, causale = "ore da recuperare importate") {
  let nuovi = structuredClone(dati);
  const aggiornati = [], sconosciuti = [];
  for (const imp of importati) {
    const d = trovaPerNome(nuovi, imp.nome);
    if (!d) { sconosciuti.push(imp.nome); continue; }
    nuovi = registraMovimento(nuovi, { docente: d.id, minuti: imp.residui - d.residui, data, causale }).dati;
    aggiornati.push(d.nome);
  }
  return { dati: nuovi, aggiornati, sconosciuti };
}

// Modelli da scaricare, aprire in Excel e compilare: già intestati e con i
// docenti presenti, così basta riempire le caselle.
export function modelloOrario(dati) {
  const imp = dati.impostazioni;
  const righe = [intestazioneModello(imp)];
  for (const d of [...dati.docenti].sort((a, b) => confrontaTesto(a.nome, b.nome))) {
    const r = [d.nome];
    for (const g of imp.giorni) {
      for (let o = 1; o <= imp.oreGiorno; o++) {
        r.push(d.orario[g]?.[o - 1] || "");
        const k = imp.intervalli.indexOf(o);
        if (k >= 0) r.push(d.intervalli?.[g]?.[k] || "");
      }
    }
    righe.push(r);
  }
  return righe;
}

export function modelloResidui(dati) {
  return [["Docente", "Ore da recuperare (ore:minuti)"],
    ...[...dati.docenti].sort((a, b) => confrontaTesto(a.nome, b.nome)).map((d) => [d.nome, minutiInOre(d.residui)])];
}

// Aggiunge i docenti di un elenco, saltando quelli già presenti con lo stesso
// nome. Le ore da recuperare iniziali entrano nel registro come movimento.
export function aggiungiDocenti(dati, elenco, data, causale = "situazione iniziale") {
  let nuovi = structuredClone(dati);
  const presenti = new Set(nuovi.docenti.map((d) => d.nome.toLocaleLowerCase("it")));
  const aggiunti = [], saltati = [];
  for (const voce of elenco) {
    const chiave = voce.nome.toLocaleLowerCase("it");
    if (presenti.has(chiave)) { saltati.push(voce.nome); continue; }
    presenti.add(chiave);
    const d = nuovoDocente(nuovi, voce.nome);
    d.disciplina = voce.disciplina || "";
    d.sostegno = Boolean(voce.sostegno);
    nuovi.docenti.push(d);
    if (voce.residui > 0) {
      nuovi = registraMovimento(nuovi, { docente: d.id, minuti: voce.residui, data, causale }).dati;
    }
    aggiunti.push(voce.nome);
  }
  return { dati: nuovi, aggiunti, saltati };
}

// Completa e ripulisce dati letti da un backup o dal browser, così l'app non si
// rompe con file vecchi o modificati a mano.
export function normalizzaDati(grezzi) {
  if (!grezzi || typeof grezzi !== "object" || !Array.isArray(grezzi.docenti)) {
    throw new Error("Il file non contiene dati delle sostituzioni.");
  }
  const base = datiVuoti();
  const imp = { ...base.impostazioni, ...(grezzi.impostazioni || {}) };
  imp.giorni = GIORNI.filter((g) => (imp.giorni || []).includes(g));
  imp.oreGiorno = Math.min(12, Math.max(1, Number(imp.oreGiorno) || 6));
  imp.tettoGiornaliero = Math.max(0, Number(imp.tettoGiornaliero) || 0);
  imp.oraMensa = Math.trunc(Number(imp.oraMensa) || 0);
  if (imp.oraMensa < 0 || imp.oraMensa > imp.oreGiorno) imp.oraMensa = 0;
  imp.intervalli = normalizzaIntervalli(imp.intervalli, imp.oreGiorno);
  const durate = Array.isArray(imp.durate) ? imp.durate : [];
  imp.durate = Array.from({ length: imp.oreGiorno }, (_, k) =>
    Math.min(240, Math.max(1, Math.round(Number(durate[k]) || 60))));
  const vecchie = grezzi.impostazioni || {};
  imp.ammessi = { ...base.impostazioni.ammessi, ...(vecchie.ammessi || {}) };
  imp.presenza = { ...base.impostazioni.presenza, ...(vecchie.presenza || {}) };
  if (!vecchie.ammessi && "oraDopo" in vecchie) {
    // Dati della prima versione: valevano tutti e tre i titoli e l'ora dopo era un'opzione.
    imp.ammessi = { uscita: true, residui: true, disposizione: true, eccedenti: true };
    imp.presenza.dopo = Boolean(vecchie.oraDopo);
    if (!imp.criteri.includes("presenza")) imp.criteri.unshift("presenza");
  }
  delete imp.oraDopo;
  for (const k of Object.keys(imp.ammessi)) imp.ammessi[k] = Boolean(imp.ammessi[k]);
  for (const k of Object.keys(imp.presenza)) imp.presenza[k] = Boolean(imp.presenza[k]);
  if (!["mai", "residui", "come-altri"].includes(imp.sostegno)) imp.sostegno = "residui";
  imp.stampaAssente = Boolean(imp.stampaAssente);
  imp.criteri = (imp.criteri || []).filter((c, i, a) => c in CRITERI && a.indexOf(c) === i);
  // Fino alla versione 3 il criterio delle uscite didattiche non c'era: lo si aggiunge
  // in cima. Dopo, se chi organizza lo ha tolto, resta tolto.
  if (!(Number(grezzi.versione) >= 4) && !imp.criteri.includes("uscita")) imp.criteri.unshift("uscita");

  // Fino alla versione 2 le ore da recuperare erano ore intere: diventano minuti.
  const inOre = !(Number(grezzi.versione) >= 3);
  const perMinuti = inOre ? 60 : 1;

  const docenti = grezzi.docenti.map((d, i) => {
    const orario = {}, intervalli = {};
    for (const g of GIORNI) {
      const ore = Array.isArray(d.orario?.[g]) ? d.orario[g] : [];
      orario[g] = Array.from({ length: imp.oreGiorno }, (_, k) => normalizzaCella(ore[k]));
      const pause = Array.isArray(d.intervalli?.[g]) ? d.intervalli[g] : [];
      intervalli[g] = Array.from({ length: imp.intervalli.length }, (_, k) => normalizzaCella(pause[k]));
    }
    return {
      id: String(d.id || "d" + (i + 1)),
      nome: String(d.nome || "").trim() || "Docente " + (i + 1),
      disciplina: String(d.disciplina || "").trim(),
      sostegno: Boolean(d.sostegno),
      eccedenti: Boolean(d.eccedenti),
      residui: Math.max(0, Math.round((Number(d.residui) || 0) * perMinuti)),
      orario, intervalli,
    };
  });

  const giornata = { ...giornataVuota(oggi()), ...(grezzi.giornata || {}) };
  giornata.uscite = normalizzaUscite(giornata);
  delete giornata.classiAssenti;
  return {
    versione: VERSIONE,
    impostazioni: imp,
    docenti,
    storico: (Array.isArray(grezzi.storico) ? grezzi.storico : []).map((s) => {
      if (s.tipo !== "recupero") return { ...s, minuti: 0 };
      return { ...s, minuti: Math.round(Number(s.minuti ?? (inOre ? 60 : 0)) || 0) };
    }),
    movimenti: (Array.isArray(grezzi.movimenti) ? grezzi.movimenti : []).map((m) => {
      const { ore, ...resto } = m;
      return { ...resto, minuti: Math.round(Number(m.minuti ?? (Number(ore) || 0) * 60) || 0) };
    }),
    giornata,
    ultimoBackup: grezzi.ultimoBackup || null,
  };
}

// ---------------------------------------------------------------------------
// L'algoritmo

// Restituisce le ore da coprire nella giornata, ognuna con il sostituto proposto,
// la spiegazione e l'elenco ordinato di tutti i candidati possibili.
//
// Le ore sono trattate in ordine: chi viene scelto per un'ora diventa occupato in
// quell'ora, ha una sostituzione in più nel conteggio del giorno e del mese e, se
// recupera, un'ora in meno da recuperare. Le scelte fatte a mano (giornata.scelte)
// vengono rispettate e il resto della proposta si adegua.
export function proponi(dati, giornata) {
  const imp = dati.impostazioni;
  const giorno = giornoDaData(giornata.data);
  const risultato = { giorno, avvisi: [], ore: [] };

  if (!giorno || !imp.giorni.includes(giorno)) {
    risultato.avvisi.push("In questo giorno non c'è lezione secondo le impostazioni.");
    return risultato;
  }

  const perId = new Map(dati.docenti.map((d) => [d.id, d]));
  const uscite = normalizzaUscite(giornata);
  const nellOra = (u, ora) => u.ore === null || u.ore.includes(ora);
  // La classe è fuori in quell'ora? Restituisce l'uscita, o niente.
  const classeFuori = (classe, ora) => uscite.find((u) => nellOra(u, ora) && u.classi.includes(classe));
  const sostegnoLiberi = new Set(giornata.sostegnoLiberi || []);

  const assenze = new Map();
  for (const a of giornata.assenze || []) {
    if (perId.has(a.docente)) assenze.set(a.docente, a.ore && a.ore.length ? new Set(a.ore) : null);
  }
  // Gli accompagnatori mancano nelle ore dell'uscita (oltre a eventuali altre assenze).
  const accompagna = new Map(); // id → uscite che accompagna
  for (const u of uscite) {
    for (const id of u.accompagnatori) {
      if (perId.has(id)) accompagna.set(id, [...(accompagna.get(id) || []), u]);
    }
  }
  const inUscitaAllOra = (id, ora) => (accompagna.get(id) || []).find((u) => nellOra(u, ora));
  const assenteAllOra = (id, ora) =>
    (assenze.has(id) && (assenze.get(id) === null || assenze.get(id).has(ora))) || Boolean(inUscitaAllOra(id, ora));

  // Situazione di partenza: sostituzioni già confermate.
  const mese = giornata.data.slice(0, 7);
  const occupati = new Set();
  const nelGiorno = new Map();
  const nelMese = new Map();
  const residui = new Map(dati.docenti.map((d) => [d.id, d.residui]));
  const confermate = new Map();
  const conta = (mappa, id) => mappa.set(id, (mappa.get(id) || 0) + 1);

  for (const s of dati.storico) {
    if (s.data.slice(0, 7) === mese) conta(nelMese, s.sostituto);
    if (s.data === giornata.data) {
      conta(nelGiorno, s.sostituto);
      occupati.add(`${s.sostituto}|${s.ora}`);
      confermate.set(chiaveScoperta(s.ora, s.classe, s.assente), s);
    }
  }

  // Ore scoperte: lezioni dei docenti assenti, tranne le classi fuori sede.
  // Le ore di sostegno di un docente assente non si coprono: in classe c'è
  // comunque il docente curricolare.
  const scoperte = [];
  for (const id of new Set([...assenze.keys(), ...accompagna.keys()])) {
    const d = perId.get(id);
    if (d.sostegno) continue;
    for (let ora = 1; ora <= imp.oreGiorno; ora++) {
      const v = cella(d, giorno, ora);
      if (!v || v === "D" || !assenteAllOra(id, ora)) continue;
      if (classeFuori(v, ora)) continue;
      const uscita = inUscitaAllOra(id, ora);
      scoperte.push({ ora, classe: v, assente: d, inUscita: uscita ? uscita.classi.join(", ") : "" });
    }
  }
  scoperte.sort((a, b) => a.ora - b.ora || confrontaTesto(a.classe, b.classe));

  const scelte = giornata.scelte || {};
  for (const s of scoperte) {
    const chiave = chiaveScoperta(s.ora, s.classe, s.assente.id);
    const voce = {
      chiave, ora: s.ora, classe: s.classe,
      assente: s.assente.id, nomeAssente: s.assente.nome,
      inUscita: s.inUscita, // classi che l'assente accompagna in uscita, se è per questo
      candidati: [], scelto: null, confermata: false,
    };
    risultato.ore.push(voce);

    const giaFatta = confermate.get(chiave);
    if (giaFatta) {
      voce.confermata = true;
      voce.scelto = {
        id: giaFatta.sostituto, nome: giaFatta.nomeSostituto,
        tipo: giaFatta.tipo, motivo: "già confermata",
      };
      continue;
    }

    voce.candidati = candidati(dati, giorno, s, {
      assenteAllOra, occupati, nelGiorno, nelMese, residui, classeFuori, sostegnoLiberi,
    });

    let scelto = voce.candidati[0] || null;
    if (chiave in scelte) {
      const voluto = scelte[chiave];
      if (voluto === "") {
        scelto = null;
      } else {
        const trovato = voce.candidati.find((c) => c.id === voluto);
        if (trovato) scelto = trovato;
        else {
          const nome = perId.get(voluto)?.nome || "il docente scelto";
          risultato.avvisi.push(
            `${nomeOra(s.ora, imp)}, ${s.classe}: ${nome} non è più disponibile, ` +
            "ho riproposto la scelta automatica.");
        }
      }
    }
    voce.scelto = scelto;
    if (scelto) {
      occupati.add(`${scelto.id}|${s.ora}`);
      conta(nelGiorno, scelto.id);
      conta(nelMese, scelto.id);
      if (scelto.tipo === "recupero") {
        residui.set(scelto.id, Math.max(0, residui.get(scelto.id) - durataOra(imp, s.ora)));
      }
    }
  }

  const senza = risultato.ore.filter((o) => !o.confermata && !o.scelto && !(o.chiave in scelte));
  if (senza.length) {
    risultato.avvisi.push(
      `${senza.length === 1 ? "Un'ora resta" : senza.length + " ore restano"} senza ` +
      "nessun docente disponibile secondo i criteri.");
  }
  return risultato;
}

function candidati(dati, giorno, scoperta, stato) {
  const imp = dati.impostazioni;
  const { ora, classe, assente } = scoperta;
  const elenco = [];

  for (const c of dati.docenti) {
    if (c.id === assente.id || stato.assenteAllOra(c.id, ora)) continue;
    if (stato.occupati.has(`${c.id}|${ora}`)) continue;
    const fatte = stato.nelGiorno.get(c.id) || 0;

    // In quell'ora il docente è libero? E dove si trova?
    const v = cella(c, giorno, ora);
    let disposizione = false;
    let presenza = "scuola";
    let nota = "";
    let classeInUscita = "";
    if (v === "D") {
      disposizione = true;
    } else if (v && stato.classeFuori(v, ora)) {
      classeInUscita = v;
    } else if (v && c.sostegno && stato.sostegnoLiberi.has(c.id)) {
      nota = "alunno seguito assente";
    } else if (v) {
      continue; // è in un'altra classe
    } else {
      const prima = [], dopo = [];
      for (let k = 1; k <= imp.oreGiorno; k++) {
        if (k === ora || !cella(c, giorno, k) || stato.assenteAllOra(c.id, k)) continue;
        (k < ora ? prima : dopo).push(k);
      }
      if (prima.length && dopo.length) {
        if (!imp.presenza.buca) continue;
        nota = "ora buca";
      } else if (prima.includes(ora - 1) && !dopo.length) {
        if (!imp.presenza.dopo) continue;
        presenza = "dopo";
        nota = "deve fermarsi un'ora in più";
      } else if (dopo.includes(ora + 1) && !prima.length) {
        if (!imp.presenza.prima) continue;
        presenza = "prima";
        nota = "deve entrare un'ora prima: da avvisare";
      } else {
        continue; // in quell'ora non è a scuola
      }
    }

    // A che titolo può sostituire: il primo dei titoli ammessi che possiede.
    // Chi ha la classe in uscita è in servizio comunque: vale anche per il sostegno.
    const residui = stato.residui.get(c.id) || 0;
    if (c.sostegno && imp.sostegno === "mai") continue;
    const ammessi = c.sostegno && imp.sostegno === "residui"
      ? { uscita: imp.ammessi.uscita, residui: true, disposizione: false, eccedenti: false }
      : imp.ammessi;
    let tipo;
    if (ammessi.uscita && classeInUscita) tipo = "uscita";
    else if (ammessi.disposizione && disposizione) tipo = "disposizione";
    else if (ammessi.residui && residui > 0) tipo = "recupero";
    else if (ammessi.eccedenti && c.eccedenti) tipo = "eccedente";
    else continue;
    // Il tetto giornaliero vale per il lavoro in più: chi ha la classe in uscita
    // copre ore in cui è comunque in servizio.
    if (tipo !== "uscita" && imp.tettoGiornaliero > 0 && fatte >= imp.tettoGiornaliero) continue;

    const info = {
      id: c.id, nome: c.nome, tipo, nota, residui, presenza, disposizione, classeInUscita,
      stessaClasse: insegnaIn(c, classe),
      stessaDisciplina: stessoTesto(c.disciplina, assente.disciplina),
      sostituzioniMese: stato.nelMese.get(c.id) || 0,
    };
    info.etichette = etichette(info, classe);
    info.motivo = info.etichette.map((e) => e.testo).join(", ");
    elenco.push(info);
  }

  // Chi dovrebbe entrare prima sta sempre in fondo: sul momento non lo si può
  // avvisare, quindi lo si propone solo se non c'è nessun altro.
  const criteri = [
    (c) => (c.presenza === "prima" ? 1 : 0),
    ...imp.criteri.map((k) => CRITERI[k].chiave),
  ];
  elenco.sort((a, b) => {
    for (const chiave of criteri) {
      const d = chiave(a) - chiave(b);
      if (d) return d;
    }
    return confrontaTesto(a.nome, b.nome);
  });
  return elenco;
}

// Le motivazioni di un candidato, una per etichetta. Il genere serve alla pagina
// per colorarle: "titolo" (perché può sostituire), "scuola" (è già a scuola),
// "dopo" e "prima" (va trattenuto o avvisato), "info" (continuità ed equità).
function etichette(c, classe) {
  const e = [];
  const aggiungi = (testo, genere) => e.push({ testo, genere });
  if (c.tipo === "uscita") aggiungi(`la sua ${c.classeInUscita} è in uscita`, "titolo");
  if (c.residui > 0 && c.tipo !== "uscita") aggiungi(`${formattaMinuti(c.residui)} da recuperare`, "titolo");
  if (c.disposizione) aggiungi("a disposizione", "titolo");
  if (c.tipo === "eccedente") aggiungi("ore eccedenti", "titolo");
  if (c.nota) aggiungi(c.nota, c.presenza === "scuola" ? "scuola" : c.presenza);
  if (c.stessaClasse) aggiungi(`insegna in ${classe}`, "info");
  else if (c.stessaDisciplina) aggiungi("stessa disciplina", "info");
  aggiungi(c.sostituzioniMese === 1 ? "1 sostituzione nel mese" : `${c.sostituzioniMese} sostituzioni nel mese`, "info");
  return e;
}

// ---------------------------------------------------------------------------
// Conferma e annullamento

function prossimoNumero(dati) {
  let max = 0;
  for (const v of [...dati.storico, ...(dati.movimenti || [])]) max = Math.max(max, Number(v.n) || 0);
  return max + 1;
}

// Registra nello storico le ore con un sostituto scelto e scala le ore da
// recuperare. Con "chiavi" registra solo quelle ore (il docente ha accettato
// quella sostituzione); senza, tutte quelle con un sostituto.
// Restituisce nuovi dati, senza modificare quelli ricevuti.
export function conferma(dati, giornata, risultato, chiavi = null) {
  const nuovi = structuredClone(dati);
  nuovi.movimenti ||= [];
  const perId = new Map(nuovi.docenti.map((d) => [d.id, d]));
  let n = prossimoNumero(nuovi);
  let registrate = 0;
  for (const o of risultato.ore) {
    if (o.confermata || !o.scelto) continue;
    if (chiavi && !chiavi.includes(o.chiave)) continue;
    const d = perId.get(o.scelto.id);
    // Si scala la durata dell'ora, ma non più di quanto il docente deve recuperare.
    const minuti = o.scelto.tipo === "recupero" && d
      ? Math.min(d.residui, durataOra(nuovi.impostazioni, o.ora)) : 0;
    if (d) d.residui -= minuti;
    nuovi.storico.push({
      n: n++, data: giornata.data, ora: o.ora, classe: o.classe,
      assente: o.assente, nomeAssente: o.nomeAssente,
      sostituto: o.scelto.id, nomeSostituto: o.scelto.nome,
      tipo: o.scelto.tipo, minuti,
    });
    registrate++;
  }
  nuovi.storico.sort((a, b) => a.data.localeCompare(b.data) || a.ora - b.ora);
  return { dati: nuovi, registrate };
}

function annullaVoci(dati, filtro) {
  const nuovi = structuredClone(dati);
  const perId = new Map(nuovi.docenti.map((d) => [d.id, d]));
  const tolte = nuovi.storico.filter(filtro);
  for (const s of tolte) {
    const d = perId.get(s.sostituto);
    if (s.tipo === "recupero" && d) d.residui += Number(s.minuti) || 0;
  }
  nuovi.storico = nuovi.storico.filter((s) => !filtro(s));
  return { dati: nuovi, tolte: tolte.length };
}

// Toglie dallo storico le sostituzioni di una data e restituisce le ore di
// recupero a chi le aveva fatte.
export function annullaGiornata(dati, data) {
  return annullaVoci(dati, (s) => s.data === data);
}

// Toglie una sola sostituzione (il docente non può più farla).
export function annullaSostituzione(dati, data, chiave) {
  return annullaVoci(dati, (s) => s.data === data && chiaveScoperta(s.ora, s.classe, s.assente) === chiave);
}

// Aggiunge (minuti > 0, es. un permesso breve) o toglie (minuti < 0, una
// correzione) tempo da recuperare a un docente, lasciando traccia nei movimenti.
// Il saldo non scende sotto zero: in quel caso si registra solo quanto davvero tolto.
export function registraMovimento(dati, { docente, minuti, data, causale }) {
  const nuovi = structuredClone(dati);
  nuovi.movimenti ||= [];
  const d = nuovi.docenti.find((x) => x.id === docente);
  if (!d) throw new Error("Docente non trovato.");
  const effettive = Math.max(-d.residui, Math.round(Number(minuti) || 0));
  if (effettive !== 0) {
    d.residui += effettive;
    nuovi.movimenti.push({
      n: prossimoNumero(nuovi), data, docente, nomeDocente: d.nome, minuti: effettive,
      causale: String(causale || "").trim() || (effettive > 0 ? "ore da recuperare" : "correzione"),
    });
  }
  return { dati: nuovi, minuti: effettive };
}

// Elimina un movimento registrato per errore e ne annulla l'effetto sul saldo.
export function eliminaMovimento(dati, n) {
  const nuovi = structuredClone(dati);
  const m = (nuovi.movimenti || []).find((x) => x.n === n);
  if (!m) return { dati: nuovi, eliminato: false };
  const d = nuovi.docenti.find((x) => x.id === m.docente);
  if (d) d.residui = Math.max(0, d.residui - m.minuti);
  nuovi.movimenti = nuovi.movimenti.filter((x) => x !== m);
  return { dati: nuovi, eliminato: true };
}

// Il registro di un docente: totali e tutte le voci in ordine cronologico, dalla
// più recente, con il saldo delle ore da recuperare dopo ciascuna. Il saldo si
// ricostruisce all'indietro da quello attuale, così torna anche con dati
// inseriti prima che esistessero i movimenti.
export function registroDocente(dati, id) {
  const d = dati.docenti.find((x) => x.id === id);
  const voci = [];
  for (const m of dati.movimenti || []) {
    if (m.docente !== id) continue;
    voci.push({ n: m.n, data: m.data, genere: "movimento", descrizione: m.causale, delta: m.minuti });
  }
  // aggiunte e recuperati sono minuti; gli altri sono numeri di sostituzioni.
  const totali = { uscita: 0, disposizione: 0, recupero: 0, eccedente: 0, sostituzioni: 0, aggiunte: 0, recuperati: 0 };
  for (const s of dati.storico) {
    if (s.sostituto !== id) continue;
    totali[s.tipo] = (totali[s.tipo] || 0) + 1;
    totali.sostituzioni++;
    totali.recuperati += s.tipo === "recupero" ? Number(s.minuti) || 0 : 0;
    voci.push({
      n: s.n, data: s.data, ora: s.ora, genere: "sostituzione", tipo: s.tipo,
      descrizione: `sostituzione ${nomeOra(s.ora, dati.impostazioni)} in ${s.classe} (per ${s.nomeAssente})`,
      delta: s.tipo === "recupero" ? -(Number(s.minuti) || 0) : 0,
    });
  }
  for (const v of voci) if (v.genere === "movimento" && v.delta > 0) totali.aggiunte += v.delta;
  voci.sort((a, b) => b.data.localeCompare(a.data) || (Number(b.n) || 0) - (Number(a.n) || 0)
    || (b.ora || 0) - (a.ora || 0));
  let saldo = d ? d.residui : 0;
  for (const v of voci) {
    v.saldo = saldo;
    saldo -= v.delta;
  }
  return { id, nome: d?.nome ?? voci[0]?.nome ?? "", residui: d ? d.residui : 0, totali, voci };
}

// Una riga per docente: ore da recuperare, sostituzioni fatte per tipo, ultima data.
export function riepilogoDocenti(dati) {
  return [...dati.docenti]
    .sort((a, b) => confrontaTesto(a.nome, b.nome))
    .map((d) => {
      const r = registroDocente(dati, d.id);
      const ultima = r.voci.find((v) => v.genere === "sostituzione");
      return { id: d.id, nome: d.nome, residui: d.residui, ...r.totali, ultima: ultima?.data ?? null };
    });
}

// Riepilogo per docente delle sostituzioni di un mese ("2026-12").
export function riepilogoMese(dati, mese) {
  const righe = new Map();
  for (const s of dati.storico) {
    if (s.data.slice(0, 7) !== mese) continue;
    const r = righe.get(s.sostituto) || {
      id: s.sostituto, nome: s.nomeSostituto, uscita: 0, disposizione: 0, recupero: 0, eccedente: 0, totale: 0,
      minuti: 0, // minuti recuperati
    };
    r[s.tipo] = (r[s.tipo] || 0) + 1;
    r.minuti += s.tipo === "recupero" ? Number(s.minuti) || 0 : 0;
    r.totale++;
    righe.set(s.sostituto, r);
  }
  return [...righe.values()].sort((a, b) => b.totale - a.totale || confrontaTesto(a.nome, b.nome));
}
