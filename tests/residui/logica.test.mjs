// Test della logica dei residui. Si lanciano con
//   node --test tests/residui/
// oppure, insieme a tutti gli altri, con python -m unittest -v.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  datiVuoti, datiEsempio, nomeOra, leggiOrarioScuola, applicaScuola, residuiScuola,
  modelloScuola, tabellaPerSostituzioni, usaComeMio, giorniEffettivi, nuovoAnno, annoScolasticoDi, normalizzaDati, cambiaOreGiorno, settimana, calcola,
  residuoOra, leggiMinuti, formattaMinuti, inUnita, durataTipica, pasqua, festeNazionali,
  leggiData, leggiSospensioni, giorniDiLezione, registraRecupero, eliminaRecupero, registroRecuperi,
  intervalliVuoti, cambiaIntervalli, durataIntervallo, giorniNelPeriodo,
} from "../../web/residui/logica.js";

// L'esempio senza le due sorveglianze all'intervallo: per i test che guardano
// solo le ore di lezione (90 minuti a settimana).
function esempioSoloOre() {
  const dati = datiEsempio();
  dati.intervalli = intervalliVuoti(dati.impostazioni.intervalli.length);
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

test("giorni di scuola: previsti meno sospensioni, in settimane equivalenti", () => {
  const dati = esempioSoloOre();
  const g = giorniEffettivi(dati.impostazioni);
  assert.deepEqual(g, { previsti: 172, tolti: 3, effettivi: 169, settimane: 169 / 5, valido: true });
  const c = calcola(dati);
  assert.equal(c.totale, Math.round(90 * 169 / 5), "90 min × 33,8 settimane");
  assert.equal(formattaMinuti(c.totale), "50 h 42 min");
  dati.impostazioni.giorni.push("sab");
  assert.equal(giorniEffettivi(dati.impostazioni).settimane, 169 / 6, "la settimana lunga ha 6 giorni");
});

test("giorni di scuola mancanti: il conto non è valido", () => {
  const dati = datiVuoti();
  assert.equal(dati.impostazioni.periodo, "giorni");
  assert.equal(calcola(dati).valido, false);
  dati.impostazioni.giorniLezione = 2;
  dati.impostazioni.voci[0].giorni = 5;
  assert.equal(giorniEffettivi(dati.impostazioni).effettivi, 0, "mai sotto zero");
});

test("nuovo anno: orario tenuto, recuperi e giorni azzerati", () => {
  const dati = esempioSoloOre();
  dati.impostazioni.anno = "2026/27";
  registraRecupero(dati, { data: "2026-10-20", minuti: 55 });
  nuovoAnno(dati);
  assert.equal(dati.impostazioni.anno, "2027/28");
  assert.equal(dati.impostazioni.giorniLezione, 0);
  assert.ok(dati.impostazioni.voci.every((v) => v.giorni === 0));
  assert.equal(dati.impostazioni.voci[0].voce, "Santo patrono");
  assert.equal(dati.recuperi.length, 0);
  assert.equal(settimana(dati).ore, 18);
  assert.equal(annoScolasticoDi("2027-03-10"), "2026/27");
  assert.equal(annoScolasticoDi("2027-09-01"), "2027/28");
});

test("anno a settimane: minuti di una settimana per il numero di settimane", () => {
  const dati = esempioSoloOre();
  dati.impostazioni.periodo = "settimane";
  const c = calcola(dati);
  assert.equal(c.totale, 90 * 33);
  assert.equal(formattaMinuti(c.totale), "49 h 30 min");
  assert.equal(c.saldo, c.totale);
  assert.ok(c.valido);
});

test("Pasqua e feste nazionali", () => {
  assert.equal(pasqua(2024), "2024-03-31");
  assert.equal(pasqua(2026), "2026-04-05");
  assert.equal(pasqua(2027), "2027-03-28");
  assert.equal(festeNazionali(2027)["2027-03-29"], "Lunedì dell'Angelo");
  assert.equal(festeNazionali(2026)["2026-12-08"], "Immacolata");
});

test("date con e senza anno", () => {
  assert.equal(leggiData("23/12", 2026), "2026-12-23");
  assert.equal(leggiData("6/1", 2026), "2027-01-06");
  assert.equal(leggiData("6.1.27"), "2027-01-06");
  assert.equal(leggiData("2027-02-16"), "2027-02-16");
  assert.equal(leggiData("31/2", 2026), null);
  assert.equal(leggiData("23/12"), null, "senza anno né anno scolastico non si sa");
});

test("righe delle sospensioni", () => {
  const { periodi, errori } = leggiSospensioni(
    "23/12 - 6/1 vacanze di Natale\n\ndal 15/2 al 16/2 Carnevale\n7/12: santo patrono\n23/12-06/01\nboh\n6/1 - 23/12", 2026);
  assert.deepEqual(periodi.map((p) => [p.da, p.a, p.nome]), [
    ["2026-12-23", "2027-01-06", "vacanze di Natale"],
    ["2027-02-15", "2027-02-16", "Carnevale"],
    ["2026-12-07", "2026-12-07", "santo patrono"],
    ["2026-12-23", "2027-01-06", ""],
  ]);
  assert.deepEqual(errori.map((e) => e.riga), [6, 7], "testo senza data e intervallo rovesciato");
});

test("calendario: si contano i giorni veri, tolte feste e vacanze", () => {
  const imp = {
    ...datiVuoti().impostazioni,
    inizio: "2026-12-01", fine: "2026-12-31",
    sospensioni: "23/12 - 6/1 vacanze di Natale",
  };
  const g = giorniDiLezione(imp);
  // Dicembre 2026, vacanze dal 23: martedì 1, 15 e 22; l'8 è l'Immacolata.
  assert.deepEqual(g.conteggio, { lun: 3, mar: 3, mer: 3, gio: 3, ven: 3 });
  assert.ok(g.tolti.some((t) => t.data === "2026-12-08" && t.nome === "Immacolata"));
  imp.festeNazionali = false;
  assert.equal(giorniDiLezione(imp).conteggio.mar, 4, "senza feste l'8 conta");
});

test("calendario: il totale usa quante volte cade ogni giorno", () => {
  const dati = esempioSoloOre();
  Object.assign(dati.impostazioni, { periodo: "calendario", inizio: "2026-12-01", fine: "2026-12-31",
    sospensioni: "23/12 - 6/1" });
  const c = calcola(dati);
  const lun = c.righe.find((r) => r.giorno === "lun");
  assert.deepEqual([lun.volte, lun.minuti], [3, 75]);
  assert.equal(c.totale, (25 + 20 + 15 + 15 + 15) * 3);
});

test("calendario senza date: il conto non è valido", () => {
  const dati = esempioSoloOre();
  dati.impostazioni.periodo = "calendario";
  assert.equal(calcola(dati).valido, false);
  dati.impostazioni.inizio = "2027-06-08";
  dati.impostazioni.fine = "2026-09-14";
  assert.equal(calcola(dati).valido, false, "fine prima dell'inizio");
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
  const dati = esempioSoloOre();
  dati.impostazioni.periodo = "settimane";
  registraRecupero(dati, { data: "2026-11-05", minuti: 90, causale: "uscita didattica" });
  const n = registraRecupero(dati, { data: "2026-10-20", minuti: 55, causale: "supplenza" });
  const c = calcola(dati);
  assert.equal(c.recuperati, 145);
  assert.equal(c.saldo, 2970 - 145);
  const reg = registroRecuperi(dati, c.totale);
  assert.deepEqual(reg.map((r) => [r.data, r.resta]), [["2026-11-05", 2825], ["2026-10-20", 2915]]);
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
    impostazioni: { giorni: ["dom"], oreGiorno: 99, durate: [0, "x"], periodo: "boh" },
    orario: { lun: ["1A"] }, recuperi: [{ data: "ieri", minuti: 5 }],
  });
  assert.deepEqual(strani.impostazioni.giorni, ["lun", "mar", "mer", "gio", "ven"]);
  assert.equal(strani.impostazioni.oreGiorno, 12);
  assert.equal(strani.impostazioni.durate[0], 55);
  assert.equal(strani.impostazioni.periodo, "giorni");
  assert.equal(strani.impostazioni.voci.length, 3, "senza voci tornano quelle predefinite");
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
  const dati = esempioSoloOre();
  dati.impostazioni.periodo = "settimane";
  applicaScuola(dati, leggiOrarioScuola(ORARIO_SCUOLA, dati.impostazioni), "2026-12-11");
  assert.equal(dati.scuola.data, "2026-12-11");
  const r = residuiScuola(dati);
  assert.deepEqual(r.righe.map((x) => [x.nome, x.ore, x.intervalli, x.settimana, x.totale]), [
    ["A. R.", 2, 0, 10, 330], // in ordine alfabetico
    // mensa e 8ª contano, la D pure; il 1° intervallo sorvegliato toglie 10 minuti
    ["B. C.", 5, 1, 15, 495],
  ]);
  assert.equal(r.totale, 825);
  assert.ok(r.valido);
  dati.impostazioni.durate[6] = 60; // mensa da 60 minuti
  assert.equal(residuiScuola(dati).righe[1].settimana, 10);
});

test("tutta la scuola: modello, tabella per le sostituzioni, usa come mio", () => {
  const dati = esempioSoloOre();
  dati.impostazioni.periodo = "settimane";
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
    ["Docente", "Ore da recuperare (ore:minuti)"], ["A. R.", "5:30"], ["B. C.", "8:15"],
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

test("periodo del conteggio: giorni di lezione dall'orario definitivo, tolte le feste", () => {
  const imp = datiVuoti().impostazioni;
  assert.equal(giorniNelPeriodo(imp), null, "senza date non si conta");
  // Dicembre 2026 dal 1° al 31, settimana corta: 23 giorni feriali meno
  // Immacolata (mar 8) e Natale e Santo Stefano (ven 25; il 26 è sabato).
  Object.assign(imp, { inizio: "2026-12-01", fine: "2026-12-31", sospensioni: "23/12 - 6/1" });
  assert.equal(giorniNelPeriodo(imp), 23 - 2, "le vacanze scritte qui non contano: vanno tra le voci");
  imp.giorni = [...imp.giorni, "sab"];
  assert.equal(giorniNelPeriodo(imp), 27 - 3);
});
