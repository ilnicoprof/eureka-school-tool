// Rilettura dell'orario calcolato da FET: tabellone dei docenti e orario delle
// classi, da vedere nella pagina e da scaricare in Excel. Nessuna interfaccia.
//
// Si legge il file «…_data_and_timetable.fet» che FET salva nella cartella dei
// risultati: contiene i dati e, per ogni attività, il giorno, l'ora e l'aula in
// cui è stata messa. Non serve altro, nemmeno i dati salvati nella pagina.

import { creaXlsx, colonna } from "../comune/xlsx.js?v=__VERSIONE__";

// ---------------------------------------------------------------------------
// Lettura dell'XML di FET (un formato semplice e regolare: bastano poche regole)

const ENTITA = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const testo = (v) => String(v).trim().replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (tutto, e) => {
  if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return ENTITA[e] ?? tutto;
});
// Il contenuto degli elementi <nome>…</nome> (non annidati tra loro).
const blocchi = (xml, nome) => [...xml.matchAll(new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`, "g"))].map((m) => m[1]);
const primo = (xml, nome) => { const b = blocchi(xml, nome); return b.length ? testo(b[0]) : ""; };
const tutti = (xml, nome) => blocchi(xml, nome).map(testo);
const sezione = (xml, nome) => blocchi(xml, nome)[0] || "";

export const MATERIA_MENSA = "Mensa";
const diMensa = (a) => a.materia.trim().toLowerCase() === MATERIA_MENSA.toLowerCase();

// Restituisce { scuola, giorni, ore, docenti, classi, attivita, avvisi }.
// Ogni attività: { id, docenti, materia, classi, durata, giorno, ora, aula } con
// giorno e ora come indici (null se FET non l'ha collocata).
export function leggiRisultato(contenuto) {
  const xml = String(contenuto).replace(/^﻿/, "");
  if (!/<fet[\s>]/.test(xml) || !xml.includes("<Activities_List>")) {
    throw new Error("Non sembra un file di FET: scegli il file che finisce con «_data_and_timetable.fet».");
  }
  const giorni = blocchi(sezione(xml, "Days_List"), "Day").map((d) => primo(d, "Name"));
  const ore = blocchi(sezione(xml, "Hours_List"), "Hour").map((h) => primo(h, "Name"));
  const docenti = blocchi(sezione(xml, "Teachers_List"), "Teacher").map((t) => primo(t, "Name")).filter(Boolean);
  const classi = blocchi(sezione(xml, "Students_List"), "Year").map((y) => primo(y, "Name")).filter(Boolean);
  const attivita = blocchi(sezione(xml, "Activities_List"), "Activity")
    .filter((a) => primo(a, "Active") !== "false")
    .map((a) => ({
      id: primo(a, "Id"),
      docenti: tutti(a, "Teacher"),
      materia: primo(a, "Subject"),
      classi: tutti(a, "Students"),
      durata: Math.max(1, Number(primo(a, "Duration")) || 1),
      giorno: null, ora: null, aula: "",
    }));
  const perId = new Map(attivita.map((a) => [a.id, a]));

  // L'orario: FET lo scrive come «ora d'inizio preferita» di ogni attività.
  let collocate = 0;
  for (const v of blocchi(sezione(xml, "Time_Constraints_List"), "ConstraintActivityPreferredStartingTime")) {
    if (primo(v, "Active") === "false") continue;
    const a = perId.get(primo(v, "Activity_Id"));
    const g = giorni.indexOf(primo(v, "Preferred_Day"));
    const o = ore.indexOf(primo(v, "Preferred_Hour"));
    if (!a || g < 0 || o < 0) continue;
    if (a.giorno === null) collocate++;
    Object.assign(a, { giorno: g, ora: o });
  }
  for (const v of blocchi(sezione(xml, "Space_Constraints_List"), "ConstraintActivityPreferredRoom")) {
    if (primo(v, "Active") === "false") continue;
    const a = perId.get(primo(v, "Activity_Id"));
    if (a) a.aula = primo(v, "Room");
  }
  if (!collocate) {
    throw new Error("Questo file non contiene un orario: forse è quello preparato per FET. Nella cartella dei "
      + "risultati di FET (Documenti/fet-results) scegli il file che finisce con «_data_and_timetable.fet».");
  }
  const avvisi = [];
  const mancanti = attivita.filter((a) => a.giorno === null);
  if (mancanti.length) {
    avvisi.push(`${mancanti.length === 1 ? "Un'attività non è collocata" : `${mancanti.length} attività non sono collocate`}`
      + ` (${[...new Set(mancanti.map((a) => `${a.materia} ${a.classi.join("+")}`))].slice(0, 5).join(", ")}…): `
      + "il tabellone le lascia fuori.");
  }
  return { scuola: testo(primo(xml, "Institution_Name")), giorni, ore, docenti, classi, attivita, avvisi };
}

// Le caselle (giorno, ora) occupate da un'attività: una per ogni ora della sua durata.
const caselle = (r, a) => (a.giorno === null ? []
  : Array.from({ length: a.durata }, (_, k) => [a.giorno, a.ora + k]).filter(([, o]) => o < r.ore.length));

// Una sigla breve per ogni aula condivisa (P = Palestra, AI = Aula di informatica),
// spiegata nella legenda. Le aule con più posti («Palestra (2)») sono lo stesso spazio.
const spazioDi = (aula) => aula.replace(/\s*\(\d+\)$/, "");
export function sigleSpazi(r) {
  const sigle = new Map();
  const usate = new Set();
  for (const nome of [...new Set(r.attivita.map((a) => spazioDi(a.aula)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "it"))) {
    const parole = nome.split(/\s+/).filter((p) => p.length > 2);
    let sigla = (parole.length ? parole : [nome]).map((p) => p[0].toUpperCase()).join("").slice(0, 3);
    for (let k = 2; usate.has(sigla); k++) sigla = `${sigla.replace(/\d+$/, "")}${k}`;
    usate.add(sigla);
    sigle.set(nome, sigla);
  }
  return sigle;
}

const ordinaNomi = (a, b) => a.localeCompare(b, "it");

// Il tabellone: una riga per docente, una colonna per ogni ora della settimana.
// Restituisce { giorni, ore, righe: [{ nome, caselle, ore, buche, daCoprire }], sigle, conCompresenza }.
// Ogni casella: { testo, tipo } con tipo "lezione", "mensa" o "" (libera).
export function tabelloneDocenti(r) {
  const sigle = sigleSpazi(r);
  const n = r.giorni.length * r.ore.length;
  const indice = (g, o) => g * r.ore.length + o;
  const etichetta = (a, conAltri) => {
    const classi = a.classi.join("+");
    if (diMensa(a)) return `Mensa ${classi}`;
    const spazio = a.aula ? ` ${sigle.get(spazioDi(a.aula))}` : "";
    return `${classi}${spazio}${conAltri ? " (c)" : ""}`;
  };
  const riga = (nome, attivita, daCoprire = false) => {
    const celle = Array.from({ length: n }, () => ({ testo: "", tipo: "" }));
    for (const a of attivita) {
      for (const [g, o] of caselle(r, a)) {
        const c = celle[indice(g, o)];
        const t = etichetta(a, !daCoprire && a.docenti.length > 1);
        c.testo = c.testo ? `${c.testo} / ${t}` : t;
        c.tipo = diMensa(a) ? "mensa" : "lezione";
      }
    }
    // Le ore buche: le ore libere tra la prima e l'ultima di ogni giorno.
    let buche = 0;
    for (let g = 0; g < r.giorni.length; g++) {
      const occupate = r.ore.map((_, o) => celle[indice(g, o)].tipo !== "").flatMap((x, o) => (x ? [o] : []));
      if (occupate.length) buche += occupate.at(-1) - occupate[0] + 1 - occupate.length;
    }
    return { nome, caselle: celle, ore: celle.filter((c) => c.tipo).length, buche, daCoprire };
  };
  const nomi = [...new Set([...r.docenti, ...r.attivita.flatMap((a) => a.docenti)])].sort(ordinaNomi);
  const righe = nomi.map((d) => riga(d, r.attivita.filter((a) => a.docenti.includes(d))));
  // Le ore senza docente (la mensa da coprire) in una riga a parte, in fondo.
  const senza = r.attivita.filter((a) => !a.docenti.length);
  if (senza.length) righe.push(riga("Da coprire", senza, true));
  return {
    giorni: r.giorni, ore: r.ore, righe, sigle,
    conCompresenza: r.attivita.some((a) => a.docenti.length > 1),
  };
}

// L'orario di ogni classe: per ogni ora e ogni giorno, materia, docenti e aula.
export function orariClassi(r) {
  const classi = [...new Set([...r.classi, ...r.attivita.flatMap((a) => a.classi)])];
  return classi.map((nome) => {
    const griglia = r.ore.map(() => r.giorni.map(() => []));
    for (const a of r.attivita.filter((x) => x.classi.includes(nome))) {
      for (const [g, o] of caselle(r, a)) griglia[o][g].push(a);
    }
    return {
      nome,
      griglia: griglia.map((riga) => riga.map((lista) => lista.map((a) => ({
        materia: a.materia,
        docenti: a.docenti,
        aula: a.aula ? spazioDi(a.aula) : "",
        daCoprire: !a.docenti.length,
      })))),
    };
  });
}

// Il testo di una casella dell'orario di classe: «Italiano», «M. R.», eventuale aula.
export function testoCasellaClasse(lista) {
  return lista.map((x) => [x.materia, x.daCoprire ? "da coprire" : x.docenti.join(" + "), x.aula].filter(Boolean).join("\n"))
    .join("\n—\n");
}

// ---------------------------------------------------------------------------
// Excel

const GRIGIO = "EEF0F4";
const MENSA = "FFF3C4";
const COPRIRE = "FFD9C2";
const VIOLA = "E9E3F7";

export function fogliExcel(r) {
  const t = tabelloneDocenti(r);
  const nOre = r.ore.length;
  const inizioGiorno = (k) => k % nOre === 0;
  const casella = (k, extra = {}) => ({ bordo: true, allinea: "centro", ...(inizioGiorno(k) ? { bordoSinistro: "medio" } : {}), ...extra });
  const ultima = 1 + t.giorni.length * nOre + 1; // indice della colonna «Buche»
  const titolo = `Tabellone dei docenti${r.scuola ? ` · ${r.scuola}` : ""}`;

  // Foglio 1: il tabellone
  const righe = [
    [{ v: titolo, s: { grassetto: true, dimensione: 14 } }],
    [{ v: "Docente", s: { grassetto: true, bordo: true, sfondo: GRIGIO, allinea: "sinistra" } },
      ...t.giorni.flatMap((g) => r.ore.map((_, o) => ({ v: o === 0 ? g : "", s: casella(o, { grassetto: true, sfondo: GRIGIO }) }))),
      { v: "Ore", s: { grassetto: true, bordo: true, sfondo: GRIGIO, allinea: "centro" } },
      { v: "Buche", s: { grassetto: true, bordo: true, sfondo: GRIGIO, allinea: "centro" } }],
    [{ v: "", s: { bordo: true, sfondo: GRIGIO } },
      ...t.giorni.flatMap(() => r.ore.map((o, k) => ({ v: o, s: casella(k, { grassetto: true, sfondo: GRIGIO }) }))),
      { v: "", s: { bordo: true, sfondo: GRIGIO } }, { v: "", s: { bordo: true, sfondo: GRIGIO } }],
  ];
  for (const riga of t.righe) {
    righe.push([
      { v: riga.nome, s: { grassetto: true, bordo: true, allinea: "sinistra", ...(riga.daCoprire ? { sfondo: COPRIRE } : {}) } },
      ...riga.caselle.map((c, k) => ({
        v: c.testo,
        s: casella(k, riga.daCoprire && c.tipo ? { sfondo: COPRIRE } : c.tipo === "mensa" ? { sfondo: MENSA } : {}),
      })),
      { v: riga.daCoprire ? "" : riga.ore, s: { bordo: true, allinea: "centro" } },
      { v: riga.daCoprire ? "" : riga.buche, s: { bordo: true, allinea: "centro" } },
    ]);
  }
  righe.push([]);
  const legenda = [];
  for (const [nome, sigla] of t.sigle) legenda.push(`${sigla} = ${nome}`);
  if (t.conCompresenza) legenda.push("(c) = con un altro docente nella stessa ora (compresenza, sostegno, Religione/Alternativa)");
  if (t.righe.some((x) => x.daCoprire)) legenda.push("Da coprire = ore senza docente, per esempio la mensa da assegnare");
  legenda.push("Buche = ore libere tra la prima e l'ultima lezione della giornata, in tutta la settimana");
  for (const l of legenda) righe.push([{ v: l, s: { corsivo: true, colore: "555555" } }]);

  const unioni = [`A1:${colonna(ultima)}1`, "A2:A3"];
  t.giorni.forEach((_, g) => unioni.push(`${colonna(1 + g * nOre)}2:${colonna(g * nOre + nOre)}2`));
  unioni.push(`${colonna(ultima - 1)}2:${colonna(ultima - 1)}3`, `${colonna(ultima)}2:${colonna(ultima)}3`);
  const tabellone = {
    nome: "Docenti",
    righe,
    larghezze: [Math.max(14, ...t.righe.map((x) => x.nome.length + 2)),
      ...Array(t.giorni.length * nOre).fill(Math.max(7, ...t.righe.flatMap((x) => x.caselle.map((c) => c.testo.length + 1))))
        .map((l) => Math.min(l, 14)), 6, 7],
    unioni,
    blocca: { righe: 3, colonne: 1 },
    altezze: { 1: 22 },
    orizzontale: true,
  };

  // Foglio 2: l'orario di ogni classe, una dopo l'altra, pronto da stampare.
  const rc = [];
  const unioniClassi = [];
  const altezze = {};
  const interruzioni = [];
  for (const c of orariClassi(r)) {
    if (rc.length) interruzioni.push(rc.length); // ogni classe su una pagina sua
    const inizio = rc.length + 1;
    rc.push([{ v: `Classe ${c.nome}`, s: { grassetto: true, dimensione: 14 } }]);
    altezze[inizio] = 22;
    unioniClassi.push(`A${inizio}:${colonna(r.giorni.length)}${inizio}`);
    rc.push([{ v: "", s: { bordo: true, sfondo: GRIGIO } },
      ...r.giorni.map((g) => ({ v: g, s: { grassetto: true, bordo: true, sfondo: GRIGIO, allinea: "centro" } }))]);
    // Le ultime ore vuote tutta la settimana (i pomeriggi del tempo normale) non si stampano.
    const ultimaOra = c.griglia.reduce((m, riga, o) => (riga.some((lista) => lista.length) ? o : m), 0);
    c.griglia.forEach((riga, o) => {
      if (o > ultimaOra) return;
      rc.push([{ v: r.ore[o], s: { grassetto: true, bordo: true, sfondo: GRIGIO, allinea: "centro" } },
        ...riga.map((lista) => ({
          v: testoCasellaClasse(lista),
          s: { bordo: true, allinea: "centro", acapo: true,
            ...(lista.some((x) => x.daCoprire) ? { sfondo: COPRIRE }
              : lista.some((x) => x.materia.toLowerCase() === "mensa") ? { sfondo: MENSA }
                : lista.length > 1 ? { sfondo: VIOLA } : {}) },
        }))]);
      altezze[rc.length] = 44;
    });
    rc.push([]);
  }
  const foglioClassi = {
    nome: "Classi",
    righe: rc,
    larghezze: [6, ...r.giorni.map(() => 20)],
    unioni: unioniClassi,
    altezze,
    interruzioni,
    orizzontale: true,
  };
  return [tabellone, foglioClassi];
}

export function creaExcel(r) {
  return creaXlsx(fogliExcel(r));
}

export function nomeFileExcel(r) {
  const base = (r.scuola || "orario").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "orario";
  return `tabellone-${base}.xlsx`;
}
