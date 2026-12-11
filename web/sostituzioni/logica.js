// Logica delle sostituzioni: nessun accesso alla pagina, solo dati in ingresso e in
// uscita. Così si può provare con Node (tests/sostituzioni/) e riusare l'algoritmo
// quando arriverà l'importazione da Excel.
//
// Modello dei dati (salvato nel browser e nel file di backup):
//
//   {
//     versione: 1,
//     impostazioni: { giorni, oreGiorno, tettoGiornaliero, oraDopo, criteri, stampaAssente },
//     docenti: [{ id, nome, disciplina, sostegno, eccedenti, residui,
//                 orario: { lun: ["2B", "", "D", ...], ... } }],
//     storico: [{ data, ora, classe, assente, nomeAssente, sostituto,
//                 nomeSostituto, tipo }],
//     giornata: { data, assenze: [{ docente, ore }], classiAssenti, sostegnoLiberi, scelte },
//     ultimoBackup: "2026-12-11" | null
//   }
//
// Una cella dell'orario è "" (libero), "D" (a disposizione) oppure il nome della
// classe. Per un docente di sostegno la classe indica la classe in cui fa sostegno.

export const VERSIONE = 1;

export const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab"];

export const NOMI_GIORNI = {
  lun: "Lunedì", mar: "Martedì", mer: "Mercoledì",
  gio: "Giovedì", ven: "Venerdì", sab: "Sabato",
};

// Criteri di ordinamento dei candidati. L'ordine in cui compaiono in
// impostazioni.criteri è l'ordine di priorità: si confronta il primo, a parità
// il secondo, e così via. Ogni chiave è "più piccola = più indicato".
export const CRITERI = {
  disposizione: {
    etichetta: "A disposizione in quell'ora",
    chiave: (c) => (c.tipo === "disposizione" ? 0 : 1),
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
    // Chi ha appena finito le sue ore può fermarsi un'ora in più per recuperare.
    // Entrare un'ora prima invece non si propone: andrebbe chiesto il giorno prima.
    oraDopo: true,
    criteri: ["disposizione", "residui", "classe", "disciplina", "equita"],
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
  imp.oraDopo = Boolean(imp.oraDopo);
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

    // In quell'ora il docente è libero ed è a scuola?
    const v = cella(c, giorno, ora);
    let disposizione = false;
    let nota = "";
    if (v === "D") {
      disposizione = true;
    } else if (v && stato.classiAssenti.has(v)) {
      disposizione = true;
      nota = `la sua classe ${v} è fuori sede`;
    } else if (v && c.sostegno && stato.sostegnoLiberi.has(c.id)) {
      nota = "alunno seguito assente";
    } else if (v) {
      continue; // ha lezione
    } else {
      const prima = [], dopo = [];
      for (let k = 1; k <= imp.oreGiorno; k++) {
        if (k === ora || !cella(c, giorno, k) || stato.assenteAllOra(c.id, k)) continue;
        (k < ora ? prima : dopo).push(k);
      }
      if (prima.length && dopo.length) nota = "ora buca";
      else if (imp.oraDopo && prima.includes(ora - 1) && !dopo.length) nota = "si ferma un'ora in più";
      else continue; // in quell'ora non è a scuola
    }

    // Chi è tenuto a sostituire, e a che titolo.
    const residui = stato.residui.get(c.id) || 0;
    let tipo;
    if (c.sostegno) {
      // Il sostegno si propone solo per recuperare ore, mai a disposizione.
      if (residui <= 0) continue;
      tipo = "recupero";
    } else if (disposizione) {
      tipo = "disposizione";
    } else if (residui > 0) {
      tipo = "recupero";
    } else if (c.eccedenti) {
      tipo = "eccedente";
    } else {
      continue; // libero ma senza obblighi
    }

    const info = {
      id: c.id, nome: c.nome, tipo, nota, residui,
      stessaClasse: insegnaIn(c, classe),
      stessaDisciplina: stessoTesto(c.disciplina, assente.disciplina),
      sostituzioniMese: stato.nelMese.get(c.id) || 0,
    };
    info.motivo = motivo(info, classe);
    elenco.push(info);
  }

  const criteri = imp.criteri.map((k) => CRITERI[k].chiave);
  elenco.sort((a, b) => {
    for (const chiave of criteri) {
      const d = chiave(a) - chiave(b);
      if (d) return d;
    }
    return confrontaTesto(a.nome, b.nome);
  });
  return elenco;
}

function motivo(c, classe) {
  const parti = [];
  if (c.tipo === "disposizione") parti.push("a disposizione");
  if (c.tipo === "eccedente") parti.push("ore eccedenti");
  if (c.residui > 0) parti.push(c.residui === 1 ? "1 ora da recuperare" : `${c.residui} ore da recuperare`);
  if (c.nota) parti.push(c.nota);
  if (c.stessaClasse) parti.push(`insegna in ${classe}`);
  else if (c.stessaDisciplina) parti.push("stessa disciplina");
  parti.push(c.sostituzioniMese === 1 ? "1 sostituzione nel mese" : `${c.sostituzioniMese} sostituzioni nel mese`);
  return parti.join(", ");
}

// ---------------------------------------------------------------------------
// Conferma e annullamento

// Registra nello storico le ore con un sostituto scelto e scala le ore da
// recuperare. Restituisce nuovi dati, senza modificare quelli ricevuti.
export function conferma(dati, giornata, risultato) {
  const nuovi = structuredClone(dati);
  const perId = new Map(nuovi.docenti.map((d) => [d.id, d]));
  let registrate = 0;
  for (const o of risultato.ore) {
    if (o.confermata || !o.scelto) continue;
    nuovi.storico.push({
      data: giornata.data, ora: o.ora, classe: o.classe,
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

// Toglie dallo storico le sostituzioni di una data e restituisce le ore di
// recupero a chi le aveva fatte.
export function annullaGiornata(dati, data) {
  const nuovi = structuredClone(dati);
  const perId = new Map(nuovi.docenti.map((d) => [d.id, d]));
  const tolte = nuovi.storico.filter((s) => s.data === data);
  for (const s of tolte) {
    const d = perId.get(s.sostituto);
    if (s.tipo === "recupero" && d) d.residui += 1;
  }
  nuovi.storico = nuovi.storico.filter((s) => s.data !== data);
  return { dati: nuovi, tolte: tolte.length };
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
