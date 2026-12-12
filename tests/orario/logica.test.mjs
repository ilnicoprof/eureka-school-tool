// Test della logica dell'orario. Si lanciano con
//   node --test tests/orario/
// oppure, insieme a tutti gli altri, con python -m unittest -v.
// La prova con FET vero (fet-cl) è in tests/test_orario.py.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  datiVuoti, datiEsempio, normalizzaDati, slotDelGiorno, leggiDivisione, divisioneAutomatica,
  divisioneDi, giorniUtili, conGiornoLibero, giornoLiberoDi, oreDiClasse, oreDiDocente, postiClasse, postiDocente, rinomina, elimina,
  aggiungiNomi, aggiungiCattedra, controlla, generaFet, attivita, nomeFileFet, riepilogo,
} from "../../web/orario/logica.js";

// Una scuola minima: due classi da 4 ore (2 giorni × 2 ore), due docenti.
function piccola() {
  const dati = datiVuoti();
  dati.impostazioni.giorni = ["lun", "mar"];
  dati.impostazioni.ore = 2;
  aggiungiNomi(dati, "classi", "1A\n2A");
  aggiungiNomi(dati, "docenti", "M. R., L. B.");
  aggiungiCattedra(dati, { materia: "Matematica", docenti: ["M. R."], classi: ["1A", "2A"], ore: 2 });
  aggiungiCattedra(dati, { materia: "Italiano", docenti: ["L. B."], classi: ["1A", "2A"], ore: 2 });
  return dati;
}

// Gli elementi di un certo tipo nel file .fet, come testo.
const blocchi = (fet, nome) => fet.match(new RegExp(`<${nome}>[\\s\\S]*?</${nome}>`, "g")) || [];
// Le voci degli elenchi (materie, docenti), che stanno su una riga da sole.
const voci = (fet, nome) => (fet.match(new RegExp(`^<${nome}>$`, "gm")) || []).length;

test("la divisione si legge con +, spazi o virgole", () => {
  assert.deepEqual(leggiDivisione("2+2+1+1"), [2, 2, 1, 1]);
  assert.deepEqual(leggiDivisione(" 2 1, 1 "), [2, 1, 1]);
  assert.equal(leggiDivisione(""), null);
  assert.equal(leggiDivisione("2+due"), null);
  assert.equal(leggiDivisione("2+0"), null);
});

test("la divisione automatica mette una lezione al giorno finché bastano i giorni", () => {
  assert.deepEqual(divisioneAutomatica(3, 5), [1, 1, 1]);
  assert.deepEqual(divisioneAutomatica(5, 5), [1, 1, 1, 1, 1]);
  assert.deepEqual(divisioneAutomatica(6, 5), [2, 1, 1, 1, 1]);
  assert.deepEqual(divisioneAutomatica(6, 4), [2, 2, 1, 1]);
  assert.deepEqual(divisioneAutomatica(9, 4), [3, 2, 2, 2]);
});

test("la divisione automatica conta i giorni in cui il docente c'è davvero", () => {
  const dati = datiVuoti();
  aggiungiNomi(dati, "classi", "1A");
  aggiungiNomi(dati, "docenti", "M. R.");
  aggiungiCattedra(dati, { materia: "Italiano", docenti: ["M. R."], classi: ["1A"], ore: 6 });
  const l = dati.lezioni[0];
  assert.deepEqual(divisioneDi(l, dati), [2, 1, 1, 1, 1]);
  // Uno spezzone presente solo due giorni.
  dati.docenti[0].chiuse = ["mer", "gio", "ven"].flatMap((g) => slotDelGiorno(g, 6));
  assert.equal(giorniUtili(dati, l), 2);
  assert.deepEqual(divisioneDi(l, dati), [3, 3]);
  // Con il sabato e un giorno libero qualsiasi: 5 giorni su 6.
  dati.docenti[0].chiuse = [];
  dati.impostazioni.giorni = ["lun", "mar", "mer", "gio", "ven", "sab"];
  assert.deepEqual(divisioneDi(l, dati), [1, 1, 1, 1, 1, 1]);
  dati.docenti[0].giornoLibero = "uno";
  assert.equal(giorniUtili(dati, l), 5);
  assert.deepEqual(divisioneDi(l, dati), [2, 1, 1, 1, 1]);
  // Una divisione scritta a mano vince sempre.
  l.divisione = "2+2+2";
  assert.deepEqual(divisioneDi(l, dati), [2, 2, 2]);
});

test("una cattedra diventa una lezione per classe, o una sola con le classi insieme", () => {
  const dati = datiVuoti();
  aggiungiNomi(dati, "classi", "1A, 2A, 3A");
  aggiungiNomi(dati, "docenti", "A. V.");
  assert.equal(aggiungiCattedra(dati, { materia: "Matematica", docenti: ["A. V."], classi: ["1A", "2A"], ore: 6 }), 2);
  assert.deepEqual(dati.lezioni.map((l) => l.classi), [["1A"], ["2A"]]);
  assert.equal(aggiungiCattedra(dati, { materia: "Laboratorio", docenti: ["A. V."], classi: ["1A", "3A"], ore: 2, divisione: "2", insieme: true }), 1);
  assert.deepEqual(dati.lezioni[2].classi, ["1A", "3A"]);
  assert.equal(oreDiDocente(dati, "A. V."), 14);
  assert.equal(oreDiClasse(dati, "1A"), 8);
});

test("una cattedra incompleta o con la divisione sbagliata non si aggiunge", () => {
  const dati = piccola();
  const prima = dati.lezioni.length;
  const base = { materia: "Arte", docenti: ["M. R."], classi: ["1A"], ore: 2 };
  assert.throws(() => aggiungiCattedra(dati, { ...base, materia: " " }), /materia/);
  assert.throws(() => aggiungiCattedra(dati, { ...base, docenti: [] }), /docente/);
  assert.throws(() => aggiungiCattedra(dati, { ...base, classi: [] }), /classe/);
  assert.throws(() => aggiungiCattedra(dati, { ...base, ore: 0 }), /ore/);
  assert.throws(() => aggiungiCattedra(dati, { ...base, divisione: "1+2" }), /fa 3 ore, non 2/);
  assert.throws(() => aggiungiCattedra(dati, { ...base, divisione: "due" }), /numeri/);
  assert.equal(dati.lezioni.length, prima);
  aggiungiCattedra(dati, { ...base, divisione: "1 1" });
  assert.equal(dati.lezioni.at(-1).divisione, "1+1", "la divisione si salva in forma pulita");
});

test("i nomi incollati si aggiungono senza doppioni", () => {
  const dati = datiVuoti();
  assert.equal(aggiungiNomi(dati, "classi", "1A\n1B\t1C; 1a\n\n 2A "), 4);
  assert.deepEqual(dati.classi.map((c) => c.nome), ["1A", "1B", "1C", "2A"]);
  assert.equal(aggiungiNomi(dati, "classi", "1B"), 0);
});

test("rinominare un docente o una classe aggiorna anche le lezioni", () => {
  const dati = piccola();
  rinomina(dati, "docenti", "M. R.", "M. Rossi");
  assert.equal(oreDiDocente(dati, "M. Rossi"), 4);
  assert.equal(oreDiDocente(dati, "M. R."), 0);
  rinomina(dati, "classi", "1A", "1B");
  assert.equal(oreDiClasse(dati, "1B"), 4);
  assert.throws(() => rinomina(dati, "classi", "1B", "2a"), /Esiste già/);
  assert.equal(rinomina(dati, "classi", "1B", "1B"), false);
});

test("eliminare una classe toglie le sue lezioni, eliminare un docente no", () => {
  const dati = piccola();
  aggiungiCattedra(dati, { materia: "Laboratorio", docenti: ["M. R."], classi: ["1A", "2A"], ore: 1, insieme: true });
  elimina(dati, "classi", "1A");
  assert.ok(dati.lezioni.every((l) => !l.classi.includes("1A")));
  assert.deepEqual(dati.lezioni.find((l) => l.materia === "Laboratorio").classi, ["2A"]);
  elimina(dati, "docenti", "L. B.");
  const italiano = dati.lezioni.find((l) => l.materia === "Italiano");
  assert.deepEqual(italiano.docenti, []);
  assert.ok(controlla(dati).avvisi.some((a) => a.includes("non ha un docente")));
});

test("ore disponibili: caselle chiuse, giorno libero e tetto giornaliero", () => {
  const dati = datiEsempio();
  const classe = dati.classi[0];
  assert.equal(postiClasse(dati, classe), 30);
  classe.chiuse = ["ven-6", "sab-1"];
  assert.equal(postiClasse(dati, classe), 29, "il sabato non è giorno di scuola: non conta");
  const d = { nome: "X. Y.", giornoLibero: "", chiuse: [] };
  assert.deepEqual(postiDocente(dati, d), { ore: 30, conTetto: 25, giorni: 5 });
  d.giornoLibero = "mer";
  assert.equal(postiDocente(dati, d).ore, 30, "con la settimana corta il giorno libero non conta");
  dati.impostazioni.giorni = ["lun", "mar", "mer", "gio", "ven", "sab"];
  assert.deepEqual(postiDocente(dati, d), { ore: 30, conTetto: 25, giorni: 5 });
  d.giornoLibero = "uno";
  d.chiuse = slotDelGiorno("lun", 6).slice(0, 4);
  // Lunedì 2 ore, gli altri giorni 6: il giorno libero qualsiasi toglie un giorno pieno
  // (il caso più favorevole), non il lunedì già corto. Con il tetto: 2 + 5 + 5 + 5 + 5.
  assert.deepEqual(postiDocente(dati, d), { ore: 26, conTetto: 22, giorni: 5 });
});

test("la scuola d'esempio passa i controlli", () => {
  const { errori, avvisi } = controlla(datiEsempio());
  assert.deepEqual(errori, []);
  assert.deepEqual(avvisi, []);
});

test("i controlli trovano ciò che FET non potrebbe mai risolvere", () => {
  const dati = piccola();
  assert.deepEqual(controlla(dati).errori, []);
  aggiungiCattedra(dati, { materia: "Arte", docenti: ["M. R."], classi: ["1A"], ore: 1 });
  let e = controlla(dati).errori;
  assert.ok(e.some((x) => x.startsWith("1A: 5 ore di lezione ma solo 4")), e);
  assert.ok(e.some((x) => x.startsWith("M. R.: 5 ore di lezione ma solo 4")), e);

  const altra = piccola();
  altra.lezioni[0].divisione = "3";
  e = controlla(altra).errori;
  assert.ok(e.some((x) => x.includes("fa 3 ore, non 2")), e);
  assert.ok(e.some((x) => x.includes("non sta in una giornata di 2")), e);

  const doppi = piccola();
  doppi.classi.push({ nome: "1a", chiuse: [] });
  doppi.docenti.push({ nome: "2A", giornoLibero: "", chiuse: [] });
  e = controlla(doppi).errori;
  assert.ok(e.includes("Due classi si chiamano «1a»."), e);
  assert.ok(e.some((x) => x.includes("sia una classe sia un docente")), e);

  const tetto = piccola();
  tetto.regole.oreGiornoDocenti.max = 1;
  assert.ok(controlla(tetto).errori.some((x) => x.includes("al massimo 1 ore al giorno")));

  assert.deepEqual(controlla(datiVuoti()).errori.length, 3);
});

test("più lezioni che giorni: avviso se la regola è morbida, errore se è obbligatoria", () => {
  const dati = piccola();
  dati.lezioni[0].divisione = "1+1";
  dati.impostazioni.giorni = ["lun"];
  dati.impostazioni.ore = 4;
  assert.ok(controlla(dati).avvisi.some((x) => x.includes("almeno due cadranno nello stesso giorno")));
  dati.regole.giorniDiversi.obbligatoria = true;
  assert.ok(controlla(dati).errori.some((x) => x.includes("almeno due cadranno nello stesso giorno")));
});

test("una classe con meno ore di quelle di scuola dà un avviso", () => {
  const dati = piccola();
  dati.lezioni.pop();
  assert.ok(controlla(dati).avvisi.includes(
    "2A: 2 ore di lezione su 4 ore di scuola. Senza ore buche, 2 ore resteranno libere in fondo a qualche giornata."));
});

test("il file .fet ha giorni, ore, materie, docenti e classi", () => {
  const fet = generaFet(datiEsempio());
  assert.match(fet, /^<\?xml version="1.0" encoding="UTF-8"\?>\n\n<fet version="6\.8\.5">/);
  assert.match(fet, /<Number_of_Days>5<\/Number_of_Days>/);
  assert.match(fet, /<Name>Mercoledì<\/Name>/);
  assert.match(fet, /<Number_of_Hours>6<\/Number_of_Hours>/);
  assert.match(fet, /<Name>6ª<\/Name>/);
  assert.equal(voci(fet, "Subject"), 11);
  assert.equal(voci(fet, "Teacher"), 12);
  assert.equal(blocchi(fet, "Year").length, 3);
  assert.match(fet, /<\/fet>\n$/);
});

test("le attività: divise, con il gruppo, più docenti o più classi", () => {
  const dati = piccola();
  aggiungiCattedra(dati, { materia: "Laboratorio", docenti: ["M. R.", "L. B."], classi: ["1A", "2A"], ore: 2, divisione: "2", insieme: true });
  dati.impostazioni.ore = 3;
  const fet = generaFet(dati);
  const a = blocchi(fet, "Activity");
  assert.equal(a.length, 9, "4 lezioni da 1+1 e un laboratorio da 2");
  assert.match(a[0], /<Duration>1<\/Duration>\n\t<Total_Duration>2<\/Total_Duration>\n\t<Id>1<\/Id>\n\t<Activity_Group_Id>1<\/Activity_Group_Id>/);
  assert.match(a[1], /<Id>2<\/Id>\n\t<Activity_Group_Id>1<\/Activity_Group_Id>/);
  const lab = a[8];
  assert.match(lab, /<Teacher>M\. R\.<\/Teacher>\n\t<Teacher>L\. B\.<\/Teacher>/);
  assert.match(lab, /<Students>1A<\/Students>\n\t<Students>2A<\/Students>/);
  assert.match(lab, /<Duration>2<\/Duration>\n\t<Total_Duration>2<\/Total_Duration>\n\t<Id>9<\/Id>\n\t<Activity_Group_Id>0<\/Activity_Group_Id>/);
  assert.deepEqual(attivita(dati).map((g) => g.ids), [[1, 2], [3, 4], [5, 6], [7, 8], [9]]);
});

test("il giorno libero c'è solo con la settimana lunga", () => {
  const dati = piccola();
  dati.docenti[0].giornoLibero = "mar";
  dati.docenti[1].giornoLibero = "uno";
  assert.equal(conGiornoLibero(dati.impostazioni), false);
  assert.equal(giornoLiberoDi(dati, dati.docenti[0]), "");
  const fet = generaFet(dati);
  assert.equal(blocchi(fet, "ConstraintTeacherNotAvailableTimes").length, 0);
  assert.equal(blocchi(fet, "ConstraintTeacherMaxDaysPerWeek").length, 0);
  // Resta salvato: se la scuola passa al sabato, torna a valere.
  dati.impostazioni.giorni = ["lun", "mar", "mer", "gio", "ven", "sab"];
  assert.equal(giornoLiberoDi(dati, dati.docenti[0]), "mar");
  assert.equal(giornoLiberoDi(dati, dati.docenti[1]), "uno");
});

test("i vincoli: classi senza buche, docenti, giorno libero, giorni diversi", () => {
  const dati = piccola();
  dati.impostazioni.giorni = ["lun", "mar", "mer", "gio", "ven", "sab"];
  dati.classi[1].chiuse = ["mar-2", "mar-3"];
  dati.docenti[0].giornoLibero = "mar";
  dati.docenti[1].giornoLibero = "uno";
  dati.docenti[1].chiuse = ["lun-1"];
  for (const l of dati.lezioni) l.divisione = "1+1";
  const fet = generaFet(dati);
  assert.match(blocchi(fet, "ConstraintStudentsMaxGapsPerWeek")[0], /<Weight_Percentage>100<\/Weight_Percentage>\n\t<Max_Gaps>0<\/Max_Gaps>/);
  assert.equal(blocchi(fet, "ConstraintStudentsEarlyMaxBeginningsAtSecondHour").length, 1);
  const classe = blocchi(fet, "ConstraintStudentsSetNotAvailableTimes");
  assert.equal(classe.length, 1);
  assert.match(classe[0], /<Students>2A<\/Students>\n\t<Number_of_Not_Available_Times>1<\/Number_of_Not_Available_Times>/,
    "la terza ora non c'è: la casella non si scrive");
  assert.match(classe[0], /<Day>Martedì<\/Day>\n\t\t<Hour>2ª<\/Hour>/);
  const docenti = blocchi(fet, "ConstraintTeacherNotAvailableTimes");
  assert.match(docenti[0], /<Teacher>M\. R\.<\/Teacher>\n\t<Number_of_Not_Available_Times>2<\/Number_of_Not_Available_Times>/,
    "il giorno libero preciso è un giorno intero di indisponibilità");
  assert.match(docenti[1], /<Teacher>L\. B\.<\/Teacher>\n\t<Number_of_Not_Available_Times>1</);
  const giorni = blocchi(fet, "ConstraintTeacherMaxDaysPerWeek");
  assert.equal(giorni.length, 1);
  assert.match(giorni[0], /<Weight_Percentage>100<\/Weight_Percentage>\n\t<Teacher_Name>L\. B\.<\/Teacher_Name>\n\t<Max_Days_Per_Week>5</);
  assert.match(blocchi(fet, "ConstraintTeachersMaxGapsPerWeek")[0], /<Max_Gaps>3</);
  assert.match(blocchi(fet, "ConstraintTeachersMaxHoursDaily")[0], /<Weight_Percentage>100<\/Weight_Percentage>\n\t<Maximum_Hours_Daily>5</);
  const minimi = blocchi(fet, "ConstraintMinDaysBetweenActivities");
  assert.equal(minimi.length, 4);
  assert.match(minimi[0], /<Weight_Percentage>95<\/Weight_Percentage>\n\t<Consecutive_If_Same_Day>true<\/Consecutive_If_Same_Day>\n\t<Number_of_Activities>2<\/Number_of_Activities>\n\t<Activity_Id>1<\/Activity_Id>\n\t<Activity_Id>2<\/Activity_Id>\n\t<MinDays>1<\/MinDays>/);

  dati.regole.giorniDiversi.obbligatoria = true;
  dati.regole.bucheDocenti.attiva = false;
  dati.regole.oreGiornoDocenti.attiva = false;
  const rigido = generaFet(dati);
  assert.match(blocchi(rigido, "ConstraintMinDaysBetweenActivities")[0], /<Weight_Percentage>100</);
  assert.equal(blocchi(rigido, "ConstraintTeachersMaxGapsPerWeek").length, 0);
  assert.equal(blocchi(rigido, "ConstraintTeachersMaxHoursDaily").length, 0);
  dati.regole.giorniDiversi.attiva = false;
  assert.equal(blocchi(generaFet(dati), "ConstraintMinDaysBetweenActivities").length, 0);
});

test("i nomi con caratteri speciali non rompono il file", () => {
  const dati = piccola();
  rinomina(dati, "docenti", "M. R.", "D'Angelo <A&B>");
  const fet = generaFet(dati);
  assert.match(fet, /<Name>D&apos;Angelo &lt;A&amp;B&gt;<\/Name>/);
  assert.ok(!fet.includes("<A&B>"));
});

test("i dati salvati tornano uguali, quelli rovinati si riparano", () => {
  const dati = datiEsempio();
  assert.deepEqual(normalizzaDati(JSON.parse(JSON.stringify(dati))), dati);
  const strani = normalizzaDati({
    impostazioni: { giorni: ["dom", "lun"], ore: 99 },
    classi: [{ nome: "  1A " }, { nome: "" }, null],
    docenti: [{ nome: "X", giornoLibero: "domenica", chiuse: ["lun-1", "dom-3", 4] }],
    lezioni: [{ materia: "Arte", classi: ["1A"], ore: "2" }, { materia: "", classi: ["1A"] }],
    regole: { bucheDocenti: { max: "7", attiva: 0 } },
  });
  assert.deepEqual(strani.impostazioni, { scuola: "", giorni: ["lun"], ore: 6 });
  assert.deepEqual(strani.classi, [{ nome: "1A", chiuse: [] }]);
  assert.deepEqual(strani.docenti, [{ nome: "X", giornoLibero: "", chiuse: ["lun-1"] }]);
  assert.deepEqual(strani.lezioni, [{ materia: "Arte", docenti: [], classi: ["1A"], ore: 2, divisione: "" }]);
  assert.deepEqual(strani.regole.bucheDocenti, { attiva: false, max: 7 });
  assert.deepEqual(normalizzaDati("rotto"), datiVuoti());
});

test("nome del file e riepilogo", () => {
  const dati = datiEsempio();
  assert.equal(nomeFileFet(dati), "scuola-di-prova.fet");
  dati.impostazioni.scuola = "I.C. «Città» 2026/27";
  assert.equal(nomeFileFet(dati), "i-c-citta-2026-27.fet");
  dati.impostazioni.scuola = "";
  assert.equal(nomeFileFet(dati), "orario.fet");
  assert.deepEqual(riepilogo(dati), { classi: 3, docenti: 12, lezioni: 33, ore: 90, attivita: 81 });
});
