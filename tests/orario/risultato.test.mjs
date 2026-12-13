// Test della rilettura del risultato di FET e del file Excel: node --test tests/orario/
// Nomi solo con iniziali puntate, come nel resto del progetto.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  leggiRisultato, tabelloneDocenti, orariClassi, testoCasellaClasse, sigleSpazi, fogliExcel, creaExcel, nomeFileExcel,
} from "../../web/orario/risultato.js";
import { crc32, colonna, creaZip } from "../../web/comune/xlsx.js";

// Un piccolo risultato di FET: 2 giorni da 3 ore, due docenti, due classi.
function risultatoFet({ conOrario = true, scuola = "Scuola &amp; prova" } = {}) {
  const attivita = [
    // id, docenti, materia, classi, durata
    [1, ["M. R."], "Italiano", ["1A"], 2],
    [2, ["A. V."], "Matematica", ["1A"], 1],
    [3, ["A. V.", "B. M."], "Tecnologia", ["2A"], 1],
    [4, [], "Mensa", ["2A"], 1],
    [5, ["A. V."], "Scienze motorie", ["1A", "2A"], 1],
  ];
  const posti = [[1, "Lunedì", "1ª"], [2, "Lunedì", "3ª"], [3, "Lunedì", "1ª"], [4, "Martedì", "3ª"], [5, "Martedì", "1ª"]];
  const vincolo = ([id, g, o]) => `<ConstraintActivityPreferredStartingTime>
	<Weight_Percentage>100</Weight_Percentage><Activity_Id>${id}</Activity_Id>
	<Preferred_Day>${g}</Preferred_Day><Preferred_Hour>${o}</Preferred_Hour>
	<Permanently_Locked>false</Permanently_Locked><Active>true</Active><Comments></Comments>
</ConstraintActivityPreferredStartingTime>`;
  return `﻿<?xml version="1.0" encoding="UTF-8"?>
<fet version="6.8.5">
<Institution_Name>${scuola}</Institution_Name>
<Days_List><Number_of_Days>2</Number_of_Days><Day><Name>Lunedì</Name></Day><Day><Name>Martedì</Name></Day></Days_List>
<Hours_List><Number_of_Hours>3</Number_of_Hours><Hour><Name>1ª</Name></Hour><Hour><Name>2ª</Name></Hour><Hour><Name>3ª</Name></Hour></Hours_List>
<Teachers_List>
<Teacher><Name>M. R.</Name><Target_Number_of_Hours>0</Target_Number_of_Hours></Teacher>
<Teacher><Name>A. V.</Name></Teacher><Teacher><Name>B. M.</Name></Teacher>
</Teachers_List>
<Students_List><Year><Name>1A</Name></Year><Year><Name>2A</Name></Year></Students_List>
<Activities_List>
${attivita.map(([id, docenti, materia, classi, durata]) => `<Activity>
${docenti.map((d) => `	<Teacher>${d}</Teacher>`).join("\n")}
	<Subject>${materia}</Subject>
${classi.map((c) => `	<Students>${c}</Students>`).join("\n")}
	<Duration>${durata}</Duration><Id>${id}</Id><Active>true</Active>
</Activity>`).join("\n")}
</Activities_List>
<Time_Constraints_List>
<ConstraintActivityPreferredStartingTimes><Activity_Id>4</Activity_Id></ConstraintActivityPreferredStartingTimes>
${conOrario ? posti.map(vincolo).join("\n") : ""}
</Time_Constraints_List>
<Space_Constraints_List>
<ConstraintActivityPreferredRoom><Weight_Percentage>100</Weight_Percentage><Activity_Id>5</Activity_Id>
	<Room>Palestra (2)</Room><Permanently_Locked>false</Permanently_Locked><Active>true</Active></ConstraintActivityPreferredRoom>
</Space_Constraints_List>
</fet>
`;
}

test("leggere il risultato di FET", () => {
  const r = leggiRisultato(risultatoFet());
  assert.equal(r.scuola, "Scuola & prova");
  assert.deepEqual(r.giorni, ["Lunedì", "Martedì"]);
  assert.deepEqual(r.ore, ["1ª", "2ª", "3ª"]);
  assert.deepEqual(r.docenti, ["M. R.", "A. V.", "B. M."]);
  assert.deepEqual(r.classi, ["1A", "2A"]);
  assert.equal(r.attivita.length, 5);
  assert.deepEqual(r.attivita[0], { id: "1", docenti: ["M. R."], materia: "Italiano", classi: ["1A"], durata: 2, giorno: 0, ora: 0, aula: "" });
  assert.equal(r.attivita[4].aula, "Palestra (2)");
  assert.deepEqual(r.avvisi, []);
});

test("il file mandato a FET, o un file qualsiasi, non è un risultato", () => {
  assert.throws(() => leggiRisultato(risultatoFet({ conOrario: false })), /non contiene un orario/);
  assert.throws(() => leggiRisultato("<html></html>"), /Non sembra un file di FET/);
});

test("il tabellone: una riga per docente, la classe in ogni ora", () => {
  const t = tabelloneDocenti(leggiRisultato(risultatoFet()));
  assert.deepEqual(t.righe.map((x) => x.nome), ["A. V.", "B. M.", "M. R.", "Da coprire"]);
  const [av, bm, mr, coprire] = t.righe;
  // Colonne: Lunedì 1ª 2ª 3ª, Martedì 1ª 2ª 3ª
  assert.deepEqual(av.caselle.map((c) => c.testo), ["2A (c)", "", "1A", "1A+2A P", "", ""]);
  assert.deepEqual(bm.caselle.map((c) => c.testo), ["2A (c)", "", "", "", "", ""]);
  assert.deepEqual(mr.caselle.map((c) => c.testo), ["1A", "1A", "", "", "", ""], "due ore di fila");
  assert.deepEqual(coprire.caselle.map((c) => c.tipo), ["", "", "", "", "", "mensa"]);
  assert.equal(coprire.caselle[5].testo, "Mensa 2A");
  assert.equal(av.ore, 3);
  assert.equal(av.buche, 1, "lunedì: 1ª e 3ª, buca alla 2ª");
  assert.equal(mr.buche, 0);
  assert.ok(coprire.daCoprire);
  assert.ok(t.conCompresenza);
});

test("le sigle degli spazi", () => {
  const r = leggiRisultato(risultatoFet());
  r.attivita.push({ ...r.attivita[0], aula: "Aula di informatica" }, { ...r.attivita[0], aula: "Aula di inglese" });
  assert.deepEqual([...sigleSpazi(r)], [["Aula di informatica", "AI"], ["Aula di inglese", "AI2"], ["Palestra", "P"]]);
});

test("l'orario delle classi", () => {
  const classi = orariClassi(leggiRisultato(risultatoFet()));
  assert.deepEqual(classi.map((c) => c.nome), ["1A", "2A"]);
  const [prima, seconda] = classi;
  // griglia[ora][giorno]
  assert.equal(testoCasellaClasse(prima.griglia[0][0]), "Italiano\nM. R.");
  assert.equal(testoCasellaClasse(prima.griglia[1][0]), "Italiano\nM. R.");
  assert.equal(testoCasellaClasse(prima.griglia[0][1]), "Scienze motorie\nA. V.\nPalestra");
  assert.equal(testoCasellaClasse(seconda.griglia[0][0]), "Tecnologia\nA. V. + B. M.");
  assert.equal(testoCasellaClasse(seconda.griglia[2][1]), "Mensa\nda coprire");
  assert.equal(testoCasellaClasse(seconda.griglia[1][0]), "");
});

test("i fogli Excel", () => {
  const [docenti, classi] = fogliExcel(leggiRisultato(risultatoFet()));
  assert.equal(docenti.nome, "Docenti");
  assert.equal(docenti.righe[0][0].v, "Tabellone dei docenti · Scuola & prova");
  assert.deepEqual(docenti.righe[1].map((c) => c.v), ["Docente", "Lunedì", "", "", "Martedì", "", "", "Ore", "Buche"]);
  assert.deepEqual(docenti.righe[3].map((c) => c.v), ["A. V.", "2A (c)", "", "1A", "1A+2A P", "", "", 3, 1]);
  assert.ok(docenti.unioni.includes("B2:D2") && docenti.unioni.includes("E2:G2"), docenti.unioni);
  assert.deepEqual(docenti.blocca, { righe: 3, colonne: 1 });
  assert.ok(docenti.righe.some((r) => r[0]?.v === "P = Palestra"));
  assert.equal(classi.nome, "Classi");
  assert.equal(classi.righe[0][0].v, "Classe 1A");
  assert.equal(classi.interruzioni.length, 1, "una pagina per classe");
  assert.equal(nomeFileExcel(leggiRisultato(risultatoFet())), "tabellone-scuola-prova.xlsx");
});

test("lo zip: CRC e struttura", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926, "il valore di controllo standard del CRC-32");
  assert.deepEqual([0, 25, 26, 51, 52, 701, 702].map(colonna), ["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
  const zip = creaZip([{ nome: "a.txt", dati: new TextEncoder().encode("ciao") }]);
  const v = new DataView(zip.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50, "intestazione locale");
  assert.equal(v.getUint32(zip.length - 22, true), 0x06054b50, "fine dell'archivio");
  const xlsx = creaExcel(leggiRisultato(risultatoFet()));
  assert.ok(xlsx instanceof Uint8Array && xlsx.length > 1000);
});
