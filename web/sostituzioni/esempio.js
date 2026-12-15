// Dati inventati per provare la pagina e per i test. Solo iniziali, nessun
// riferimento a persone o scuole reali.

import { GIORNI, VERSIONE, impostazioniPredefinite, giornataVuota, oggi } from "./logica.js?v=__VERSIONE__";

// Una giornata tipo per docente, ripetuta uguale dal lunedì al venerdì:
// sei ore, "-" = libero, "D" = a disposizione, altrimenti la classe. Il lunedì e
// il giovedì c'è il rientro: mensa (7ª ora) e due ore di pomeriggio (8ª e 9ª).
const DOCENTI = [
  { nome: "M. R.", disciplina: "Lettere", residui: 0, giorno: "1A 1A 2A - 3A 3A", rientro: "1A 1A 1A" },
  { nome: "L. B.", disciplina: "Matematica e scienze", residui: 120, giorno: "2A 3A - 1A 1B -" },
  { nome: "G. V.", disciplina: "Inglese", residui: 0, giorno: "3A - 1A 2A - 2B", rientro: "2B - 2B" },
  { nome: "A. C.", disciplina: "Tecnologia", residui: 0, giorno: "1B 2B 3B - - -" },
  { nome: "F. P.", disciplina: "Arte e immagine", residui: 60, giorno: "- 1B 2B 3B 2A -", rientro: "- 2B -" },
  { nome: "S. T.", disciplina: "Lettere", residui: 0, giorno: "2B D D 1B D 1A", rientro: "- - 1A" },
  { nome: "E. M.", disciplina: "Sostegno", residui: 120, sostegno: true, giorno: "- 2B 2B 3B 3B -" },
  { nome: "P. D.", disciplina: "Musica", residui: 0, eccedenti: true, giorno: "3B - 1B 2B - 1B" },
];

export function datiEsempio() {
  const impostazioni = impostazioniPredefinite();
  // Nell'esempio sono attivi tutti i titoli, così si vedono tutti i casi.
  impostazioni.ammessi = { uscita: true, residui: true, disposizione: true, eccedenti: true };
  // Ore da 55 e da 65 minuti, mensa da 60. Le ore da recuperare sono in minuti.
  impostazioni.durate = [55, 55, 65, 55, 55, 65, 60, 55, 55];
  const docenti = DOCENTI.map((d, i) => {
    const leggi = (t) => t.split(" ").map((v) => (v === "-" ? "" : v));
    const ore = [...leggi(d.giorno), "", "", ""];
    const conRientro = [...leggi(d.giorno), ...leggi(d.rientro || "- - -")];
    const orario = {};
    for (const g of GIORNI) {
      if (!impostazioni.giorni.includes(g)) orario[g] = Array(impostazioni.oreGiorno).fill("");
      else orario[g] = g === "lun" || g === "gio" ? [...conRientro] : [...ore];
    }
    // All'intervallo sorveglia la classe che ha appena avuto.
    const intervalli = {};
    for (const g of GIORNI) intervalli[g] = impostazioni.intervalli.map((o) => orario[g][o - 1] === "D" ? "" : orario[g][o - 1]);
    return {
      id: "d" + (i + 1), nome: d.nome, disciplina: d.disciplina,
      sostegno: Boolean(d.sostegno), eccedenti: Boolean(d.eccedenti),
      residui: d.residui, orario, intervalli,
    };
  });
  // Le ore da recuperare dell'esempio vengono da permessi brevi registrati.
  const movimenti = [];
  for (const d of docenti) {
    if (d.residui > 0) {
      movimenti.push({
        n: movimenti.length + 1, data: "2026-11-20", docente: d.id, nomeDocente: d.nome,
        minuti: d.residui, causale: "permesso breve",
      });
    }
  }
  return {
    versione: VERSIONE, impostazioni, docenti, storico: [], movimenti,
    giornata: giornataVuota(oggi()), ultimoBackup: null,
  };
}
