// Test della logica dei residui. Si lanciano con
//   node --test tests/residui/
// oppure, insieme a tutti gli altri, con python -m unittest -v.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  datiVuoti, datiEsempio, nomeOra, leggiOrarioScuola, applicaScuola, residuiScuola,
  modelloScuola, tabellaPerSostituzioni, usaComeMio, giorniEffettivi, nuovoAnno, annoScolasticoDi, normalizzaDati, cambiaOreGiorno, settimana, calcola,
  residuoOra, leggiMinuti, formattaMinuti, inUnita, durataTipica, pasqua, festeNazionali,
  giorniFeriali, giorniSospesi, registraRecupero, eliminaRecupero, registroRecuperi,
  intervalliVuoti, cambiaIntervalli, durataIntervallo,
} from "../../web/residui/logica.js";

// L'esempio senza le due sorveglianze all'intervallo: per i test che guardano
// solo le ore di lezione (90 minuti a settimana).
function esempioSoloOre() {
  const dati = datiEsempio();
  dati.intervalli = intervalliVuoti(dati.impostazioni.intervalli.length);
  return dati;
}

// Il conto su dicembre 2026, senza sospensioni: 4 lunedì, 4 martedì (l'8 è
// l'Immacolata), 5 mercoledì, 5 giovedì, 3 venerdì (il 25 è Natale).
function dicembre(dati) {
  const imp = dati.impostazioni;
  Object.assign(imp, { inizio: "2026-12-01", fine: "2026-12-31" });
  imp.voci.forEach((v) => { v.dal = ""; v.al = ""; });
  return dati;
}

test("ogni ora da 55 minuti lascia 5 minuti da recuperare", () => {
  const dati = datiVuoti();
  assert.equal(residuoOra(dati.impostazioni, 1), 5);
  dati.impostazioni.durate[2] = 65;
  assert.equal(residuoOra(dati.impostazioni, 3), -5, "un'ora più lunga dà minuti a credito");
});

test("la settimana conta solo le caselle piene dei giorni di lezione", () => {
  const dati = esempioSoloOre();
  const s = settimana(dati);
  assert.equal(s.ore, 18);
  assert.equal(s.minuti, 90);
  assert.deepEqual(s.giorni.lun, { ore: 5, intervalli: 0, minuti: 25 });
  dati.orario.sab = ["1A", "1A", "", "", "", ""];
  assert.equal(settimana(dati).ore, 18, "il sabato non è tra i giorni di lezione");
  dati.orario.lun[0] = "   ";
  assert.equal(settimana(dati).ore, 17, "una casella di soli spazi è vuota");
});

test("durate diverse: le ore lunghe compensano quelle corte", () => {
  const dati = datiVuoti();
  dati.impostazioni.durate = [50, 55, 55, 55, 55, 65];
  dati.orario.lun = ["1A", "1A", "", "", "", "1A"];
  assert.equal(settimana(dati).minuti, 10 + 5 - 5);
});

test("giorni di scuola: feriali tra le date meno i giorni sospesi", () => {
  const dati = esempioSoloOre();
  const imp = dati.impostazioni;
  Object.assign(imp, { inizio: "2026-10-05", fine: "2027-06-08" });
  const g = giorniEffettivi(imp);
  // 177 giorni da lunedì a venerdì, meno 6 feste nazionali che cadono in settimana.
  assert.deepEqual([g.feriali, g.feste.length], [171, 6]);
  // Natale dal 23/12 al 6/1: 8 giorni di lezione (25/12, 1/1 e 6/1 sono feste);
  // Pasqua dal 25 al 30/3/2027: 3 (il 29 è Pasquetta); patrono lunedì 7/12: 1.
  assert.deepEqual(g.sospesi.map((s) => [s.giorni, s.stato]), [[8, "ok"], [3, "ok"], [1, "ok"], [0, "vuota"], [0, "vuota"]]);
  assert.deepEqual([g.tolti, g.effettivi], [12, 159]);
  assert.deepEqual(g.perGiorno.lun, { feriali: 35, tolti: 3, effettivi: 32 });
  assert.deepEqual(g.perGiorno.ven, { feriali: 33, tolti: 1, effettivi: 32 });
  dati.impostazioni.giorni.push("sab");
  assert.equal(giorniEffettivi(imp).feriali, 171 + 35 - 2, "35 sabati, tolti Santo Stefano e il 1° maggio");
});

test("sospensioni: un lunedì saltato toglie il residuo del lunedì, un venerdì quello del venerdì", () => {
  const dati = dicembre(esempioSoloOre()); // lunedì 25 minuti, venerdì 15
  const prima = calcola(dati).totale;
  assert.equal(prima, 25 * 4 + 20 * 4 + 15 * 5 + 15 * 5 + 15 * 3);
  Object.assign(dati.impostazioni.voci[2], { dal: "2026-12-07" }); // lunedì, un giorno solo
  assert.equal(calcola(dati).totale, prima - 25);
  Object.assign(dati.impostazioni.voci[2], { dal: "2026-12-04" }); // venerdì
  assert.equal(calcola(dati).totale, prima - 15);
  const lun = calcola(dati).righe.find((r) => r.giorno === "lun");
  assert.deepEqual([lun.volte, lun.minuti], [4, 100]);
});

test("sospensioni: dentro il periodo, senza feste, domeniche e giorni già contati", () => {
  const imp = dicembre(datiVuoti()).impostazioni;
  imp.voci[0] = { voce: "Natale", dal: "2026-12-23", al: "2027-01-06" };   // 23, 24, 28-31
  imp.voci[1] = { voce: "Doppione", dal: "2026-12-24", al: "2026-12-28" }; // già nel Natale
  imp.voci[2] = { voce: "Fuori", dal: "2027-02-15", al: "2027-02-16" };
  imp.voci[3] = { voce: "Rovescio", dal: "2026-12-10", al: "2026-12-09" };
  imp.voci[4] = { voce: "Domenica", dal: "2026-12-13", al: "" };
  assert.deepEqual(giorniSospesi(imp).map((s) => [s.giorni, s.stato]),
    [[6, "ok"], [0, "ok"], [0, "fuori"], [0, "errore"], [0, "ok"]]);
  assert.deepEqual(giorniSospesi(imp)[0].conteggio, { lun: 1, mar: 1, mer: 2, gio: 2, ven: 0 });
});

test("giorni di scuola mancanti: il conto non è valido", () => {
  const dati = datiVuoti();
  assert.equal(calcola(dati).valido, false, "senza date");
  Object.assign(dati.impostazioni, { inizio: "2027-06-08", fine: "2026-10-05" });
  assert.equal(giorniEffettivi(dati.impostazioni).date, false, "fine prima dell'inizio");
  Object.assign(dati.impostazioni, { inizio: "2026-12-01", fine: "2026-12-02" });
  Object.assign(dati.impostazioni.voci[0], { dal: "2026-11-30", al: "2026-12-05" });
  assert.equal(giorniEffettivi(dati.impostazioni).effettivi, 0, "tutto sospeso");
  assert.equal(calcola(dati).valido, false);
});

test("nuovo anno: orario tenuto, recuperi e giorni azzerati", () => {
  const dati = esempioSoloOre();
  dati.impostazioni.anno = "2026/27";
  registraRecupero(dati, { data: "2026-10-20", minuti: 55 });
  nuovoAnno(dati);
  assert.equal(dati.impostazioni.anno, "2027/28");
  assert.deepEqual([dati.impostazioni.inizio, dati.impostazioni.fine], ["", ""]);
  assert.ok(dati.impostazioni.voci.every((v) => v.dal === "" && v.al === ""));
  assert.equal(dati.impostazioni.voci[0].voce, "Vacanze di Natale");
  assert.equal(dati.recuperi.length, 0);
  assert.equal(settimana(dati).ore, 18);
  assert.equal(annoScolasticoDi("2027-03-10"), "2026/27");
  assert.equal(annoScolasticoDi("2027-09-01"), "2027/28");
});

test("Pasqua e feste nazionali", () => {
  assert.equal(pasqua(2024), "2024-03-31");
  assert.equal(pasqua(2026), "2026-04-05");
  assert.equal(pasqua(2027), "2027-03-28");
  assert.equal(festeNazionali(2027)["2027-03-29"], "Lunedì dell'Angelo");
  assert.equal(festeNazionali(2026)["2026-12-08"], "Immacolata");
});

test("giorni feriali: solo i giorni di lezione, tolte le feste nazionali", () => {
  const imp = { ...datiVuoti().impostazioni, inizio: "2026-12-01", fine: "2026-12-31" };
  const f = giorniFeriali(imp);
  // Dicembre 2026: 23 giorni da lunedì a venerdì, meno l'Immacolata (mar 8) e
  // Natale (ven 25); Santo Stefano è sabato.
  assert.equal(f.giorni, 21);
  assert.deepEqual(f.conteggio, { lun: 4, mar: 4, mer: 5, gio: 5, ven: 3 });
  assert.deepEqual(f.feste.map((x) => x.nome), ["Immacolata", "Natale"]);
  imp.giorni = [...imp.giorni, "sab"];
  assert.equal(giorniFeriali(imp).giorni, 27 - 3, "con il sabato anche Santo Stefano");
});

test("minuti scritti in tanti modi", () => {
  assert.equal(leggiMinuti("55"), 55);
  assert.equal(leggiMinuti("1h"), 60);
  assert.equal(leggiMinuti("1 h 30"), 90);
  assert.equal(leggiMinuti("1:50"), 110);
  assert.equal(leggiMinuti("1,5 h"), 90);
  assert.equal(leggiMinuti("50'"), 50);
  assert.equal(leggiMinuti("boh"), 0);
  assert.equal(formattaMinuti(-65), "−1 h 5 min");
  assert.equal(formattaMinuti(55, true), "+55 min");
});

test("in ore della durata tipica", () => {
  assert.deepEqual(inUnita(135, 55), { ore: 2, resto: 25 });
  assert.equal(durataTipica({ oreGiorno: 4, durate: [60, 55, 55, 50] }), 55);
});

test("recuperi: saldo e registro con quanto resta", () => {
  const dati = dicembre(esempioSoloOre());
  registraRecupero(dati, { data: "2026-11-05", minuti: 90, causale: "uscita didattica" });
  const n = registraRecupero(dati, { data: "2026-10-20", minuti: 55, causale: "supplenza" });
  const c = calcola(dati);
  assert.equal(c.recuperati, 145);
  assert.equal(c.saldo, 375 - 145);
  const reg = registroRecuperi(dati, c.totale);
  assert.deepEqual(reg.map((r) => [r.data, r.resta]), [["2026-11-05", 230], ["2026-10-20", 320]]);
  eliminaRecupero(dati, n);
  assert.equal(calcola(dati).recuperati, 90);
  assert.throws(() => registraRecupero(dati, { data: "2026-10-20", minuti: 0 }));
  assert.throws(() => registraRecupero(dati, { data: "", minuti: 30 }));
});

test("cambiare le ore al giorno tiene orario e durate", () => {
  const dati = esempioSoloOre();
  dati.impostazioni.durate[8] = 50;
  cambiaOreGiorno(dati, 10);
  assert.deepEqual(dati.impostazioni.durate, [55, 55, 55, 55, 55, 55, 55, 55, 50, 50], "la nuova ora copia l'ultima");
  cambiaOreGiorno(dati, 8);
  assert.equal(dati.orario.lun.length, 8);
  assert.equal(dati.orario.lun[5], "3C");
  cambiaOreGiorno(dati, 4);
  assert.equal(settimana(dati).ore, 14);
});

test("normalizzazione di un backup", () => {
  const dati = esempioSoloOre();
  registraRecupero(dati, { data: "2026-10-20", minuti: 55, causale: "supplenza" });
  assert.deepEqual(normalizzaDati(JSON.parse(JSON.stringify(dati))), dati);
  const strani = normalizzaDati({
    impostazioni: { giorni: ["dom"], oreGiorno: 99, durate: [0, "x"], periodo: "calendario", settimane: 33 },
    orario: { lun: ["1A"] }, recuperi: [{ data: "ieri", minuti: 5 }],
  });
  assert.deepEqual(strani.impostazioni.giorni, ["lun", "mar", "mer", "gio", "ven"]);
  assert.equal(strani.impostazioni.oreGiorno, 12);
  assert.equal(strani.impostazioni.durate[0], 55);
  assert.equal(strani.impostazioni.periodo, undefined, "i vecchi modi di contare spariscono");
  assert.equal(strani.impostazioni.settimane, undefined);
  assert.equal(strani.impostazioni.voci.length, 5, "senza voci tornano quelle predefinite");
  assert.equal(strani.recuperi.length, 0);
  assert.throws(() => normalizzaDati({ altro: 1 }));
});

test("mensa e pomeriggio: 9 ore di partenza, la 7ª è la mensa", () => {
  const dati = datiVuoti();
  assert.equal(dati.impostazioni.oreGiorno, 9);
  assert.equal(dati.orario.lun.length, 9);
  assert.equal(nomeOra(dati.impostazioni, 7), "mensa");
  assert.equal(nomeOra(dati.impostazioni, 8), "8ª");
  // Rientro del martedì: mensa e due ore del pomeriggio contano come le altre.
  dati.orario.mar = ["1A", "", "", "", "", "", "1A", "1A", "2B"];
  assert.deepEqual(settimana(dati).giorni.mar, { ore: 4, intervalli: 0, minuti: 20 });
  dati.impostazioni.durate[6] = 60;
  assert.equal(settimana(dati).giorni.mar.minuti, 15, "una mensa da 60 minuti non lascia residuo");
});

test("i dati della prima versione (6 ore) si allungano fino alla 9ª", () => {
  const vecchi = esempioSoloOre();
  vecchi.impostazioni.oreGiorno = 6;
  vecchi.impostazioni.durate = Array(6).fill(55);
  delete vecchi.impostazioni.oraMensa;
  for (const g in vecchi.orario) vecchi.orario[g] = vecchi.orario[g].slice(0, 6);
  const dati = normalizzaDati(JSON.parse(JSON.stringify(vecchi)));
  assert.equal(dati.impostazioni.oreGiorno, 9);
  assert.equal(dati.impostazioni.oraMensa, 7);
  assert.equal(dati.orario.lun.length, 9);
  assert.equal(settimana(dati).ore, 18, "il conto non cambia");
});

// Lo stesso modello dell'orario delle sostituzioni, con mensa, intervallo e
// pomeriggio.
const ORARIO_SCUOLA = [
  "Docente\tLun 1\tLun 2\tLun intervallo 1\tLun 7 (mensa)\tLun 8\tMar 1",
  "B. C.\t1A\t2B MAT\tcortile\tMensa 2A\t2A\tD",
  "A. R.\t\t3C\t\t\t\t1A",
].join("\n");

test("tutta la scuola: si legge il modello delle sostituzioni", () => {
  const dati = esempioSoloOre();
  const letti = leggiOrarioScuola(ORARIO_SCUOLA, dati.impostazioni);
  assert.deepEqual(letti.avvisi, [], "l'intervallo si legge senza avvisi");
  assert.deepEqual(letti.docenti.map((d) => d.nome), ["B. C.", "A. R."]);
  assert.deepEqual(letti.docenti[0].orario.lun.slice(0, 9), ["1A", "2B", "", "", "", "", "2A", "2A", ""]);
  assert.equal(letti.docenti[0].orario.mar[0], "D");
});

test("tutta la scuola: residui di ogni docente con le impostazioni della pagina", () => {
  const dati = dicembre(esempioSoloOre());
  applicaScuola(dati, leggiOrarioScuola(ORARIO_SCUOLA, dati.impostazioni), "2026-12-11");
  assert.equal(dati.scuola.data, "2026-12-11");
  const r = residuiScuola(dati);
  assert.deepEqual(r.righe.map((x) => [x.nome, x.ore, x.intervalli, x.settimana, x.totale]), [
    ["A. R.", 2, 0, 10, 40], // in ordine alfabetico; 4 lunedì e 4 martedì
    // mensa e 8ª contano, la D pure; il 1° intervallo sorvegliato toglie 10 minuti
    ["B. C.", 5, 1, 15, 60],
  ]);
  assert.equal(r.totale, 100);
  assert.ok(r.valido);
  dati.impostazioni.durate[6] = 60; // mensa da 60 minuti
  assert.equal(residuiScuola(dati).righe[1].settimana, 10);
});

test("tutta la scuola: modello, tabella per le sostituzioni, usa come mio", () => {
  const dati = dicembre(esempioSoloOre());
  applicaScuola(dati, leggiOrarioScuola(ORARIO_SCUOLA, dati.impostazioni));
  const modello = modelloScuola(dati);
  assert.deepEqual(modello[0].slice(0, 12), ["Docente", "Lun 1", "Lun 2", "Lun intervallo 1", "Lun 3", "Lun 4",
    "Lun intervallo 2", "Lun 5", "Lun 6", "Lun 7 (mensa)", "Lun 8", "Lun 9"]);
  assert.equal(modello[0].length, 1 + 5 * (9 + 2));
  assert.deepEqual(modello[2].slice(0, 4), ["B. C.", "1A", "2B", "CORTILE"]);
  // Riletto, il modello dà lo stesso orario.
  const riletto = leggiOrarioScuola(modello.map((r) => r.join("\t")).join("\n"), dati.impostazioni);
  assert.deepEqual(riletto.docenti.map((d) => [d.orario, d.intervalli]),
    dati.scuola.docenti.map((d) => [d.orario, d.intervalli]));
  assert.deepEqual(tabellaPerSostituzioni(dati), [
    ["Docente", "Ore da recuperare (ore:minuti)"], ["A. R.", "0:40"], ["B. C.", "1:00"],
  ]);
  usaComeMio(dati, 1);
  assert.equal(settimana(dati).ore, 5);
  assert.equal(settimana(dati).intervalli, 1, "anche le sorveglianze diventano mie");
});

test("tutta la scuola: un file con più ore allunga le ore al giorno", () => {
  const dati = esempioSoloOre();
  applicaScuola(dati, leggiOrarioScuola("Docente;Lun 10\nA. R.;1A", dati.impostazioni));
  assert.equal(dati.impostazioni.oreGiorno, 10);
  assert.equal(dati.orario.lun.length, 10);
  assert.equal(dati.scuola.docenti[0].orario.lun[9], "1A");
  const copia = normalizzaDati(JSON.parse(JSON.stringify(dati)));
  assert.deepEqual(copia.scuola, dati.scuola, "l'elenco della scuola resta nel backup");
});

test("intervalli: ogni sorveglianza toglie la durata dell'intervallo", () => {
  const dati = datiEsempio(); // 18 ore e 2 sorveglianze
  const s = settimana(dati);
  assert.equal(s.intervalli, 2);
  assert.equal(s.minuti, 18 * 5 - 2 * 10);
  assert.deepEqual(s.giorni.lun, { ore: 5, intervalli: 1, minuti: 15 });
  dati.impostazioni.durateIntervalli[1] = 15;
  assert.equal(settimana(dati).minuti, 90 - 10 - 15);
  assert.equal(durataIntervallo(dati.impostazioni, 0), 10);
  // Senza ore, solo sorveglianze: i minuti vanno a credito.
  const vuoti = datiVuoti();
  vuoti.intervalli.mar[0] = "2B";
  assert.equal(settimana(vuoti).minuti, -10);
});

test("intervalli: cambiarli tiene sorveglianze e durate attaccate alla stessa ora", () => {
  const dati = datiEsempio();
  dati.impostazioni.durateIntervalli = [10, 15];
  cambiaIntervalli(dati, "4, 3, 4");
  assert.deepEqual(dati.impostazioni.intervalli, [3, 4]);
  assert.deepEqual(dati.impostazioni.durateIntervalli, [10, 15], "il nuovo dopo la 3ª parte da 10");
  assert.deepEqual(dati.intervalli.gio, ["", "cortile"]);
  assert.deepEqual(dati.intervalli.lun, ["", ""], "dopo la 2ª non c'è più intervallo");
  cambiaIntervalli(dati, "");
  assert.equal(settimana(dati).intervalli, 0);
  cambiaIntervalli(dati, "9, 12");
  assert.deepEqual(dati.impostazioni.intervalli, [], "dopo l'ultima ora non c'è intervallo");
});

test("intervalli: i dati senza intervalli prendono quelli di partenza, vuoti", () => {
  const vecchi = esempioSoloOre();
  delete vecchi.impostazioni.intervalli;
  delete vecchi.impostazioni.durateIntervalli;
  delete vecchi.intervalli;
  const dati = normalizzaDati(JSON.parse(JSON.stringify(vecchi)));
  assert.deepEqual(dati.impostazioni.intervalli, [2, 4]);
  assert.deepEqual(dati.impostazioni.durateIntervalli, [10, 10]);
  assert.equal(settimana(dati).minuti, 90, "il conto non cambia");
  const copia = datiEsempio();
  assert.deepEqual(normalizzaDati(JSON.parse(JSON.stringify(copia))), copia);
});
