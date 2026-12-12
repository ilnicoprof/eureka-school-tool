// Logica della pagina dell'orario: i dati della scuola con le parole della scuola
// (classi, docenti, cattedre, indisponibilità, compresenze) e la loro traduzione nel
// file che legge FET, il programma libero che calcola l'orario.
// Nessun accesso alla pagina: si prova con `node --test tests/orario/`.
//
// Il file .fet è XML. I nomi degli elementi sono quelli di FET 6 (provato con
// fet-cl 6.8.5); le versioni successive leggono i file delle precedenti.

export const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab"];
export const NOMI_GIORNI = {
  lun: "Lunedì", mar: "Martedì", mer: "Mercoledì", gio: "Giovedì", ven: "Venerdì", sab: "Sabato",
};
export const MAX_ORE = 10;
export const MAX_POSTI = 6;
export const MAX_POMERIGGIO = 4;
// Ore di servizio di un docente: 18 la cattedra intera, meno per uno spezzone;
// 0 vuol dire «non indicate». Fino a 24 con le ore eccedenti.
export const MAX_SERVIZIO = 24;
export const ORE_CATTEDRA = 18;

// La settimana si sceglie all'inizio: corta (da lunedì a venerdì, quasi tutte le
// medie) o lunga (anche il sabato).
export const SETTIMANA_CORTA = ["lun", "mar", "mer", "gio", "ven"];
export const SETTIMANA_LUNGA = [...GIORNI];
export const settimanaLunga = (imp) => imp.giorni.includes("sab");
export const VERSIONE_FET = "6.8.5";

// Peso dei vincoli in FET: 100 = da rispettare sempre, sotto = se possibile.
export const PESO_OBBLIGATORIO = 100;
export const PESO_PREFERITO = 95;

// Le materie della secondaria di primo grado, come suggerimento: si può scrivere altro.
export const MATERIE = [
  "Italiano", "Storia", "Geografia", "Approfondimento", "Matematica", "Scienze", "Inglese",
  "Seconda lingua", "Tecnologia", "Arte e immagine", "Musica", "Scienze motorie",
  "Religione / Alternativa", "Strumento", "Sostegno",
];

// Con il tempo prolungato la prima ora del pomeriggio può essere la mensa: un'ora
// della classe, con un docente in sorveglianza. Si inserisce come una cattedra con
// questa materia, un'ora per ogni rientro.
export const MATERIA_MENSA = "Mensa";

// ---------------------------------------------------------------------------
// Dati

export function regoleIniziali() {
  return {
    // Le classi non hanno ore buche ed entrano alla prima ora: in Italia è la regola,
    // e non si cambia. Ore buche e ore al giorno dei docenti sono sempre obbligatorie:
    // FET non accetta (o sconsiglia) questi vincoli con un peso più basso.
    bucheDocenti: { attiva: true, max: 3 },
    oreGiornoDocenti: { attiva: true, max: 5 },
    // Le ore della stessa materia in giorni diversi: di solito «se possibile».
    giorniDiversi: { attiva: true, obbligatoria: false },
  };
}

export function datiVuoti() {
  return {
    versione: 1,
    // ore: quelle del mattino. Con il tempo prolungato si aggiungono le ore del
    // pomeriggio, solo nei giorni di rientro e solo per le classi a prolungato.
    // mensa: la prima ora del pomeriggio è la mensa, compresa nelle ore del pomeriggio.
    impostazioni: {
      scuola: "", giorni: [...SETTIMANA_CORTA], ore: 6,
      prolungato: false, orePomeriggio: 3, giorniRientro: [], mensa: true,
    },
    classi: [],
    docenti: [],
    spazi: [],
    lezioni: [],
    regole: regoleIniziali(),
    ultimoBackup: "",
  };
}

const intero = (v, min, max, base) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : base;
};
const testo = (v, max = 60) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const elenco = (v) => (Array.isArray(v) ? v : []);

// Riporta un backup (o dati scritti a mano) alla forma attesa, senza buttare via nulla di valido.
export function normalizzaDati(grezzi) {
  const base = datiVuoti();
  if (!grezzi || typeof grezzi !== "object") return base;
  const i = grezzi.impostazioni || {};
  base.impostazioni = {
    scuola: testo(i.scuola, 80),
    giorni: elenco(i.giorni).includes("sab") ? [...SETTIMANA_LUNGA] : [...SETTIMANA_CORTA],
    ore: intero(i.ore, 1, MAX_ORE, 6),
    prolungato: !!i.prolungato,
    orePomeriggio: intero(i.orePomeriggio, 1, MAX_POMERIGGIO, 3),
    mensa: i.mensa === undefined ? true : !!i.mensa,
    giorniRientro: GIORNI.filter((g) => elenco(i.giorniRientro).includes(g)),
  };
  const slotValidi = (v) => elenco(v).filter((s) => /^(lun|mar|mer|gio|ven|sab)-\d+$/.test(s));
  base.classi = elenco(grezzi.classi).filter((c) => testo(c?.nome))
    .map((c) => ({
      nome: testo(c.nome, 20), chiuse: slotValidi(c.chiuse),
      prolungato: !!c.prolungato, rientri: GIORNI.filter((g) => elenco(c.rientri).includes(g)),
    }));
  base.docenti = elenco(grezzi.docenti).filter((d) => testo(d?.nome))
    .map((d) => ({
      nome: testo(d.nome, 40),
      giornoLibero: ["", "uno", ...GIORNI].includes(d.giornoLibero) ? d.giornoLibero : "",
      chiuse: slotValidi(d.chiuse),
      oreServizio: intero(d.oreServizio, 0, MAX_SERVIZIO, 0),
    }));
  base.spazi = elenco(grezzi.spazi).filter((s) => testo(s?.nome))
    .map((s) => ({ nome: testo(s.nome, 40), posti: intero(s.posti, 1, MAX_POSTI, 1), chiuse: slotValidi(s.chiuse) }));
  base.lezioni = elenco(grezzi.lezioni).map((l) => ({
    materia: testo(l?.materia, 40),
    docenti: elenco(l?.docenti).map((x) => testo(x, 40)).filter(Boolean),
    classi: elenco(l?.classi).map((x) => testo(x, 20)).filter(Boolean),
    ore: intero(l?.ore, 1, 40, 1),
    divisione: testo(l?.divisione, 30),
    spazio: testo(l?.spazio, 40),
    giorni: GIORNI.filter((g) => elenco(l?.giorni).includes(g)),
  })).filter((l) => l.materia && l.classi.length);
  const r = grezzi.regole || {};
  const regola = (nome, campi) => {
    const sorgente = r[nome] || {};
    const fatto = { ...base.regole[nome] };
    for (const c of campi) if (c in sorgente) fatto[c] = c === "max" ? intero(sorgente.max, 0, 40, fatto.max) : !!sorgente[c];
    base.regole[nome] = fatto;
  };
  regola("bucheDocenti", ["attiva", "max"]);
  regola("oreGiornoDocenti", ["attiva", "max"]);
  regola("giorniDiversi", ["attiva", "obbligatoria"]);
  base.ultimoBackup = typeof grezzi.ultimoBackup === "string" ? grezzi.ultimoBackup : "";
  return base;
}

// Una scuola inventata, per provare la pagina: 3 classi, iniziali puntate al posto dei nomi.
export function datiEsempio() {
  const dati = datiVuoti();
  dati.impostazioni.scuola = "Scuola di prova";
  dati.classi = ["1A", "2A", "3A"].map((nome) => ({ nome, chiuse: [], prolungato: false, rientri: [] }));
  // Settimana corta, come in quasi tutte le medie: nessun giorno libero.
  const docenti = ["M. R.", "L. B.", "A. V.", "G. C.", "S. T.", "P. F.", "E. D.", "C. N.", "F. G.", "R. P.", "D. S."];
  dati.docenti = docenti.map((nome) => ({ nome, giornoLibero: "", chiuse: [], oreServizio: 0 }));
  // C. N. è uno spezzone: insegna altrove il giovedì e il venerdì.
  dati.docenti.find((d) => d.nome === "C. N.").chiuse = [
    ...slotDelGiorno("gio", 6), ...slotDelGiorno("ven", 6),
  ];
  // A. V. il lunedì entra alla seconda ora (per esempio un permesso per studio).
  dati.docenti.find((d) => d.nome === "A. V.").chiuse = ["lun-1"];
  // Spazi condivisi: una palestra comunale chiusa il mercoledì (la usa un'altra
  // scuola) e un'aula di informatica.
  dati.spazi = [
    { nome: "Palestra", posti: 1, chiuse: slotDelGiorno("mer", 6) },
    { nome: "Aula di informatica", posti: 1, chiuse: [] },
  ];
  const cattedra = (docente, materia, ore, classi = ["1A", "2A", "3A"], spazio = "") => classi
    .map((classe) => ({ materia, docenti: [docente], classi: [classe], ore, divisione: "", spazio, giorni: [] }));
  dati.lezioni = [
    ...cattedra("M. R.", "Italiano", 6, ["1A", "2A"]),
    ...cattedra("L. B.", "Italiano", 6, ["3A"]),
    ...cattedra("M. R.", "Storia e geografia", 3, ["1A", "2A"]),
    ...cattedra("L. B.", "Storia e geografia", 3, ["3A"]),
    ...cattedra("L. B.", "Approfondimento", 1),
    ...cattedra("A. V.", "Matematica e scienze", 6),
    ...cattedra("G. C.", "Inglese", 3),
    ...cattedra("S. T.", "Seconda lingua", 2),
    ...cattedra("P. F.", "Tecnologia", 2, undefined, "Aula di informatica"),
    ...cattedra("E. D.", "Arte e immagine", 2),
    ...cattedra("C. N.", "Musica", 2),
    ...cattedra("F. G.", "Scienze motorie", 2, undefined, "Palestra"),
  ];
  // Arte in blocco da 2 ore, Religione e Alternativa nella stessa ora.
  for (const l of dati.lezioni) if (l.materia === "Arte e immagine") l.divisione = "2";
  dati.lezioni.push(...["1A", "2A", "3A"].map((classe) => ({
    materia: "Religione / Alternativa", docenti: ["R. P.", "D. S."], classi: [classe], ore: 1, divisione: "", spazio: "", giorni: [],
  })));
  // In 3A una compresenza: Tecnologia con il docente di sostegno.
  dati.docenti.push({ nome: "B. M.", giornoLibero: "", chiuse: [], oreServizio: 0 });
  dati.lezioni.find((l) => l.materia === "Tecnologia" && l.classi[0] === "3A").docenti.push("B. M.");
  // Con tre sole classi nessuno arriva a 18 ore: le ore di servizio sono quelle assegnate.
  for (const d of dati.docenti) d.oreServizio = oreDiDocente(dati, d.nome);
  return dati;
}

// ---------------------------------------------------------------------------
// Ore, caselle e divisioni

export const slot = (giorno, ora) => `${giorno}-${ora}`;
export const slotDelGiorno = (giorno, ore) => Array.from({ length: ore }, (_, k) => slot(giorno, k + 1));
export const nomeOra = (n) => `${n}ª`;

// Le ore di una giornata nella griglia: il mattino, più il pomeriggio se la scuola
// ha il tempo prolungato.
export const oreGiorno = (imp) => imp.ore + (imp.prolungato ? imp.orePomeriggio : 0);
export const diPomeriggio = (imp, ora) => imp.prolungato && ora > imp.ore;
export const conMensa = (imp) => imp.prolungato && imp.mensa;
export const oraMensa = (imp) => imp.ore + 1;
// Una lezione è di mensa se la scuola ha la mensa e la materia si chiama «Mensa».
export const diMensa = (dati, lezione) => conMensa(dati.impostazioni)
  && lezione.materia.trim().toLowerCase() === MATERIA_MENSA.toLowerCase();

// I giorni in cui può cadere un'ora di mensa: i rientri comuni a tutte le sue classi.
export function giorniMensa(dati, lezione) {
  const classi = lezione.classi.map((n) => dati.classi.find((c) => c.nome === n)).filter(Boolean);
  return dati.impostazioni.giorni.filter((g) => classi.every((c) => c.rientri.includes(g)));
}

// Una mensa senza docente nell'orario: la classe c'è, la sorveglianza si assegna
// dopo (per esempio a chi ha ore residue da recuperare).
export const mensaDaCoprire = (dati, lezione) => diMensa(dati, lezione) && !lezione.docenti.length;

// Il giorno di ciascuna ora di mensa: quelli già stabiliti (lezione.giorni) per le
// prime ore, tutti i rientri possibili per le altre, che sceglie FET.
export function giorniOreMensa(dati, lezione) {
  const fissi = (lezione.giorni || []).filter((g) => dati.impostazioni.giorni.includes(g));
  return Array.from({ length: lezione.ore }, (_, k) => (k < fissi.length ? [fissi[k]] : giorniMensa(dati, lezione)));
}

// Caselle della settimana in cui la scuola fa lezione.
export function slotSettimana(imp) {
  return imp.giorni.flatMap((g) => slotDelGiorno(g, oreGiorno(imp)));
}

// Le caselle chiuse che cadono davvero nella settimana impostata
// (se si tolgono un giorno o un'ora, le vecchie restano salvate ma non contano).
export function chiuseValide(imp, chiuse) {
  const valide = new Set(slotSettimana(imp));
  return chiuse.filter((s) => valide.has(s));
}

// "2+2+1+1", "2 2 1 1" o "2,2,1,1" → [2, 2, 1, 1]; null se non si capisce.
export function leggiDivisione(t) {
  const parti = String(t ?? "").trim().split(/[\s+,;]+/).filter(Boolean);
  if (!parti.length || !parti.every((p) => /^\d+$/.test(p))) return null;
  const numeri = parti.map(Number);
  return numeri.every((n) => n > 0) ? numeri : null;
}

// Senza indicazioni: una lezione al giorno finché bastano i giorni, poi lezioni più lunghe.
// 3 ore → 1+1+1; 6 ore in 5 giorni → 2+1+1+1+1.
export function divisioneAutomatica(ore, giorni) {
  if (ore <= giorni) return Array(ore).fill(1);
  const base = Math.floor(ore / giorni);
  const resto = ore % giorni;
  return [...Array(resto).fill(base + 1), ...Array(giorni - resto).fill(base)];
}

// Il giorno libero esiste solo con la settimana lunga (sei giorni di lezione):
// con la settimana corta, tipica delle medie, non c'è. Se un docente manca un
// giorno intero (spezzone, part-time) lo si segna tra le indisponibilità.
export const conGiornoLibero = (imp) => imp.giorni.length >= 6;

// Il giorno libero che vale davvero: "" se la settimana è corta o se il giorno
// scelto non è più tra quelli di lezione.
export function giornoLiberoDi(dati, docente) {
  const imp = dati.impostazioni;
  const g = docente.giornoLibero;
  if (!conGiornoLibero(imp) || !g) return "";
  return g === "uno" || imp.giorni.includes(g) ? g : "";
}

// I giorni in cui una lezione può cadere: quelli di scuola, meno il giorno libero
// e i giorni di indisponibilità completa dei suoi docenti.
export function giorniUtili(dati, lezione) {
  const imp = dati.impostazioni;
  let giorni = imp.giorni.length;
  for (const nome of lezione.docenti) {
    const d = dati.docenti.find((x) => x.nome === nome);
    if (d) giorni = Math.min(giorni, postiDocente(dati, d).giorni);
  }
  return Math.max(1, giorni);
}

export function divisioneDi(lezione, dati) {
  // La mensa è sempre un'ora al giorno.
  if (diMensa(dati, lezione)) return Array(lezione.ore).fill(1);
  if (lezione.divisione) return leggiDivisione(lezione.divisione);
  return divisioneAutomatica(lezione.ore, giorniUtili(dati, lezione));
}

export const formattaDivisione = (parti) => parti.join("+");

// ---------------------------------------------------------------------------
// Conti per classi e docenti

export function oreDiClasse(dati, nome) {
  return dati.lezioni.filter((l) => l.classi.includes(nome)).reduce((s, l) => s + l.ore, 0);
}

export function oreDiDocente(dati, nome) {
  return dati.lezioni.filter((l) => l.docenti.includes(nome)).reduce((s, l) => s + l.ore, 0);
}

export function oreDiSpazio(dati, nome) {
  return dati.lezioni.filter((l) => l.spazio === nome).reduce((s, l) => s + l.ore, 0);
}

// Le ore di lezione che uno spazio può ospitare in una settimana: le ore in cui è
// aperto, per il numero di classi che ci stanno insieme.
export function postiSpazio(dati, spazio) {
  const imp = dati.impostazioni;
  return (slotSettimana(imp).length - chiuseValide(imp, spazio.chiuse).length) * spazio.posti;
}

// Per FET ogni posto è un'aula: una palestra per due classi diventa due aule.
export function auleDi(spazio) {
  if (spazio.posti === 1) return [spazio.nome];
  return Array.from({ length: spazio.posti }, (_, k) => `${spazio.nome} (${k + 1})`);
}

// Il tempo prolungato vale solo se la scuola lo ha.
export const aTempoProlungato = (dati, classe) => dati.impostazioni.prolungato && classe.prolungato;

// I pomeriggi in cui la classe non ha lezione: tutti per il tempo normale, quelli
// senza rientro per il tempo prolungato. Non si segnano a mano: li ricava la pagina.
export function pomeriggiChiusi(dati, classe) {
  const imp = dati.impostazioni;
  if (!imp.prolungato) return [];
  const rientri = aTempoProlungato(dati, classe) ? classe.rientri : [];
  return imp.giorni.filter((g) => !rientri.includes(g))
    .flatMap((g) => slotDelGiorno(g, oreGiorno(imp)).slice(imp.ore));
}

// Tutte le caselle in cui la classe non ha lezione: quelle segnate a mano e i pomeriggi.
export function chiuseClasse(dati, classe) {
  const imp = dati.impostazioni;
  const chiuse = new Set([...chiuseValide(imp, classe.chiuse), ...pomeriggiChiusi(dati, classe)]);
  return slotSettimana(imp).filter((s) => chiuse.has(s));
}

export function postiClasse(dati, classe) {
  return slotSettimana(dati.impostazioni).length - chiuseClasse(dati, classe).length;
}

// Le classi a prolungato che hanno i rientri «della scuola» li seguono quando la
// scuola li cambia; quelle con giorni propri li tengono.
export function cambiaRientriScuola(dati, nuovi) {
  const vecchi = dati.impostazioni.giorniRientro;
  const uguali = (a, b) => a.length === b.length && a.every((g) => b.includes(g));
  nuovi = GIORNI.filter((g) => nuovi.includes(g));
  for (const c of dati.classi) if (c.prolungato && uguali(c.rientri, vecchi)) c.rientri = [...nuovi];
  dati.impostazioni.giorniRientro = nuovi;
}

// Passa una classe al tempo prolungato (con i rientri della scuola) o al normale.
export function cambiaTempo(dati, classe, prolungato) {
  classe.prolungato = prolungato;
  if (prolungato && !classe.rientri.length) classe.rientri = [...dati.impostazioni.giorniRientro];
}

// Le ore in cui un docente può insegnare, tenendo conto delle indisponibilità
// e del giorno libero (se è un giorno preciso; se è "uno qualsiasi" toglie il giorno
// in cui è disponibile più a lungo, cioè il caso più favorevole).
export function postiDocente(dati, docente) {
  const imp = dati.impostazioni;
  const chiuse = new Set(chiuseValide(imp, docente.chiuse));
  const perGiorno = imp.giorni.map((g) => ({
    giorno: g,
    ore: slotDelGiorno(g, oreGiorno(imp)).filter((s) => !chiuse.has(s)).length,
  }));
  const libero = giornoLiberoDi(dati, docente);
  let giorni = perGiorno;
  if (GIORNI.includes(libero)) giorni = perGiorno.filter((x) => x.giorno !== libero);
  else if (libero === "uno") {
    const piuLungo = Math.max(...perGiorno.map((x) => x.ore));
    const k = perGiorno.findIndex((x) => x.ore === piuLungo);
    giorni = perGiorno.filter((_, i) => i !== k);
  }
  const maxGiorno = dati.regole.oreGiornoDocenti.attiva ? dati.regole.oreGiornoDocenti.max : oreGiorno(imp);
  return {
    ore: giorni.reduce((s, x) => s + x.ore, 0),
    conTetto: giorni.reduce((s, x) => s + Math.min(x.ore, maxGiorno), 0),
    giorni: giorni.filter((x) => x.ore > 0).length,
  };
}

// ---------------------------------------------------------------------------
// Modifiche che toccano più elenchi

// Cambia il nome di una classe o di un docente anche nelle lezioni.
const UNO = { classi: "una classe", docenti: "un docente", spazi: "uno spazio" };
const lunghezza = (tipo) => (tipo === "classi" ? 20 : 40);

// Cambia il nome di una classe, di un docente o di uno spazio anche nelle lezioni.
export function rinomina(dati, tipo, vecchio, nuovo) {
  nuovo = testo(nuovo, lunghezza(tipo));
  if (!nuovo || nuovo === vecchio) return false;
  if (dati[tipo].some((x) => x.nome.toLowerCase() === nuovo.toLowerCase())) {
    throw new Error(`Esiste già ${UNO[tipo]} con il nome «${nuovo}».`);
  }
  dati[tipo].find((x) => x.nome === vecchio).nome = nuovo;
  for (const l of dati.lezioni) {
    if (tipo === "spazi") { if (l.spazio === vecchio) l.spazio = nuovo; } else l[tipo] = l[tipo].map((x) => (x === vecchio ? nuovo : x));
  }
  return true;
}

// Toglie una classe, un docente o uno spazio. Le lezioni rimaste senza classi
// spariscono; quelle rimaste senza docenti restano, e i controlli lo segnalano;
// quelle nello spazio tolto restano, senza spazio.
export function elimina(dati, tipo, nome) {
  dati[tipo] = dati[tipo].filter((x) => x.nome !== nome);
  for (const l of dati.lezioni) {
    if (tipo === "spazi") { if (l.spazio === nome) l.spazio = ""; } else l[tipo] = l[tipo].filter((x) => x !== nome);
  }
  dati.lezioni = dati.lezioni.filter((l) => l.classi.length);
}

const NUOVO = {
  classi: (nome, dati, { prolungato = false } = {}) => ({
    nome, chiuse: [], prolungato, rientri: prolungato ? [...dati.impostazioni.giorniRientro] : [],
  }),
  docenti: (nome, dati, { oreServizio = ORE_CATTEDRA } = {}) => ({
    nome, giornoLibero: "", chiuse: [], oreServizio: intero(oreServizio, 0, MAX_SERVIZIO, ORE_CATTEDRA),
  }),
  spazi: (nome) => ({ nome, posti: 1, chiuse: [] }),
};

// Aggiunge nomi da un testo incollato: uno per riga, oppure separati da virgole.
// Restituisce quanti sono stati aggiunti; i doppioni si saltano.
export function aggiungiNomi(dati, tipo, t, opzioni = {}) {
  const presenti = new Set(dati[tipo].map((x) => x.nome.toLowerCase()));
  let aggiunti = 0;
  for (const grezzo of String(t).split(/[\n,;\t]+/)) {
    const nome = testo(grezzo, lunghezza(tipo));
    if (!nome || presenti.has(nome.toLowerCase())) continue;
    presenti.add(nome.toLowerCase());
    dati[tipo].push(NUOVO[tipo](nome, dati, opzioni));
    aggiunti++;
  }
  return aggiunti;
}

// Aggiunge una cattedra: una lezione per classe, oppure una sola lezione con
// tutte le classi insieme (classi aperte, attività comuni).
export function aggiungiCattedra(dati, { materia, docenti, classi, ore, divisione = "", insieme = false, spazio = "", giorni = [] }) {
  materia = testo(materia, 40);
  spazio = testo(spazio, 40);
  if (spazio && !dati.spazi.some((s) => s.nome === spazio)) throw new Error(`Lo spazio «${spazio}» non c'è.`);
  docenti = [...new Set(elenco(docenti).map((x) => testo(x, 40)).filter(Boolean))];
  classi = [...new Set(elenco(classi).map((x) => testo(x, 20)).filter(Boolean))];
  ore = intero(ore, 1, 40, 0);
  divisione = testo(divisione, 30);
  if (!materia) throw new Error("Scrivi la materia.");
  // Solo la mensa può restare senza docente: la coprirà chi ha ore da recuperare.
  if (!docenti.length && !diMensa(dati, { materia, classi })) throw new Error("Scegli almeno un docente.");
  if (!classi.length) throw new Error("Scegli almeno una classe.");
  if (!ore) throw new Error("Le ore a settimana devono essere un numero da 1 a 40.");
  if (divisione) {
    const parti = leggiDivisione(divisione);
    if (!parti) throw new Error("La divisione si scrive con numeri e +, per esempio 2+2+1+1.");
    if (parti.reduce((a, b) => a + b, 0) !== ore) {
      throw new Error(`La divisione ${formattaDivisione(parti)} fa ${parti.reduce((a, b) => a + b, 0)} ore, non ${ore}.`);
    }
    divisione = formattaDivisione(parti);
  }
  giorni = GIORNI.filter((g) => elenco(giorni).includes(g));
  const nuove = insieme
    ? [{ materia, docenti, classi, ore, divisione, spazio, giorni }]
    : classi.map((c) => ({ materia, docenti: [...docenti], classi: [c], ore, divisione, spazio, giorni: [...giorni] }));
  dati.lezioni.push(...nuove);
  return nuove.length;
}

// ---------------------------------------------------------------------------
// Controlli prima dell'esportazione: ciò che FET non potrebbe mai risolvere,
// detto in italiano e con il nome di chi è coinvolto.

export function controlla(dati) {
  const imp = dati.impostazioni;
  const r = dati.regole;
  const errori = [];
  const avvisi = [];
  const nomiClassi = new Set(dati.classi.map((c) => c.nome));
  const nomiDocenti = new Set(dati.docenti.map((d) => d.nome));

  if (!dati.classi.length) errori.push("Non c'è nessuna classe.");
  if (!dati.docenti.length) errori.push("Non c'è nessun docente.");
  if (!dati.lezioni.length) errori.push("Non c'è nessuna lezione: aggiungi le cattedre.");

  const doppi = (lista) => lista.map((x) => x.nome.toLowerCase()).filter((n, i, a) => a.indexOf(n) !== i);
  for (const n of new Set(doppi(dati.classi))) errori.push(`Due classi si chiamano «${n}».`);
  for (const n of new Set(doppi(dati.docenti))) errori.push(`Due docenti si chiamano «${n}».`);
  for (const n of new Set(doppi(dati.spazi))) errori.push(`Due spazi si chiamano «${n}».`);
  const nomiSpazi = new Set(dati.spazi.map((s) => s.nome));
  for (const n of dati.classi.filter((c) => nomiDocenti.has(c.nome)).map((c) => c.nome)) {
    errori.push(`«${n}» è sia una classe sia un docente: per FET i nomi devono essere diversi.`);
  }

  dati.lezioni.forEach((l) => {
    const chi = `${l.materia} in ${l.classi.join(", ")}`;
    for (const c of l.classi) if (!nomiClassi.has(c)) errori.push(`${chi}: la classe ${c} non è nell'elenco.`);
    for (const d of l.docenti) if (!nomiDocenti.has(d)) errori.push(`${chi}: ${d} non è tra i docenti.`);
    if (l.spazio && !nomiSpazi.has(l.spazio)) errori.push(`${chi}: lo spazio ${l.spazio} non è nell'elenco.`);
    if (!l.docenti.length && !diMensa(dati, l)) avvisi.push(`${chi} non ha un docente: FET la colloca lo stesso, ma nessuno la copre.`);
    const parti = divisioneDi(l, dati);
    if (!parti) { errori.push(`${chi}: la divisione «${l.divisione}» non si capisce.`); return; }
    const somma = parti.reduce((a, b) => a + b, 0);
    if (somma !== l.ore) errori.push(`${chi}: la divisione ${formattaDivisione(parti)} fa ${somma} ore, non ${l.ore}.`);
    if (Math.max(...parti) > oreGiorno(imp)) errori.push(`${chi}: una lezione da ${Math.max(...parti)} ore non sta in una giornata di ${oreGiorno(imp)}.`);
    if (diMensa(dati, l)) {
      for (const nome of l.classi) {
        const c = dati.classi.find((x) => x.nome === nome);
        if (c && !aTempoProlungato(dati, c)) errori.push(`${chi}: ${nome} è a tempo normale e non ha la mensa.`);
      }
      // Le ore di mensa già stabilite: in un giorno di rientro, con il docente disponibile.
      const fissi = (l.giorni || []).filter((g) => imp.giorni.includes(g));
      if (fissi.length > l.ore) errori.push(`${chi}: ${fissi.length} giorni scelti ma ${l.ore} ${l.ore === 1 ? "ora" : "ore"} di mensa.`);
      const possibili = giorniMensa(dati, l);
      for (const g of fissi) {
        if (!possibili.includes(g)) { errori.push(`${chi}: ${NOMI_GIORNI[g].toLowerCase()} non è un giorno di rientro.`); continue; }
        const s = slot(g, oraMensa(imp));
        for (const nome of l.docenti) {
          const d = dati.docenti.find((x) => x.nome === nome);
          if (d && (chiuseValide(imp, d.chiuse).includes(s) || giornoLiberoDi(dati, d) === g)) {
            errori.push(`${chi}: ${nome} non è disponibile ${NOMI_GIORNI[g].toLowerCase()} all'ora di mensa.`);
          }
        }
      }
      return;
    }
    const giorni = giorniUtili(dati, l);
    if (r.giorniDiversi.attiva && parti.length > giorni) {
      const testo = `${chi}: ${parti.length} lezioni (${formattaDivisione(parti)}) in ${giorni} giorni: `
        + "almeno due cadranno nello stesso giorno.";
      if (r.giorniDiversi.obbligatoria) errori.push(`${testo} Unisci qualche ora o rendi la regola «se possibile».`);
      else avvisi.push(`${testo} Se non va bene, unisci qualche ora.`);
    }
  });

  for (const c of dati.classi) {
    const ore = oreDiClasse(dati, c.nome);
    const posti = postiClasse(dati, c);
    if (aTempoProlungato(dati, c) && !c.rientri.some((g) => imp.giorni.includes(g))) {
      avvisi.push(`${c.nome} è a tempo prolungato ma non ha giorni di rientro: scegli quali nella scheda Classi.`);
    }
    // Un'ora di mensa per ogni rientro: così ogni prima ora del pomeriggio è la mensa.
    if (aTempoProlungato(dati, c) && conMensa(imp)) {
      const rientri = c.rientri.filter((g) => imp.giorni.includes(g)).length;
      const mensa = dati.lezioni.filter((l) => diMensa(dati, l) && l.classi.includes(c.nome)).reduce((s, l) => s + l.ore, 0);
      if (mensa < rientri) {
        errori.push(`${c.nome}: ${rientri} rientri ma ${mensa} ore di mensa. Nella scheda Cattedre aggiungi la materia `
          + `«${MATERIA_MENSA}» con il docente che sorveglia, un'ora per ogni rientro.`);
      } else if (mensa > rientri) {
        errori.push(`${c.nome}: ${mensa} ore di mensa ma solo ${rientri} rientri: la mensa è una sola ora per rientro.`);
      }
      const fissati = dati.lezioni.filter((l) => diMensa(dati, l) && l.classi.includes(c.nome)).flatMap((l) => l.giorni || []);
      for (const g of new Set(fissati.filter((g, k) => fissati.indexOf(g) !== k))) {
        errori.push(`${c.nome}: due ore di mensa stabilite ${NOMI_GIORNI[g].toLowerCase()}.`);
      }
    }
    if (ore > posti) errori.push(`${c.nome}: ${ore} ore di lezione ma solo ${posti} ore di scuola nella settimana.`);
    else if (ore < posti) {
      avvisi.push(`${c.nome}: ${ore} ore di lezione su ${posti} ore di scuola. Senza ore buche, `
        + `${posti - ore === 1 ? "un'ora resterà libera" : `${posti - ore} ore resteranno libere`} in fondo a qualche giornata.`);
    }
  }

  for (const d of dati.docenti) {
    const ore = oreDiDocente(dati, d.nome);
    const posti = postiDocente(dati, d);
    if (!ore) { avvisi.push(`${d.nome} non ha lezioni.`); continue; }
    // Le ore di servizio: le lezioni assegnate dovrebbero arrivarci.
    if (d.oreServizio && ore < d.oreServizio) {
      const mancano = d.oreServizio - ore;
      avvisi.push(`${d.nome}: ${ore} ore di lezione su ${d.oreServizio} di servizio: `
        + `${mancano === 1 ? "manca un'ora" : `mancano ${mancano} ore`} (altre classi, mensa o ore a disposizione).`);
    } else if (d.oreServizio && ore > d.oreServizio) {
      avvisi.push(`${d.nome}: ${ore} ore di lezione ma ${d.oreServizio} di servizio: controlla le cattedre, `
        + "a meno che siano ore eccedenti.");
    }
    if (ore > posti.ore) {
      errori.push(`${d.nome}: ${ore} ore di lezione ma solo ${posti.ore} ore libere nella settimana`
        + `${giornoLiberoDi(dati, d) ? " (con il giorno libero)" : ""}.`);
    } else if (r.oreGiornoDocenti.attiva && ore > posti.conTetto) {
      errori.push(`${d.nome}: ${ore} ore non stanno in ${posti.giorni} giorni con al massimo ${r.oreGiornoDocenti.max} ore al giorno.`);
    }
  }

  for (const s of dati.spazi) {
    const ore = oreDiSpazio(dati, s.nome);
    const posti = postiSpazio(dati, s);
    if (!ore) avvisi.push(`${s.nome}: nessuna lezione lo usa.`);
    else if (ore > posti) {
      errori.push(`${s.nome}: servono ${ore} ore ma è disponibile per ${posti}`
        + `${s.posti > 1 ? ` (${s.posti} classi alla volta)` : ""}.`);
    }
  }

  return { errori: [...new Set(errori)], avvisi: [...new Set(avvisi)] };
}

// ---------------------------------------------------------------------------
// Il file per FET

const xml = (v) => String(v).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
})[c]);

const tag = (nome, valore, rientro = "\t") => `${rientro}<${nome}>${xml(valore)}</${nome}>`;

function blocco(nome, righe) {
  return [`<${nome}>`, ...righe, `</${nome}>`].join("\n");
}

function vincolo(nome, peso, righe) {
  return blocco(nome, [
    tag("Weight_Percentage", peso),
    ...righe,
    tag("Active", "true"),
    tag("Comments", ""),
  ]);
}

function caselleNonDisponibili(imp, chiuse) {
  const righe = [tag("Number_of_Not_Available_Times", chiuse.length)];
  for (const s of chiuse) {
    const [g, o] = s.split("-");
    righe.push("\t<Not_Available_Time>", tag("Day", NOMI_GIORNI[g], "\t\t"),
      tag("Hour", nomeOra(Number(o)), "\t\t"), "\t</Not_Available_Time>");
  }
  return righe;
}

// Le lezioni divise nelle singole attività di FET, con i loro numeri.
export function attivita(dati) {
  const imp = dati.impostazioni;
  const gruppi = [];
  let id = 1;
  for (const l of dati.lezioni) {
    const parti = divisioneDi(l, dati) || [l.ore];
    const ids = parti.map(() => id++);
    gruppi.push({ lezione: l, parti, ids });
  }
  return gruppi;
}

export function generaFet(dati) {
  const imp = dati.impostazioni;
  const r = dati.regole;
  const peso = (obbligatoria) => (obbligatoria ? PESO_OBBLIGATORIO : PESO_PREFERITO);
  const materie = [...new Set(dati.lezioni.map((l) => l.materia))].sort((a, b) => a.localeCompare(b, "it"));
  const gruppi = attivita(dati);
  const parti = [];

  parti.push('<?xml version="1.0" encoding="UTF-8"?>', "", `<fet version="${VERSIONE_FET}">`, "",
    "<Mode>Official</Mode>", "",
    `<Institution_Name>${xml(imp.scuola || "Scuola")}</Institution_Name>`, "",
    `<Comments>${xml("Preparato con Eureka! School Tool - Orario")}</Comments>`, "");

  parti.push(blocco("Days_List", [
    `<Number_of_Days>${imp.giorni.length}</Number_of_Days>`,
    ...imp.giorni.flatMap((g) => ["<Day>", tag("Name", NOMI_GIORNI[g]), "</Day>"]),
  ]), "");
  parti.push(blocco("Hours_List", [
    `<Number_of_Hours>${oreGiorno(imp)}</Number_of_Hours>`,
    ...Array.from({ length: oreGiorno(imp) }, (_, k) => ["<Hour>", tag("Name", nomeOra(k + 1)), "</Hour>"]).flat(),
  ]), "");

  parti.push(blocco("Subjects_List", materie.flatMap((m) => ["<Subject>", tag("Name", m), tag("Comments", ""), "</Subject>"])), "");
  parti.push("<Activity_Tags_List>\n</Activity_Tags_List>", "");

  parti.push(blocco("Teachers_List", dati.docenti.flatMap((d) => [
    "<Teacher>", tag("Name", d.nome), tag("Target_Number_of_Hours", 0),
    "\t<Qualified_Subjects>\n\t</Qualified_Subjects>", tag("Comments", ""), "</Teacher>",
  ])), "");

  // Ogni classe è un "anno" di FET senza gruppi: la classe intera segue ogni lezione.
  parti.push(blocco("Students_List", dati.classi.flatMap((c) => [
    "<Year>", tag("Name", c.nome), tag("Number_of_Students", 0), tag("Comments", ""),
    tag("Number_of_Categories", 0), tag("Separator", " "), "</Year>",
  ])), "");

  const righeAttivita = [];
  for (const { lezione: l, parti: p, ids } of gruppi) {
    const totale = p.reduce((a, b) => a + b, 0);
    p.forEach((durata, k) => {
      righeAttivita.push("<Activity>",
        ...l.docenti.map((d) => tag("Teacher", d)),
        tag("Subject", l.materia),
        ...l.classi.map((c) => tag("Students", c)),
        tag("Duration", durata), tag("Total_Duration", totale), tag("Id", ids[k]),
        tag("Activity_Group_Id", ids.length > 1 ? ids[0] : 0),
        tag("Active", "true"), tag("Comments", ""), "</Activity>");
    });
  }
  parti.push(blocco("Activities_List", righeAttivita), "");
  parti.push("<Buildings_List>\n</Buildings_List>", "");
  parti.push(blocco("Rooms_List", dati.spazi.flatMap((s) => auleDi(s).flatMap((aula) => [
    "<Room>", tag("Name", aula), tag("Building", ""), tag("Capacity", 30000), tag("Virtual", "false"),
    tag("Comments", ""), "</Room>",
  ]))), "");

  // Vincoli di tempo
  const tempo = [vincolo("ConstraintBasicCompulsoryTime", 100, [])];
  // Le classi: niente ore buche, si entra alla prima ora.
  tempo.push(vincolo("ConstraintStudentsMaxGapsPerWeek", 100, [tag("Max_Gaps", 0)]));
  tempo.push(vincolo("ConstraintStudentsEarlyMaxBeginningsAtSecondHour", 100, [tag("Max_Beginnings_At_Second_Hour", 0)]));
  for (const c of dati.classi) {
    const chiuse = chiuseClasse(dati, c);
    if (chiuse.length) tempo.push(vincolo("ConstraintStudentsSetNotAvailableTimes", 100, [tag("Students", c.nome), ...caselleNonDisponibili(imp, chiuse)]));
  }
  for (const d of dati.docenti) {
    let chiuse = chiuseValide(imp, d.chiuse);
    // Il giorno libero su un giorno preciso è un giorno intero di indisponibilità:
    // per FET le indisponibilità sono sempre obbligatorie.
    const libero = giornoLiberoDi(dati, d);
    if (GIORNI.includes(libero)) {
      chiuse = [...new Set([...chiuse, ...slotDelGiorno(libero, oreGiorno(imp))])];
      chiuse = slotSettimana(imp).filter((s) => chiuse.includes(s));
    }
    if (chiuse.length) tempo.push(vincolo("ConstraintTeacherNotAvailableTimes", 100, [tag("Teacher", d.nome), ...caselleNonDisponibili(imp, chiuse)]));
    if (libero === "uno") {
      // FET accetta questo vincolo solo come obbligatorio.
      tempo.push(vincolo("ConstraintTeacherMaxDaysPerWeek", PESO_OBBLIGATORIO,
        [tag("Teacher_Name", d.nome), tag("Max_Days_Per_Week", imp.giorni.length - 1)]));
    }
  }
  if (r.bucheDocenti.attiva) {
    tempo.push(vincolo("ConstraintTeachersMaxGapsPerWeek", PESO_OBBLIGATORIO, [tag("Max_Gaps", r.bucheDocenti.max)]));
  }
  if (r.oreGiornoDocenti.attiva) {
    tempo.push(vincolo("ConstraintTeachersMaxHoursDaily", PESO_OBBLIGATORIO, [tag("Maximum_Hours_Daily", r.oreGiornoDocenti.max)]));
  }
  // La mensa cade alla prima ora del pomeriggio, in un giorno di rientro delle sue classi.
  for (const { lezione: l, ids } of gruppi) {
    if (!diMensa(dati, l)) continue;
    const perOra = giorniOreMensa(dati, l);
    for (const [k, id] of ids.entries()) {
      const giorni = perOra[k];
      tempo.push(vincolo("ConstraintActivityPreferredStartingTimes", 100, [
        tag("Activity_Id", id), tag("Number_of_Preferred_Starting_Times", giorni.length),
        ...giorni.flatMap((g) => ["\t<Preferred_Starting_Time>", tag("Preferred_Starting_Day", NOMI_GIORNI[g], "\t\t"),
          tag("Preferred_Starting_Hour", nomeOra(oraMensa(imp)), "\t\t"), "\t</Preferred_Starting_Time>"]),
      ]));
    }
  }
  if (r.giorniDiversi.attiva) {
    for (const { lezione: l, ids } of gruppi) {
      if (ids.length < 2 || diMensa(dati, l)) continue;
      tempo.push(vincolo("ConstraintMinDaysBetweenActivities", peso(r.giorniDiversi.obbligatoria), [
        tag("Consecutive_If_Same_Day", "true"), tag("Number_of_Activities", ids.length),
        ...ids.map((x) => tag("Activity_Id", x)), tag("MinDays", 1),
      ]));
    }
  }
  parti.push(blocco("Time_Constraints_List", tempo), "");
  // Vincoli di spazio: le lezioni con uno spazio vanno in una delle sue aule; le
  // altre si fanno nell'aula della classe e FET non se ne occupa.
  const spazio = [vincolo("ConstraintBasicCompulsorySpace", 100, [])];
  for (const s of dati.spazi) {
    const chiuse = chiuseValide(imp, s.chiuse);
    if (!chiuse.length) continue;
    for (const aula of auleDi(s)) {
      spazio.push(vincolo("ConstraintRoomNotAvailableTimes", 100, [tag("Room", aula), ...caselleNonDisponibili(imp, chiuse)]));
    }
  }
  for (const { lezione: l, ids } of gruppi) {
    const s = dati.spazi.find((x) => x.nome === l.spazio);
    if (!s) continue;
    const aule = auleDi(s);
    for (const id of ids) {
      spazio.push(vincolo("ConstraintActivityPreferredRooms", 100, [
        tag("Activity_Id", id), tag("Number_of_Preferred_Rooms", aule.length),
        ...aule.map((a) => tag("Preferred_Room", a)),
      ]));
    }
  }
  parti.push(blocco("Space_Constraints_List", spazio), "");
  parti.push("</fet>", "");
  return parti.join("\n");
}

export function nomeFileFet(dati) {
  const base = (dati.impostazioni.scuola || "orario").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "orario";
  return `${base}.fet`;
}

// Numeri per il riepilogo in alto.
export function riepilogo(dati) {
  const gruppi = attivita(dati);
  return {
    classi: dati.classi.length,
    docenti: dati.docenti.length,
    lezioni: dati.lezioni.length,
    ore: dati.lezioni.reduce((s, l) => s + l.ore, 0),
    attivita: gruppi.reduce((s, g) => s + g.ids.length, 0),
    spazi: dati.spazi.length,
  };
}
