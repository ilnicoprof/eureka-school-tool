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
//     giornata: { data, assenze: [{ docente, ore }], classiAssenti, sostegnoLiberi, scelte },
//     ultimoBackup: "2026-12-11" | null
//   }
//
// storico registra le sostituzioni fatte; movimenti le ore da recuperare aggiunte
// (permessi brevi) o corrette a mano. Insieme spiegano ogni ora del saldo
// (docente.residui). "n" è un numero progressivo che dà l'ordine di registrazione.
//
// Una cella dell'orario è "" (libero), "D" (a disposizione) oppure il nome della
// classe. Per un docente di sostegno la classe indica la classe in cui fa sostegno.

export const VERSIONE = 2;

export const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab"];

export const NOMI_GIORNI = {
  lun: "Lunedì", mar: "Martedì", mer: "Mercoledì",
  gio: "Giovedì", ven: "Venerdì", sab: "Sabato",
};

// Criteri di ordinamento dei candidati. L'ordine in cui compaiono in
// impostazioni.criteri è l'ordine di priorità: si confronta il primo, a parità
// il secondo, e così via. Ogni chiave è "più piccola = più indicato".
export const CRITERI = {
  presenza: {
    etichetta: "Già a scuola (ora buca) prima di chi si ferma o deve entrare prima",
    chiave: (c) => ({ scuola: 0, dopo: 1, prima: 2 })[c.presenza],
  },
  disposizione: {
    etichetta: "A disposizione in quell'ora",
    chiave: (c) => (c.disposizione ? 0 : 1),
  },
  residui: {
    etichetta: "Ha ore da recuperare (prima chi ne ha di più)",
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
  disposizione: "a disposizione",
  recupero: "recupero ore",
  eccedente: "ora eccedente",
};

export function impostazioniPredefinite() {
  return {
    giorni: ["lun", "mar", "mer", "gio", "ven"],
    oreGiorno: 6,
    // Massimo di sostituzioni per docente nella stessa giornata (0 = nessun limite).
    tettoGiornaliero: 2,
    // Chi può essere proposto: basta uno dei titoli attivi.
    ammessi: {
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
    criteri: ["residui", "presenza", "disposizione", "classe", "disciplina", "equita"],
    // Nel foglio da affiggere si indica anche chi è assente? Di norma no.
    stampaAssente: false,
  };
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
  return { data, assenze: [], classiAssenti: [], sostegnoLiberi: [], scelte: {} };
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
  for (const g of GIORNI) orario[g] = Array(dati.impostazioni.oreGiorno).fill("");
  return {
    id, nome: nome.trim(), disciplina: "", sostegno: false, eccedenti: false,
    residui: 0, orario,
  };
}

// Legge un elenco di docenti incollato (anche da una colonna di Excel) o da un
// file CSV/testo: una riga per docente, con colonne facoltative separate da
// tabulazione, punto e virgola o virgola:
//
//   nome ; disciplina ; ore da recuperare
//
// Una prima riga di intestazione ("Docente", "Nome", ...) viene saltata.
// Se la disciplina contiene "sostegno" il docente è segnato come di sostegno.
export function interpretaElenco(testo) {
  const righe = String(testo || "").replace(/^\ufeff/, "").split(/\r?\n/)
    .map((r) => r.trim()).filter(Boolean);
  if (!righe.length) return [];
  const separatore = ["\t", ";", ","].find((sep) => righe.some((r) => r.includes(sep)));
  const colonne = (r) => (separatore ? r.split(separatore) : [r])
    .map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim());
  if (/^(docente|docenti|nome|nominativo|cognome)\b/i.test(colonne(righe[0])[0])) righe.shift();

  const docenti = [];
  for (const r of righe) {
    const [nome, disciplina = "", ore = ""] = colonne(r);
    if (!nome) continue;
    docenti.push({
      nome, disciplina,
      residui: Math.max(0, Math.round(Number(String(ore).replace(",", ".")) || 0)),
      sostegno: /sostegno/i.test(disciplina),
    });
  }
  return docenti;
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
      nuovi = registraMovimento(nuovi, { docente: d.id, ore: voce.residui, data, causale }).dati;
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
  const vecchie = grezzi.impostazioni || {};
  imp.ammessi = { ...base.impostazioni.ammessi, ...(vecchie.ammessi || {}) };
  imp.presenza = { ...base.impostazioni.presenza, ...(vecchie.presenza || {}) };
  if (!vecchie.ammessi && "oraDopo" in vecchie) {
    // Dati della prima versione: valevano tutti e tre i titoli e l'ora dopo era un'opzione.
    imp.ammessi = { residui: true, disposizione: true, eccedenti: true };
    imp.presenza.dopo = Boolean(vecchie.oraDopo);
    if (!imp.criteri.includes("presenza")) imp.criteri.unshift("presenza");
  }
  delete imp.oraDopo;
  for (const k of Object.keys(imp.ammessi)) imp.ammessi[k] = Boolean(imp.ammessi[k]);
  for (const k of Object.keys(imp.presenza)) imp.presenza[k] = Boolean(imp.presenza[k]);
  if (!["mai", "residui", "come-altri"].includes(imp.sostegno)) imp.sostegno = "residui";
  imp.stampaAssente = Boolean(imp.stampaAssente);
  imp.criteri = (imp.criteri || []).filter((c, i, a) => c in CRITERI && a.indexOf(c) === i);

  const docenti = grezzi.docenti.map((d, i) => {
    const orario = {};
    for (const g of GIORNI) {
      const ore = Array.isArray(d.orario?.[g]) ? d.orario[g] : [];
      orario[g] = Array.from({ length: imp.oreGiorno }, (_, k) => normalizzaCella(ore[k]));
    }
    return {
      id: String(d.id || "d" + (i + 1)),
      nome: String(d.nome || "").trim() || "Docente " + (i + 1),
      disciplina: String(d.disciplina || "").trim(),
      sostegno: Boolean(d.sostegno),
      eccedenti: Boolean(d.eccedenti),
      residui: Math.max(0, Math.round(Number(d.residui) || 0)),
      orario,
    };
  });

  const giornata = { ...giornataVuota(oggi()), ...(grezzi.giornata || {}) };
  return {
    versione: VERSIONE,
    impostazioni: imp,
    docenti,
    storico: Array.isArray(grezzi.storico) ? grezzi.storico : [],
    movimenti: Array.isArray(grezzi.movimenti) ? grezzi.movimenti : [],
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
  const classiAssenti = new Set((giornata.classiAssenti || []).map(normalizzaClasse));
  const sostegnoLiberi = new Set(giornata.sostegnoLiberi || []);

  const assenze = new Map();
  for (const a of giornata.assenze || []) {
    if (perId.has(a.docente)) assenze.set(a.docente, a.ore && a.ore.length ? new Set(a.ore) : null);
  }
  const assenteAllOra = (id, ora) => assenze.has(id) && (assenze.get(id) === null || assenze.get(id).has(ora));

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
  for (const [id] of assenze) {
    const d = perId.get(id);
    if (d.sostegno) continue;
    for (let ora = 1; ora <= imp.oreGiorno; ora++) {
      const v = cella(d, giorno, ora);
      if (!v || v === "D" || !assenteAllOra(id, ora)) continue;
      if (classiAssenti.has(v)) continue;
      scoperte.push({ ora, classe: v, assente: d });
    }
  }
  scoperte.sort((a, b) => a.ora - b.ora || confrontaTesto(a.classe, b.classe));

  const scelte = giornata.scelte || {};
  for (const s of scoperte) {
    const chiave = chiaveScoperta(s.ora, s.classe, s.assente.id);
    const voce = {
      chiave, ora: s.ora, classe: s.classe,
      assente: s.assente.id, nomeAssente: s.assente.nome,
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
      assenteAllOra, occupati, nelGiorno, nelMese, residui, classiAssenti, sostegnoLiberi,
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
            `${s.ora}ª ora, ${s.classe}: ${nome} non è più disponibile, ` +
            "ho riproposto la scelta automatica.");
        }
      }
    }
    voce.scelto = scelto;
    if (scelto) {
      occupati.add(`${scelto.id}|${s.ora}`);
      conta(nelGiorno, scelto.id);
      conta(nelMese, scelto.id);
      if (scelto.tipo === "recupero") residui.set(scelto.id, residui.get(scelto.id) - 1);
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
    if (imp.tettoGiornaliero > 0 && fatte >= imp.tettoGiornaliero) continue;

    // In quell'ora il docente è libero? E dove si trova?
    const v = cella(c, giorno, ora);
    let disposizione = false;
    let presenza = "scuola";
    let nota = "";
    if (v === "D") {
      disposizione = true;
    } else if (v && stato.classiAssenti.has(v)) {
      disposizione = true;
      nota = `la sua classe ${v} è fuori sede`;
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
    const residui = stato.residui.get(c.id) || 0;
    if (c.sostegno && imp.sostegno === "mai") continue;
    const ammessi = c.sostegno && imp.sostegno === "residui"
      ? { residui: true, disposizione: false, eccedenti: false }
      : imp.ammessi;
    let tipo;
    if (ammessi.disposizione && disposizione) tipo = "disposizione";
    else if (ammessi.residui && residui > 0) tipo = "recupero";
    else if (ammessi.eccedenti && c.eccedenti) tipo = "eccedente";
    else continue;

    const info = {
      id: c.id, nome: c.nome, tipo, nota, residui, presenza, disposizione,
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
  const criteri = [(c) => (c.presenza === "prima" ? 1 : 0), ...imp.criteri.map((k) => CRITERI[k].chiave)];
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
  if (c.residui > 0) aggiungi(c.residui === 1 ? "1 ora da recuperare" : `${c.residui} ore da recuperare`, "titolo");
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
    nuovi.storico.push({
      n: n++, data: giornata.data, ora: o.ora, classe: o.classe,
      assente: o.assente, nomeAssente: o.nomeAssente,
      sostituto: o.scelto.id, nomeSostituto: o.scelto.nome,
      tipo: o.scelto.tipo,
    });
    const d = perId.get(o.scelto.id);
    if (o.scelto.tipo === "recupero" && d) d.residui = Math.max(0, d.residui - 1);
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
    if (s.tipo === "recupero" && d) d.residui += 1;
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

// Aggiunge (ore > 0, es. un permesso breve) o toglie (ore < 0, una correzione)
// ore da recuperare a un docente, lasciando traccia nei movimenti. Il saldo non
// scende sotto zero: in quel caso si registra solo quanto davvero tolto.
export function registraMovimento(dati, { docente, ore, data, causale }) {
  const nuovi = structuredClone(dati);
  nuovi.movimenti ||= [];
  const d = nuovi.docenti.find((x) => x.id === docente);
  if (!d) throw new Error("Docente non trovato.");
  const effettive = Math.max(-d.residui, Math.round(Number(ore) || 0));
  if (effettive !== 0) {
    d.residui += effettive;
    nuovi.movimenti.push({
      n: prossimoNumero(nuovi), data, docente, nomeDocente: d.nome, ore: effettive,
      causale: String(causale || "").trim() || (effettive > 0 ? "ore da recuperare" : "correzione"),
    });
  }
  return { dati: nuovi, ore: effettive };
}

// Elimina un movimento registrato per errore e ne annulla l'effetto sul saldo.
export function eliminaMovimento(dati, n) {
  const nuovi = structuredClone(dati);
  const m = (nuovi.movimenti || []).find((x) => x.n === n);
  if (!m) return { dati: nuovi, eliminato: false };
  const d = nuovi.docenti.find((x) => x.id === m.docente);
  if (d) d.residui = Math.max(0, d.residui - m.ore);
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
    voci.push({ n: m.n, data: m.data, genere: "movimento", descrizione: m.causale, delta: m.ore });
  }
  const totali = { disposizione: 0, recupero: 0, eccedente: 0, sostituzioni: 0, aggiunte: 0 };
  for (const s of dati.storico) {
    if (s.sostituto !== id) continue;
    totali[s.tipo] = (totali[s.tipo] || 0) + 1;
    totali.sostituzioni++;
    voci.push({
      n: s.n, data: s.data, ora: s.ora, genere: "sostituzione", tipo: s.tipo,
      descrizione: `sostituzione ${s.ora}ª ora in ${s.classe} (per ${s.nomeAssente})`,
      delta: s.tipo === "recupero" ? -1 : 0,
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
      id: s.sostituto, nome: s.nomeSostituto, disposizione: 0, recupero: 0, eccedente: 0, totale: 0,
    };
    r[s.tipo] = (r[s.tipo] || 0) + 1;
    r.totale++;
    righe.set(s.sostituto, r);
  }
  return [...righe.values()].sort((a, b) => b.totale - a.totale || confrontaTesto(a.nome, b.nome));
}
