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
  oreDiSpazio, postiSpazio, auleDi, settimanaLunga, SETTIMANA_CORTA,
  oreGiorno, pomeriggiChiusi, chiuseClasse, cambiaRientriScuola, cambiaTempo, aTempoProlungato,
  diMensa, giorniOreMensa, mensaDaCoprire,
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
  assert.deepEqual(strani.impostazioni, {
    scuola: "", giorni: SETTIMANA_CORTA, ore: 6, prolungato: false, orePomeriggio: 3, giorniRientro: [], mensa: true,
  });
  assert.deepEqual(strani.classi, [{ nome: "1A", chiuse: [], prolungato: false, rientri: [] }]);
  assert.deepEqual(strani.docenti, [{ nome: "X", giornoLibero: "", chiuse: ["lun-1"], oreServizio: 0 }]);
  assert.deepEqual(strani.lezioni, [{ materia: "Arte", docenti: [], classi: ["1A"], ore: 2, divisione: "", spazio: "", giorni: [] }]);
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
  assert.deepEqual(riepilogo(dati), { classi: 3, docenti: 12, lezioni: 33, ore: 90, attivita: 81, spazi: 2 });
});

test("la settimana è corta o lunga, nient'altro", () => {
  const conSabato = normalizzaDati({ impostazioni: { giorni: ["lun", "sab"] } });
  assert.deepEqual(conSabato.impostazioni.giorni, ["lun", "mar", "mer", "gio", "ven", "sab"]);
  assert.equal(settimanaLunga(conSabato.impostazioni), true);
  const senza = normalizzaDati({ impostazioni: { giorni: ["mar", "gio"] } });
  assert.deepEqual(senza.impostazioni.giorni, SETTIMANA_CORTA);
  assert.equal(settimanaLunga(senza.impostazioni), false);
});

test("spazi: ore usate, ore disponibili, aule per FET", () => {
  const dati = datiEsempio();
  const palestra = dati.spazi[0];
  assert.equal(oreDiSpazio(dati, "Palestra"), 6);
  assert.equal(postiSpazio(dati, palestra), 24, "chiusa il mercoledì: 4 giorni da 6 ore");
  palestra.posti = 2;
  assert.equal(postiSpazio(dati, palestra), 48);
  assert.deepEqual(auleDi(palestra), ["Palestra (1)", "Palestra (2)"]);
  assert.deepEqual(auleDi(dati.spazi[1]), ["Aula di informatica"]);
});

test("spazi: rinominare, eliminare, aggiungere una cattedra", () => {
  const dati = datiEsempio();
  rinomina(dati, "spazi", "Palestra", "Palestra comunale");
  assert.equal(oreDiSpazio(dati, "Palestra comunale"), 6);
  assert.throws(() => rinomina(dati, "spazi", "Palestra comunale", "aula di informatica"), /Esiste già uno spazio/);
  assert.throws(() => aggiungiCattedra(dati, { materia: "Musica", docenti: ["C. N."], classi: ["1A"], ore: 1, spazio: "Aula di musica" }),
    /Lo spazio «Aula di musica» non c'è/);
  assert.equal(aggiungiNomi(dati, "spazi", "Aula di musica"), 1);
  assert.deepEqual(dati.spazi.at(-1), { nome: "Aula di musica", posti: 1, chiuse: [] });
  aggiungiCattedra(dati, { materia: "Coro", docenti: ["C. N."], classi: ["1A", "2A"], ore: 1, spazio: "Aula di musica", insieme: true });
  assert.equal(dati.lezioni.at(-1).spazio, "Aula di musica");
  elimina(dati, "spazi", "Palestra comunale");
  assert.ok(dati.lezioni.filter((l) => l.materia === "Scienze motorie").every((l) => l.spazio === ""));
  assert.equal(dati.lezioni.filter((l) => l.materia === "Scienze motorie").length, 3, "le lezioni restano");
});

test("spazi: i controlli trovano lo spazio che non basta", () => {
  const dati = datiEsempio();
  dati.spazi[0].chiuse = ["lun", "mar", "mer", "gio"].flatMap((g) => slotDelGiorno(g, 6)).concat(["ven-1"]);
  let { errori } = controlla(dati);
  assert.ok(errori.includes("Palestra: servono 6 ore ma è disponibile per 5."), errori);
  dati.spazi[0].posti = 2;
  ({ errori } = controlla(dati));
  assert.deepEqual(errori, []);
  dati.lezioni[0].spazio = "Cortile";
  assert.ok(controlla(dati).errori.some((e) => e.includes("lo spazio Cortile non è nell'elenco")));
  dati.lezioni[0].spazio = "";
  dati.spazi.push({ nome: "Laboratorio", posti: 1, chiuse: [] });
  assert.ok(controlla(dati).avvisi.includes("Laboratorio: nessuna lezione lo usa."));
});

test("spazi nel file .fet: aule, chiusure e lezioni nelle aule giuste", () => {
  const dati = datiEsempio();
  dati.spazi[0].posti = 2;
  const fet = generaFet(dati);
  const aule = blocchi(blocchi(fet, "Rooms_List")[0], "Room");
  assert.equal(aule.length, 3);
  assert.match(aule[0], /<Name>Palestra \(1\)<\/Name>\n\t<Building><\/Building>\n\t<Capacity>30000<\/Capacity>\n\t<Virtual>false<\/Virtual>/);
  const chiusure = blocchi(fet, "ConstraintRoomNotAvailableTimes");
  assert.equal(chiusure.length, 2, "una per ciascuna aula della palestra");
  assert.match(chiusure[1], /<Room>Palestra \(2\)<\/Room>\n\t<Number_of_Not_Available_Times>6</);
  const preferite = blocchi(fet, "ConstraintActivityPreferredRooms");
  assert.equal(preferite.length, 12, "Scienze motorie e Tecnologia: 2 lezioni per 3 classi ciascuna");
  assert.match(preferite[0], /<Number_of_Preferred_Rooms>1<\/Number_of_Preferred_Rooms>\n\t<Preferred_Room>Aula di informatica</);
  assert.match(preferite[6], /<Number_of_Preferred_Rooms>2<\/Number_of_Preferred_Rooms>\n\t<Preferred_Room>Palestra \(1\)<\/Preferred_Room>\n\t<Preferred_Room>Palestra \(2\)</);
  assert.match(fet, /<Space_Constraints_List>\n<ConstraintBasicCompulsorySpace>/);
});

// La scuola d'esempio con il tempo prolungato: rientri lunedì e mercoledì, 3 ore.
function conProlungato() {
  const dati = datiEsempio();
  Object.assign(dati.impostazioni, { prolungato: true, orePomeriggio: 3, giorniRientro: ["lun", "mer"] });
  return dati;
}

test("tempo prolungato: 30 ore il normale, 36 il prolungato", () => {
  const dati = conProlungato();
  assert.equal(oreGiorno(dati.impostazioni), 9);
  const [normale, , lunga] = dati.classi;
  cambiaTempo(dati, lunga, true);
  assert.deepEqual(lunga.rientri, ["lun", "mer"], "prende i rientri della scuola");
  assert.equal(postiClasse(dati, normale), 30);
  assert.equal(postiClasse(dati, lunga), 36);
  assert.equal(pomeriggiChiusi(dati, normale).length, 15, "tutti i pomeriggi chiusi");
  assert.deepEqual(pomeriggiChiusi(dati, lunga), ["mar-7", "mar-8", "mar-9", "gio-7", "gio-8", "gio-9", "ven-7", "ven-8", "ven-9"]);
  // Una classe con giorni suoi.
  lunga.rientri = ["mar", "gio"];
  assert.ok(chiuseClasse(dati, lunga).includes("lun-7"));
  assert.ok(!chiuseClasse(dati, lunga).includes("gio-9"));
  // Senza prolungato nella scuola, la classe torna al normale e la griglia al solo mattino.
  dati.impostazioni.prolungato = false;
  assert.equal(aTempoProlungato(dati, lunga), false);
  assert.equal(postiClasse(dati, lunga), 30);
  assert.equal(oreGiorno(dati.impostazioni), 6);
});

test("tempo prolungato: le chiusure a mano si sommano ai pomeriggi, senza doppioni", () => {
  const dati = conProlungato();
  const c = dati.classi[0];
  c.chiuse = ["ven-6", "lun-8"];
  assert.equal(chiuseClasse(dati, c).length, 16, "15 pomeriggi + venerdì alla 6ª; lun-8 è già un pomeriggio chiuso");
  assert.equal(postiClasse(dati, c), 29);
});

test("tempo prolungato: cambiare i rientri della scuola", () => {
  const dati = conProlungato();
  cambiaTempo(dati, dati.classi[1], true);
  cambiaTempo(dati, dati.classi[2], true);
  dati.classi[2].rientri = ["gio"];
  cambiaRientriScuola(dati, ["mar", "gio"]);
  assert.deepEqual(dati.impostazioni.giorniRientro, ["mar", "gio"]);
  assert.deepEqual(dati.classi[1].rientri, ["mar", "gio"], "seguiva la scuola: si aggiorna");
  assert.deepEqual(dati.classi[2].rientri, ["gio"], "aveva giorni suoi: li tiene");
  assert.deepEqual(dati.classi[0].rientri, [], "a tempo normale: non cambia");
  cambiaTempo(dati, dati.classi[1], false);
  cambiaTempo(dati, dati.classi[1], true);
  assert.deepEqual(dati.classi[1].rientri, ["mar", "gio"], "ripassando al prolungato tiene i suoi giorni");
});

test("tempo prolungato: aggiungere classi già a prolungato", () => {
  const dati = conProlungato();
  aggiungiNomi(dati, "classi", "1B, 2B", { prolungato: true });
  assert.deepEqual(dati.classi.at(-1), { nome: "2B", chiuse: [], prolungato: true, rientri: ["lun", "mer"] });
});

test("tempo prolungato: controlli e file per FET", () => {
  const dati = conProlungato();
  const terza = dati.classi[2];
  cambiaTempo(dati, terza, true);
  let { errori, avvisi } = controlla(dati);
  assert.ok(avvisi.includes("3A: 30 ore di lezione su 36 ore di scuola. Senza ore buche, 6 ore resteranno libere in fondo a qualche giornata."), avvisi);
  aggiungiCattedra(dati, { materia: "Laboratorio", docenti: ["P. F."], classi: ["3A"], ore: 4, divisione: "2+2" });
  aggiungiCattedra(dati, { materia: "Mensa", docenti: ["A. V."], classi: ["3A"], ore: 2 });
  ({ errori, avvisi } = controlla(dati));
  assert.ok(avvisi.includes("P. F.: 10 ore di lezione ma 6 di servizio: controlla le cattedre, a meno che siano ore eccedenti."));
  dati.docenti.find((d) => d.nome === "P. F.").oreServizio = 10;
  dati.docenti.find((d) => d.nome === "A. V.").oreServizio = 20;
  ({ errori, avvisi } = controlla(dati));
  assert.deepEqual(errori, []);
  assert.deepEqual(avvisi, []);
  const fet = generaFet(dati);
  assert.match(fet, /<Number_of_Hours>9<\/Number_of_Hours>/);
  assert.match(fet, /<Name>9ª<\/Name>/);
  const classi = blocchi(fet, "ConstraintStudentsSetNotAvailableTimes");
  assert.equal(classi.length, 3, "anche le classi senza chiusure a mano hanno i pomeriggi chiusi");
  assert.match(classi[0], /<Students>1A<\/Students>\n\t<Number_of_Not_Available_Times>15</);
  assert.match(classi[2], /<Students>3A<\/Students>\n\t<Number_of_Not_Available_Times>9</);
  const mensa = blocchi(fet, "ConstraintActivityPreferredStartingTimes");
  assert.equal(mensa.length, 2, "un vincolo per ciascuna delle due ore di mensa");
  for (const v of mensa) {
    assert.match(v, /<Number_of_Preferred_Starting_Times>2</);
    assert.match(v, /<Preferred_Starting_Day>Lunedì<\/Preferred_Starting_Day>\n\t\t<Preferred_Starting_Hour>7ª</);
    assert.match(v, /<Preferred_Starting_Day>Mercoledì<\/Preferred_Starting_Day>\n\t\t<Preferred_Starting_Hour>7ª</);
  }
  terza.rientri = [];
  assert.ok(controlla(dati).avvisi.some((a) => a.startsWith("3A è a tempo prolungato ma non ha giorni di rientro")));
});

test("mensa: un'ora per rientro, con un docente, solo per il prolungato", () => {
  const dati = conProlungato();
  const terza = dati.classi[2];
  cambiaTempo(dati, terza, true);
  const errori = () => controlla(dati).errori;
  assert.ok(errori().includes("3A: 2 rientri ma 0 ore di mensa. Nella scheda Cattedre aggiungi la materia «Mensa» "
    + "con il docente che sorveglia, un'ora per ogni rientro."), errori());
  aggiungiCattedra(dati, { materia: "mensa", docenti: ["A. V."], classi: ["3A"], ore: 3 });
  const lezione = dati.lezioni.at(-1);
  assert.ok(diMensa(dati, lezione), "la materia si riconosce anche in minuscolo");
  assert.deepEqual(divisioneDi(lezione, dati), [1, 1, 1], "sempre un'ora alla volta");
  assert.ok(errori().includes("3A: 3 ore di mensa ma solo 2 rientri: la mensa è una sola ora per rientro."));
  lezione.ore = 2;
  assert.ok(!errori().some((e) => e.includes("mensa")));
  lezione.classi.push("1A");
  assert.ok(errori().includes("mensa in 3A, 1A: 1A è a tempo normale e non ha la mensa."));
  // Senza la mensa nelle impostazioni, «Mensa» è una materia come le altre.
  dati.impostazioni.mensa = false;
  assert.equal(diMensa(dati, lezione), false);
  assert.ok(!errori().some((e) => e.includes("mensa")));
  assert.doesNotMatch(generaFet(dati), /ConstraintActivityPreferredStartingTimes/);
});

test("mensa: chi la fa in un giorno già stabilito", () => {
  const dati = conProlungato();
  const terza = dati.classi[2];
  cambiaTempo(dati, terza, true);
  aggiungiCattedra(dati, { materia: "Mensa", docenti: ["A. V."], classi: ["3A"], ore: 1, giorni: ["mer"] });
  aggiungiCattedra(dati, { materia: "Mensa", docenti: ["L. B."], classi: ["3A"], ore: 1 });
  const [av, lb] = dati.lezioni.slice(-2);
  assert.deepEqual(giorniOreMensa(dati, av), [["mer"]], "A. V. il mercoledì");
  assert.deepEqual(giorniOreMensa(dati, lb), [["lun", "mer"]], "l'altra la sceglie FET");
  const errori = () => controlla(dati).errori.filter((e) => /mensa|rientro|disponibile/.test(e));
  assert.deepEqual(errori(), []);
  const fet = generaFet(dati);
  const vincoli = blocchi(fet, "ConstraintActivityPreferredStartingTimes");
  assert.match(vincoli[0], /<Number_of_Preferred_Starting_Times>1</);
  assert.match(vincoli[0], /<Preferred_Starting_Day>Mercoledì</);
  assert.match(vincoli[1], /<Number_of_Preferred_Starting_Times>2</);
  // Gli errori: due ore lo stesso giorno, un giorno senza rientro, il docente non c'è.
  lb.giorni = ["mer"];
  assert.ok(errori().includes("3A: due ore di mensa stabilite mercoledì."));
  lb.giorni = ["gio"];
  assert.ok(errori().includes("Mensa in 3A: giovedì non è un giorno di rientro."));
  lb.giorni = ["lun"];
  dati.docenti.find((d) => d.nome === "L. B.").chiuse.push("lun-7");
  assert.ok(errori().includes("Mensa in 3A: L. B. non è disponibile lunedì all'ora di mensa."));
  lb.giorni = ["lun", "mer"];
  assert.ok(errori().includes("Mensa in 3A: 2 giorni scelti ma 1 ora di mensa."));
});

test("mensa: senza docente, da coprire dopo con i residui", () => {
  const dati = conProlungato();
  cambiaTempo(dati, dati.classi[2], true);
  aggiungiCattedra(dati, { materia: "Mensa", docenti: ["A. V."], classi: ["3A"], ore: 1, giorni: ["lun"] });
  aggiungiCattedra(dati, { materia: "Mensa", docenti: [], classi: ["3A"], ore: 1 });
  const vuota = dati.lezioni.at(-1);
  assert.ok(mensaDaCoprire(dati, vuota));
  const { errori, avvisi } = controlla(dati);
  assert.ok(!errori.some((e) => /mensa|Mensa/.test(e)), errori);
  assert.ok(!avvisi.some((a) => a.includes("non ha un docente")), "non è una dimenticanza");
  // Nel file per FET l'ora c'è, senza docente: la classe resta occupata.
  const attivita = blocchi(generaFet(dati), "Activity").filter((a) => a.includes("<Subject>Mensa</Subject>"));
  assert.equal(attivita.length, 2);
  assert.doesNotMatch(attivita[1], /<Teacher>/);
  // Le altre materie, invece, un docente lo vogliono.
  assert.throws(() => aggiungiCattedra(dati, { materia: "Arte", docenti: [], classi: ["3A"], ore: 1 }), /almeno un docente/);
});

test("ore di servizio: 18 di cattedra, meno per uno spezzone", () => {
  const dati = datiEsempio();
  assert.ok(dati.docenti.every((d) => d.oreServizio === oreDiDocente(dati, d.nome)), "nell'esempio tornano tutte");
  aggiungiNomi(dati, "docenti", "N. U.");
  aggiungiNomi(dati, "docenti", "S. P.", { oreServizio: "9" });
  assert.equal(dati.docenti.at(-2).oreServizio, 18, "di base la cattedra intera");
  assert.equal(dati.docenti.at(-1).oreServizio, 9, "lo spezzone");
  aggiungiCattedra(dati, { materia: "Matematica", docenti: ["S. P."], classi: ["1A"], ore: 6 });
  const avvisi = () => controlla(dati).avvisi;
  assert.ok(avvisi().includes("S. P.: 6 ore di lezione su 9 di servizio: mancano 3 ore (altre classi, mensa o ore a disposizione)."));
  dati.docenti.at(-1).oreServizio = 5;
  assert.ok(avvisi().includes("S. P.: 6 ore di lezione ma 5 di servizio: controlla le cattedre, a meno che siano ore eccedenti."));
  dati.docenti.at(-1).oreServizio = 0;
  assert.ok(!avvisi().some((a) => a.startsWith("S. P.")), "senza ore di servizio nessun conto");
  assert.equal(normalizzaDati({ docenti: [{ nome: "Z", oreServizio: 99 }] }).docenti[0].oreServizio, 0);
});
