// Test dell'importazione dell'orario dal file di FET: node --test tests/sostituzioni/*.test.mjs
// Nomi solo con iniziali puntate, come nel resto del progetto.

import { test } from "node:test";
import assert from "node:assert/strict";

import { orarioDaFet, applicaOrarioFet, impostazioniPredefinite, datiVuoti, normalizzaDati } from "../../web/sostituzioni/logica.js";
import { leggiRisultato } from "../../web/orario/risultato.js";

// Un piccolo risultato di FET: lunedì e martedì, 9 ore (la 7ª è la mensa).
function fileFet() {
  const ore = Array.from({ length: 9 }, (_, k) => `${k + 1}ª`);
  const attivita = [
    // id, docenti, materia, classi, durata, giorno, ora
    [1, ["M. R."], "Italiano", ["1A"], 2, "Lunedì", "1ª"],
    [2, ["M. R."], "Storia", ["2A"], 1, "Martedì", "3ª"],
    [3, ["P. F."], "Tecnologia", ["1A"], 1, "Martedì", "1ª"],
    // In 2A Tecnologia con il docente di sostegno: B. M. non fa mai lezione da solo.
    [4, ["P. F.", "B. M."], "Tecnologia", ["2A"], 2, "Lunedì", "3ª"],
    // Religione e Alternativa sempre in coppia: restano docenti di materia.
    [5, ["R. P.", "D. S."], "Religione / Alternativa", ["1A"], 1, "Lunedì", "5ª"],
    // Scienze motorie con due classi insieme, in palestra.
    [6, ["F. G."], "Scienze motorie", ["1A", "2A"], 1, "Martedì", "2ª"],
    // Mensa con un docente e mensa da coprire.
    [7, ["M. R."], "Mensa", ["1A"], 1, "Lunedì", "7ª"],
    [8, [], "Mensa", ["2A"], 1, "Lunedì", "7ª"],
    // Un'ora a disposizione e il pomeriggio.
    [9, ["F. G."], "Potenziamento", [], 1, "Lunedì", "4ª"],
    [10, ["P. F."], "Tecnologia", ["1A"], 1, "Lunedì", "8ª"],
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<fet version="6.8.5">
<Institution_Name>Scuola di prova</Institution_Name>
<Days_List><Number_of_Days>2</Number_of_Days><Day><Name>Lunedì</Name></Day><Day><Name>Martedì</Name></Day></Days_List>
<Hours_List><Number_of_Hours>9</Number_of_Hours>${ore.map((o) => `<Hour><Name>${o}</Name></Hour>`).join("")}</Hours_List>
<Teachers_List>${["M. R.", "P. F.", "B. M.", "R. P.", "D. S.", "F. G.", "Z. Z."].map((d) => `<Teacher><Name>${d}</Name></Teacher>`).join("")}</Teachers_List>
<Students_List><Year><Name>1A</Name></Year><Year><Name>2A</Name></Year></Students_List>
<Activities_List>
${attivita.map(([id, docenti, materia, classi, durata]) => `<Activity>
${docenti.map((d) => `<Teacher>${d}</Teacher>`).join("")}<Subject>${materia}</Subject>
${classi.map((c) => `<Students>${c}</Students>`).join("")}<Duration>${durata}</Duration><Id>${id}</Id><Active>true</Active>
</Activity>`).join("\n")}
</Activities_List>
<Time_Constraints_List>
${attivita.map(([id, , , , , g, o]) => `<ConstraintActivityPreferredStartingTime><Weight_Percentage>100</Weight_Percentage>
<Activity_Id>${id}</Activity_Id><Preferred_Day>${g}</Preferred_Day><Preferred_Hour>${o}</Preferred_Hour>
<Permanently_Locked>false</Permanently_Locked><Active>true</Active></ConstraintActivityPreferredStartingTime>`).join("\n")}
</Time_Constraints_List>
<Space_Constraints_List>
<ConstraintActivityPreferredRoom><Weight_Percentage>100</Weight_Percentage><Activity_Id>6</Activity_Id>
<Room>Palestra (1)</Room><Active>true</Active></ConstraintActivityPreferredRoom>
</Space_Constraints_List>
</fet>
`;
}

const leggi = () => orarioDaFet(leggiRisultato(fileFet()), impostazioniPredefinite());
const di = (r, nome) => r.docenti.find((d) => d.nome === nome);

test("FET: l'orario di ogni docente, ora per ora", () => {
  const r = leggi();
  assert.deepEqual(r.avvisi, []);
  assert.equal(r.oreGiorno, 9);
  const mr = di(r, "M. R.");
  assert.deepEqual(mr.orario.lun, ["1A", "1A", "", "", "", "", "1A", "", ""], "la mensa con la classe conta come la classe");
  assert.deepEqual(mr.orario.mar, ["", "", "2A", "", "", "", "", "", ""]);
  assert.equal(mr.disciplina, "Italiano");
  // Due classi insieme, senza l'aula; il potenziamento diventa D.
  const fg = di(r, "F. G.");
  assert.equal(fg.orario.mar[1], "1A+2A");
  assert.equal(fg.orario.lun[3], "D");
  assert.equal(fg.disciplina, "Scienze motorie");
  // Il pomeriggio.
  assert.equal(di(r, "P. F.").orario.lun[7], "1A");
});

test("FET: chi è probabilmente di sostegno e chi no", () => {
  const r = leggi();
  assert.deepEqual(r.docenti.filter((d) => d.sostegno).map((d) => d.nome), ["B. M."]);
  assert.equal(di(r, "B. M.").disciplina, "Sostegno");
  assert.deepEqual(di(r, "B. M.").orario.lun.slice(2, 4), ["2A", "2A"]);
  // Religione e Alternativa: sempre in coppia, ma nessuno dei due è titolare dell'altro.
  assert.equal(di(r, "R. P.").sostegno, false);
  assert.equal(di(r, "D. S.").sostegno, false);
  // Chi non ha ore non compare; nessuna riga per la mensa da coprire.
  assert.equal(di(r, "Z. Z."), undefined);
  assert.equal(r.docenti.length, 6);
});

test("FET: aggiorna solo l'orario di chi c'è già, aggiunge gli altri", () => {
  let dati = datiVuoti();
  dati.docenti.push({ id: "d1", nome: "m. r.", disciplina: "Lettere", sostegno: false, eccedenti: true, residui: 110,
    orario: {}, intervalli: { lun: ["1A", "CORTILE"] } });
  dati = normalizzaDati(dati);
  const r = leggi();
  const scelti = r.docenti.filter((d) => !d.sostegno || d.nome === "B. M.");
  const { dati: nuovi, aggiornati, aggiunti } = applicaOrarioFet(dati, scelti, r.oreGiorno);
  assert.deepEqual(aggiornati, ["m. r."]);
  assert.equal(aggiunti.length, 5);
  const mr = nuovi.docenti.find((d) => d.id === "d1");
  assert.deepEqual([mr.disciplina, mr.eccedenti, mr.residui], ["Lettere", true, 110], "il resto non si tocca");
  assert.deepEqual(mr.intervalli.lun, ["1A", "CORTILE"], "la sorveglianza resta");
  assert.equal(mr.orario.lun[6], "1A");
  const bm = nuovi.docenti.find((d) => d.nome === "B. M.");
  assert.deepEqual([bm.sostegno, bm.disciplina], [true, "Sostegno"]);
  assert.equal(nuovi.docenti.find((d) => d.nome === "P. F.").disciplina, "Tecnologia");
});

test("FET: giorni che la scuola non ha", () => {
  const imp = impostazioniPredefinite();
  imp.giorni = ["mar", "mer", "gio", "ven"];
  const r = orarioDaFet(leggiRisultato(fileFet()), imp);
  assert.match(r.avvisi[0], /Lunedì/);
  assert.deepEqual(di(r, "M. R.").orario.lun, Array(9).fill(""));
});
