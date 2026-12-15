// Test della logica delle sostituzioni. Si lanciano con
//   node --test tests/sostituzioni/
// oppure, insieme a tutti gli altri, con python -m unittest -v.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  proponi, conferma, annullaGiornata, riepilogoMese, normalizzaDati,
  giornataVuota, giornoDaData, nuovoDocente, impostazioniPredefinite,
  annullaSostituzione, registraMovimento, eliminaMovimento, registroDocente, riepilogoDocenti,
  interpretaElenco, aggiungiDocenti, datiVuoti, leggiTabella, cellaImportata,
  nomeOra, normalizzaIntervalli, leggiMinuti, formattaMinuti, minutiInOre, interpretaOrario, interpretaResidui, applicaOrario, applicaResidui, modelloOrario, modelloResidui,
} from "../../web/sostituzioni/logica.js";
import { datiEsempio as esempioCompleto } from "../../web/sostituzioni/esempio.js";

// Nei test l'opzione "entra un'ora prima" è spenta, salvo dove la si prova:
// così ogni scenario resta centrato su ciò che verifica.
function datiEsempio() {
  const dati = esempioCompleto();
  dati.impostazioni.presenza.prima = false;
  // Ore da 60 minuti, così i conti dei test restano semplici; le durate
  // diverse si provano a parte.
  dati.impostazioni.durate = Array(9).fill(60);
  return dati;
}

const VENERDI = "2026-12-11";
const SABATO = "2026-12-12";

// Nei dati d'esempio: d1 M. R., d2 L. B., d3 G. V., d4 A. C., d5 F. P.,
// d6 S. T. (potenziamento), d7 E. M. (sostegno), d8 P. D. (ore eccedenti).
function giornata(assenze, altro = {}) {
  return {
    ...giornataVuota(VENERDI),
    assenze: assenze.map((a) => (typeof a === "string" ? { docente: a, ore: null } : a)),
    ...altro,
  };
}

const sintesi = (r) => r.ore.map((o) => [o.ora, o.classe, o.scelto?.nome ?? null]);

test("giorno della settimana da una data", () => {
  assert.equal(giornoDaData(VENERDI), "ven");
  assert.equal(giornoDaData(SABATO), "sab");
  assert.equal(giornoDaData("2026-12-13"), null);
});

test("assenza di un giorno intero: proposta ora per ora", () => {
  const r = proponi(datiEsempio(), giornata(["d1"]));
  assert.deepEqual(sintesi(r), [
    [1, "1A", null],      // alla 1ª nessuno è a scuola e libero
    [2, "1A", "S. T."],   // nessuno con ore da recuperare: S. T. è a disposizione
    [3, "2A", "L. B."],   // 2 ore da recuperare: passa davanti a S. T. a disposizione
    [5, "3A", "S. T."],   // nessuno con ore da recuperare libero: torna S. T.
    [6, "3A", "E. M."],   // 2 ore da recuperare; L. B. ne ha ormai 1, F. P. 1
  ]);
  assert.equal(r.ore[2].scelto.tipo, "recupero");
  assert.equal(r.ore[3].scelto.tipo, "disposizione");
  assert.match(r.ore[1].scelto.motivo, /a disposizione/);
  assert.match(r.ore[1].scelto.motivo, /insegna in 1A/);
  assert.match(r.avvisi.join(), /Un'ora resta senza/);
});

test("le alternative seguono l'ordine dei criteri", () => {
  const r = proponi(datiEsempio(), giornata(["d1"]));
  const sesta = r.ore.find((o) => o.ora === 6);
  // E. M. ha 2 ore da recuperare; L. B. (sceso a 1 dopo la 3ª) insegna in 3A, F. P. no.
  assert.deepEqual(sesta.candidati.map((c) => c.nome), ["E. M.", "L. B.", "F. P."]);
});

test("chi è libero ma senza ore da recuperare non viene proposto", () => {
  // Alla 2ª G. V. è in ora buca ma non ha residui né ore eccedenti.
  const r = proponi(datiEsempio(), giornata(["d1"]));
  const seconda = r.ore.find((o) => o.ora === 2);
  assert.ok(!seconda.candidati.some((c) => c.nome === "G. V."));
});

test("assenza solo per alcune ore", () => {
  const r = proponi(datiEsempio(), giornata([{ docente: "d1", ore: [5, 6] }]));
  assert.deepEqual(r.ore.map((o) => o.ora), [5, 6]);
});

test("il sostegno si propone solo con ore da recuperare e se libero", () => {
  const dati = datiEsempio();
  // F. P. assente: scoperta la 2ª in 1B. E. M. alla 2ª è in 2B: non proponibile.
  let r = proponi(dati, giornata(["d5", "d6"]));
  let seconda = r.ore.find((o) => o.ora === 2);
  assert.ok(!seconda.candidati.some((c) => c.nome === "E. M."));
  assert.equal(seconda.scelto.nome, "P. D.");

  // Con l'alunno seguito assente E. M. è libero e ha 2 ore da recuperare:
  // passa davanti a chi farebbe ore eccedenti.
  r = proponi(dati, giornata(["d5", "d6"], { sostegnoLiberi: ["d7"] }));
  seconda = r.ore.find((o) => o.ora === 2);
  assert.equal(seconda.scelto.nome, "E. M.");
  assert.equal(seconda.scelto.tipo, "recupero");

  // Senza ore da recuperare non si propone, anche se libero.
  dati.docenti.find((d) => d.id === "d7").residui = 0;
  r = proponi(dati, giornata(["d5", "d6"], { sostegnoLiberi: ["d7"] }));
  seconda = r.ore.find((o) => o.ora === 2);
  assert.ok(!seconda.candidati.some((c) => c.nome === "E. M."));
});

test("le ore di sostegno di un docente assente non si coprono", () => {
  const r = proponi(datiEsempio(), giornata(["d7"]));
  assert.equal(r.ore.length, 0);
});

test("classe fuori sede: niente da coprire e i suoi docenti si liberano", () => {
  const r = proponi(datiEsempio(), giornata(["d1"], { classiAssenti: ["3a"] }));
  assert.deepEqual(r.ore.map((o) => o.ora), [1, 2, 3]);
  // L. B. alla 2ª avrebbe la 3A: ora è libero, in servizio, e passa per primo.
  const seconda = r.ore.find((o) => o.ora === 2);
  assert.equal(seconda.scelto.nome, "L. B.");
  assert.equal(seconda.scelto.tipo, "uscita");
  assert.match(seconda.scelto.motivo, /la sua 3A è in uscita/);
});

test("una scelta fatta a mano viene rispettata e il resto si adegua", () => {
  const g = giornata(["d1"], { scelte: { "3|2A|d1": "d2" } });
  const r = proponi(datiEsempio(), g);
  assert.equal(r.ore.find((o) => o.ora === 3).scelto.nome, "L. B.");
  // L. B. scende a 1 ora da recuperare: alla 6ª passa davanti E. M., che ne ha 2.
  const sesta = r.ore.find((o) => o.ora === 6);
  assert.equal(sesta.scelto.nome, "E. M.");
  const lb = sesta.candidati.find((c) => c.nome === "L. B.");
  assert.match(lb.motivo, /1 h da recuperare/);
});

test("un'ora si può lasciare scoperta di proposito", () => {
  const g = giornata(["d1"], { scelte: { "2|1A|d1": "" } });
  const r = proponi(datiEsempio(), g);
  assert.equal(r.ore.find((o) => o.ora === 2).scelto, null);
  // S. T. resta libero per la 5ª.
  assert.equal(r.ore.find((o) => o.ora === 5).scelto.nome, "S. T.");
});

test("una scelta non più valida torna automatica con un avviso", () => {
  const g = giornata(["d1"], { scelte: { "2|1A|d1": "d1" } });
  const r = proponi(datiEsempio(), g);
  assert.equal(r.ore.find((o) => o.ora === 2).scelto.nome, "S. T.");
  assert.match(r.avvisi.join(), /non è più disponibile/);
});

test("l'ordine dei criteri è configurabile", () => {
  const dati = datiEsempio();
  dati.impostazioni.criteri = ["residui", "disposizione", "classe", "disciplina", "equita"];
  const r = proponi(dati, giornata(["d1"]));
  // Alla 3ª L. B. (2 ore da recuperare, ora buca) passa davanti a S. T.
  assert.equal(r.ore.find((o) => o.ora === 3).scelto.nome, "L. B.");
});

test("senza tetto giornaliero lo stesso docente può coprire più ore", () => {
  const dati = datiEsempio();
  dati.impostazioni.tettoGiornaliero = 0;
  const r = proponi(dati, giornata(["d1"]));
  assert.equal(r.ore.find((o) => o.ora === 5).scelto.nome, "S. T.");
});

test("conferma: storico, residui scalati e ore già confermate", () => {
  const dati = datiEsempio();
  const g = giornata(["d1"]);
  const { dati: nuovi, registrate } = conferma(dati, g, proponi(dati, g));
  assert.equal(registrate, 4);
  assert.equal(nuovi.storico.length, 4);
  assert.equal(nuovi.docenti.find((d) => d.id === "d2").residui, 60);
  assert.equal(dati.docenti.find((d) => d.id === "d2").residui, 120, "i dati originali non cambiano");

  // Riproponendo, le ore confermate restano tali e non si contano due volte.
  const r = proponi(nuovi, g);
  assert.equal(r.ore.filter((o) => o.confermata).length, 4);
  assert.equal(conferma(nuovi, g, r).registrate, 0);

  // Un'assenza in più nella stessa mattina: S. T. ha già fatto 2 sostituzioni.
  const g2 = giornata(["d1", "d4"]);
  const r2 = proponi(nuovi, g2);
  const seconda = r2.ore.find((o) => o.ora === 2 && o.classe === "2B");
  assert.ok(!seconda.candidati.some((c) => c.nome === "S. T."));
});

test("equità: a parità vince chi ha fatto meno sostituzioni nel mese", () => {
  const dati = datiEsempio();
  dati.docenti.find((d) => d.id === "d2").residui = 60; // pari con F. P.
  dati.docenti.find((d) => d.id === "d7").residui = 0; // E. M. fuori gioco
  dati.docenti.find((d) => d.id === "d1").orario.ven[5] = "2B"; // classe che nessuno dei due ha
  dati.storico.push({
    data: "2026-12-01", ora: 1, classe: "1A", assente: "d3", nomeAssente: "G. V.",
    sostituto: "d2", nomeSostituto: "L. B.", tipo: "disposizione",
  });
  const r = proponi(dati, giornata([{ docente: "d1", ore: [6] }]));
  assert.equal(r.ore[0].scelto.nome, "F. P.");
});

test("annullare una giornata restituisce le ore di recupero", () => {
  const dati = datiEsempio();
  const g = giornata(["d1"]);
  const { dati: confermati } = conferma(dati, g, proponi(dati, g));
  const { dati: annullati, tolte } = annullaGiornata(confermati, VENERDI);
  assert.equal(tolte, 4);
  assert.equal(annullati.storico.length, 0);
  assert.equal(annullati.docenti.find((d) => d.id === "d2").residui, 120);
});

test("riepilogo del mese per docente", () => {
  const dati = datiEsempio();
  const g = giornata(["d1"]);
  const { dati: nuovi } = conferma(dati, g, proponi(dati, g));
  const righe = riepilogoMese(nuovi, "2026-12");
  assert.deepEqual(righe[0], {
    id: "d6", nome: "S. T.", uscita: 0, disposizione: 2, recupero: 0, eccedente: 0, totale: 2, minuti: 0,
  });
  assert.deepEqual(riepilogoMese(nuovi, "2026-11"), []);
});

test("giorno senza lezione", () => {
  const r = proponi(datiEsempio(), { ...giornata(["d1"]), data: SABATO });
  assert.equal(r.ore.length, 0);
  assert.match(r.avvisi[0], /non c'è lezione/);
});

test("normalizzazione di un backup", () => {
  assert.throws(() => normalizzaDati({ foo: 1 }), /non contiene/);
  const dati = normalizzaDati({
    impostazioni: { oreGiorno: "5", criteri: ["residui", "inventato", "residui"] },
    docenti: [{ nome: " A. B. ", residui: "3", orario: { lun: [" 2b ", "d"] } }],
  });
  assert.deepEqual(dati.impostazioni.criteri, ["uscita", "residui"]);
  assert.equal(dati.docenti[0].nome, "A. B.");
  assert.equal(dati.docenti[0].residui, 180, "senza versione: erano ore, diventano minuti");
  assert.deepEqual(dati.docenti[0].orario.lun, ["2B", "D", "", "", ""]);
});

test("nuovo docente con identificativo libero", () => {
  const dati = datiEsempio();
  const d = nuovoDocente(dati, "  Z. Z. ");
  assert.equal(d.id, "d9");
  assert.equal(d.nome, "Z. Z.");
  assert.equal(d.orario.lun.length, 9);
});

// ---------------------------------------------------------------------------
// Regole configurabili

// Dati d'esempio con le regole predefinite: si propone solo chi ha ore da recuperare.
function datiBase() {
  const dati = datiEsempio();
  dati.impostazioni = impostazioniPredefinite();
  dati.impostazioni.presenza.prima = false;
  return dati;
}
const residui = (dati, valori) => {
  for (const [id, n] of Object.entries(valori)) dati.docenti.find((d) => d.id === id).residui = n * 60;
};

test("regola base: solo chi ha ore da recuperare", () => {
  const r = proponi(datiBase(), giornata(["d1"]));
  // S. T. è a disposizione e P. D. fa ore eccedenti, ma non hanno ore da recuperare.
  // Alla 6ª L. B. è sceso a 1 ora da recuperare: tocca a E. M., che ne ha 2.
  assert.deepEqual(sintesi(r), [
    [1, "1A", null], [2, "1A", null], [3, "2A", "L. B."], [5, "3A", null], [6, "3A", "E. M."],
  ]);
});

test("a parità di ore da recuperare passa chi è a disposizione", () => {
  const dati = datiBase();
  residui(dati, { d6: 3 });
  const r = proponi(dati, giornata(["d1"]));
  // Alla 3ª S. T. (a disposizione, 2 ore rimaste dopo la 2ª) e L. B. (ora buca)
  // hanno 2 ore da recuperare a testa: passa chi è a disposizione, e recupera.
  const terza = r.ore.find((o) => o.ora === 3);
  assert.equal(terza.scelto.nome, "S. T.");
  assert.equal(terza.scelto.tipo, "recupero");
  assert.match(terza.scelto.motivo, /2 h da recuperare, a disposizione/);

  // Con più ore da recuperare, invece, L. B. passa davanti.
  residui(dati, { d6: 2 });
  assert.equal(proponi(dati, giornata(["d1"])).ore.find((o) => o.ora === 3).scelto.nome, "L. B.");
});

test("prima chi ha più ore da recuperare, poi chi è già a scuola", () => {
  const dati = datiBase();
  residui(dati, { d1: 1, d4: 3 });
  // L. B. assente alla 4ª (1A): M. R. è in ora buca, A. C. ha finito alla 3ª.
  const g = giornata([{ docente: "d2", ore: [4] }]);
  let r = proponi(dati, g);
  assert.deepEqual(r.ore[0].candidati.map((c) => c.nome), ["A. C.", "M. R."]);

  // A parità di ore da recuperare, chi è già a scuola passa davanti.
  residui(dati, { d1: 3 });
  r = proponi(dati, g);
  assert.deepEqual(r.ore[0].candidati.map((c) => c.nome), ["M. R.", "A. C."]);

  // Mettendo "già a scuola" per primo conta solo la presenza.
  residui(dati, { d1: 1 });
  dati.impostazioni.criteri = ["presenza", "residui"];
  r = proponi(dati, g);
  assert.equal(r.ore[0].scelto.nome, "M. R.");

  // Senza "deve fermarsi un'ora in più" A. C. non è proponibile.
  dati.impostazioni.presenza.dopo = false;
  r = proponi(dati, g);
  assert.deepEqual(r.ore[0].candidati.map((c) => c.nome), ["M. R."]);

  // Senza ora buca nemmeno M. R.
  dati.impostazioni.presenza.buca = false;
  r = proponi(dati, g);
  assert.equal(r.ore[0].scelto, null);
});

test("chi deve entrare prima è sempre in fondo e va avvisato", () => {
  const dati = datiBase();
  dati.impostazioni.presenza.prima = true;
  residui(dati, { d7: 0 }); // E. M., che pure inizia alla 2ª, fuori gioco
  // M. R. assente alla 1ª: F. P. (1 ora da recuperare) inizia alla 2ª.
  const g = giornata([{ docente: "d1", ore: [1] }]);
  const scelto = proponi(dati, g).ore[0].scelto;
  assert.equal(scelto.nome, "F. P.");
  assert.match(scelto.motivo, /deve entrare un'ora prima: da avvisare/);
  assert.deepEqual(scelto.etichette.map((e) => e.genere), ["titolo", "prima", "info"]);

  // Con l'opzione spenta non compare.
  dati.impostazioni.presenza.prima = false;
  assert.equal(proponi(dati, g).ore[0].scelto, null);
});

test("chi deve entrare prima resta dietro anche con più ore da recuperare", () => {
  const dati = datiBase();
  dati.impostazioni.presenza.prima = true;
  residui(dati, { d1: 1, d4: 0, d5: 5 });
  // L. B. assente alla 4ª (1A): M. R. è in ora buca con 1 ora da recuperare,
  // F. P. ne ha 5 ma quel giorno inizierebbe alla 5ª.
  dati.docenti.find((d) => d.id === "d5").orario.ven = ["", "", "", "", "2A", ""];
  const g = giornata([{ docente: "d2", ore: [4] }]);
  const r = proponi(dati, g);
  assert.deepEqual(r.ore[0].candidati.map((c) => [c.nome, c.presenza]), [
    ["M. R.", "scuola"], ["F. P.", "prima"],
  ]);
  assert.equal(r.ore[0].scelto.nome, "M. R.");
});

test("sostegno: mai, solo con ore da recuperare, come gli altri", () => {
  const dati = datiEsempio();
  const g = giornata(["d5", "d6"], { sostegnoLiberi: ["d7"] });
  const seconda = () => proponi(dati, g).ore.find((o) => o.ora === 2);

  dati.impostazioni.sostegno = "mai";
  assert.ok(!seconda().candidati.some((c) => c.nome === "E. M."));

  // Senza ore da recuperare ma disponibile a ore eccedenti.
  residui(dati, { d7: 0 });
  dati.docenti.find((d) => d.id === "d7").eccedenti = true;
  dati.impostazioni.sostegno = "residui";
  assert.ok(!seconda().candidati.some((c) => c.nome === "E. M."));

  dati.impostazioni.sostegno = "come-altri";
  const em = seconda().candidati.find((c) => c.nome === "E. M.");
  assert.equal(em.tipo, "eccedente");
});

test("i dati della prima versione mantengono il comportamento di allora", () => {
  const dati = normalizzaDati({
    impostazioni: { oraDopo: false, criteri: ["disposizione", "residui"] },
    docenti: [],
  });
  assert.deepEqual(dati.impostazioni.ammessi, { uscita: true, residui: true, disposizione: true, eccedenti: true });
  assert.equal(dati.impostazioni.presenza.dopo, false);
  assert.equal("oraDopo" in dati.impostazioni, false);
  assert.deepEqual(dati.impostazioni.criteri, ["uscita", "presenza", "disposizione", "residui"]);
});

// ---------------------------------------------------------------------------
// Conferma una alla volta e registro dei docenti

test("conferma di una sola sostituzione quando il docente accetta", () => {
  const dati = datiEsempio();
  const g = giornata(["d1"]);
  const r = proponi(dati, g);
  const terza = r.ore.find((o) => o.ora === 3); // L. B., recupero
  const { dati: nuovi, registrate } = conferma(dati, g, r, [terza.chiave]);
  assert.equal(registrate, 1);
  assert.equal(nuovi.storico.length, 1);
  assert.equal(nuovi.docenti.find((d) => d.id === "d2").residui, 60);

  // Le altre ore restano da confermare; quella accettata non si ripropone.
  const dopo = proponi(nuovi, g);
  assert.deepEqual(dopo.ore.filter((o) => o.confermata).map((o) => o.ora), [3]);
  assert.equal(dopo.ore.find((o) => o.ora === 6).scelto.nome, "E. M.");
});

test("annullare una sola sostituzione restituisce l'ora", () => {
  const dati = datiEsempio();
  const g = giornata(["d1"]);
  const { dati: confermati } = conferma(dati, g, proponi(dati, g));
  const { dati: nuovi, tolte } = annullaSostituzione(confermati, VENERDI, "3|2A|d1");
  assert.equal(tolte, 1);
  assert.equal(nuovi.storico.length, confermati.storico.length - 1);
  assert.equal(nuovi.docenti.find((d) => d.id === "d2").residui, 120);
});

test("movimenti: ore aggiunte, corrette ed eliminate", () => {
  let dati = datiEsempio();
  ({ dati } = registraMovimento(dati, { docente: "d3", minuti: 110, data: "2026-12-01", causale: "permesso breve" }));
  assert.equal(dati.docenti.find((d) => d.id === "d3").residui, 110);

  // Il saldo non va sotto zero: si toglie solo quanto c'è.
  let tolte;
  ({ dati, minuti: tolte } = registraMovimento(dati, { docente: "d3", minuti: -300, data: "2026-12-02", causale: "" }));
  assert.equal(tolte, -110);
  assert.equal(dati.docenti.find((d) => d.id === "d3").residui, 0);
  assert.equal(dati.movimenti.at(-1).causale, "correzione");

  const n = dati.movimenti.at(-1).n;
  ({ dati } = eliminaMovimento(dati, n));
  assert.equal(dati.docenti.find((d) => d.id === "d3").residui, 110);
});

test("registro del docente con saldo dopo ogni voce", () => {
  let dati = datiEsempio(); // L. B.: permesso breve di 2 ore il 20/11
  const g = giornata(["d1"]);
  ({ dati } = conferma(dati, g, proponi(dati, g)));
  ({ dati } = registraMovimento(dati, { docente: "d2", minuti: 55, data: VENERDI, causale: "permesso breve" }));

  const reg = registroDocente(dati, "d2");
  assert.equal(reg.residui, 115);
  assert.deepEqual(reg.voci.map((v) => [v.data, v.delta, v.saldo]), [
    [VENERDI, 55, 115],       // permesso registrato dopo la sostituzione
    [VENERDI, -60, 60],       // 3ª ora in 2A, recupero
    ["2026-11-20", 120, 120], // permesso breve iniziale
  ]);
  assert.match(reg.voci[1].descrizione, /3ª ora in 2A \(per M\. R\.\)/);
  assert.equal(reg.totali.recupero, 1);
  assert.equal(reg.totali.recuperati, 60);
  assert.equal(reg.totali.aggiunte, 175);
});

test("riepilogo di tutti i docenti", () => {
  let dati = datiEsempio();
  const g = giornata(["d1"]);
  ({ dati } = conferma(dati, g, proponi(dati, g)));
  const righe = riepilogoDocenti(dati);
  assert.equal(righe.length, 8);
  const st = righe.find((r) => r.nome === "S. T.");
  assert.equal(st.sostituzioni, 2);
  assert.equal(st.disposizione, 2);
  assert.equal(st.ultima, VENERDI);
  assert.equal(righe.find((r) => r.nome === "G. V.").ultima, null);
});

// ---------------------------------------------------------------------------
// Importazione dell'elenco dei docenti

test("elenco di soli nomi, uno per riga", () => {
  assert.deepEqual(interpretaElenco("A. B.\n\n  C. D.  \n").map((d) => d.nome), ["A. B.", "C. D."]);
});

test("elenco copiato da Excel con intestazione e colonne", () => {
  const testo = "Docente\tDisciplina\tOre da recuperare\r\n" +
    "A. B.\tLettere\t2\r\nC. D.\tSostegno\t\r\nE. F.\tInglese\t1,0\r\n";
  assert.deepEqual(interpretaElenco(testo), [
    { nome: "A. B.", disciplina: "Lettere", residui: 120, sostegno: false },
    { nome: "C. D.", disciplina: "Sostegno", residui: 0, sostegno: true },
    { nome: "E. F.", disciplina: "Inglese", residui: 60, sostegno: false },
  ]);
});

test("elenco CSV con punto e virgola e virgolette", () => {
  const testo = "\ufeffnome;disciplina\n\"A. B.\";\"Matematica, scienze\"\n";
  assert.deepEqual(interpretaElenco(testo), [
    { nome: "A. B.", disciplina: "Matematica, scienze", residui: 0, sostegno: false },
  ]);
});

test("aggiunta dei docenti: doppioni saltati, ore iniziali nel registro", () => {
  let dati = datiVuoti();
  ({ dati } = aggiungiDocenti(dati, interpretaElenco("A. B.;Lettere;2\nC. D."), VENERDI));
  const esito = aggiungiDocenti(dati, interpretaElenco("a. b.\nE. F."), VENERDI);
  assert.deepEqual(esito.aggiunti, ["E. F."]);
  assert.deepEqual(esito.saltati, ["a. b."]);
  dati = esito.dati;
  assert.deepEqual(dati.docenti.map((d) => [d.id, d.nome, d.residui]), [
    ["d1", "A. B.", 120], ["d2", "C. D.", 0], ["d3", "E. F.", 0],
  ]);
  const reg = registroDocente(dati, "d1");
  assert.deepEqual(reg.voci.map((v) => [v.descrizione, v.delta, v.saldo]), [["situazione iniziale", 120, 120]]);
});

// ---------------------------------------------------------------------------
// Importazione di orario e ore da recuperare

test("tabella: tabulazioni, celle vuote e CSV con virgolette", () => {
  assert.deepEqual(leggiTabella("A\t\t2B\n\nB\tD\t\n"), [["A", "", "2B"], ["B", "D", ""]]);
  assert.deepEqual(leggiTabella('"Rossi; M.";"a ""b"""\r\nx;y'), [["Rossi; M.", 'a "b"'], ["x", "y"]]);
});

test("caselle dell'orario esportato", () => {
  assert.equal(cellaImportata(" 2b "), "2B");
  assert.equal(cellaImportata("2B MAT"), "2B");
  assert.equal(cellaImportata("3 A - lab"), "3A");
  assert.equal(cellaImportata("Disp."), "D");
  assert.equal(cellaImportata("POT"), "D");
  assert.equal(cellaImportata("-"), "");
  assert.equal(cellaImportata(""), "");
  assert.equal(cellaImportata("2BC"), "2BC");
});

test("orario con intestazione su una riga", () => {
  const imp = impostazioniPredefinite();
  const testo = "Docente\tLun 1\tLun 2\tMar 1\tVen 6\nA. B.\t2B\tD\t\t3A\n";
  const { docenti, avvisi } = interpretaOrario(testo, imp);
  assert.deepEqual(avvisi, []);
  assert.equal(docenti.length, 1);
  assert.deepEqual(docenti[0].orario.lun, ["2B", "D", "", "", "", "", "", "", ""]);
  assert.deepEqual(docenti[0].orario.ven, ["", "", "", "", "", "3A", "", "", ""]);
});

test("orario con intestazione su due righe e giorni in celle unite", () => {
  const imp = impostazioniPredefinite();
  imp.oreGiorno = 2;
  const testo = "\tLunedì\t\tMartedì\t\n\t1\t2\t1\t2\nA. B.\t1A\t\tD\t2C\nC. D.\t\t3B\t\t\n";
  const { docenti } = interpretaOrario(testo, imp);
  assert.deepEqual(docenti.map((d) => [d.nome, d.orario.lun, d.orario.mar]), [
    ["A. B.", ["1A", ""], ["D", "2C"]],
    ["C. D.", ["", "3B"], ["", ""]],
  ]);
});

test("orario senza intestazione: colonne in ordine, con avviso", () => {
  const imp = impostazioniPredefinite();
  imp.giorni = ["lun", "mar"];
  imp.oreGiorno = 2;
  const { docenti, avvisi } = interpretaOrario("A. B.;1A;;;2B", imp);
  assert.deepEqual(docenti[0].orario.lun, ["1A", ""]);
  assert.deepEqual(docenti[0].orario.mar, ["", "2B"]);
  assert.match(avvisi[0], /in ordine/);
});

test("giorni non impostati ignorati; ore in più allungano la giornata", () => {
  const imp = impostazioniPredefinite();
  imp.oreGiorno = 6;
  const { docenti, avvisi, oreGiorno } = interpretaOrario("Docente;Lun 1;Lun 8;Sab 1\nA. B.;1A;2A;3A", imp);
  assert.equal(oreGiorno, 8);
  assert.deepEqual(docenti[0].orario.lun, ["1A", "", "", "", "", "", "", "2A"]);
  assert.match(avvisi[0], /1 colonne/);
  assert.match(avvisi[1], /da 6 a 8/);

  const dati = datiEsempio();
  dati.impostazioni.oreGiorno = 6;
  const nuovi = applicaOrario(normalizzaDati(dati), docenti, oreGiorno).dati;
  assert.equal(nuovi.impostazioni.oreGiorno, 8);
  assert.ok(nuovi.docenti.every((d) => d.orario.mar.length === 8));
});

test("mensa: intestazioni, caselle e nome dell'ora", () => {
  const imp = impostazioniPredefinite(); // 9 ore, mensa alla 7ª
  const una = interpretaOrario("Docente;Lun 7 (mensa);Gio mensa;Gio 9\nA. B.;Mensa 2A;2B MENSA;3C", imp);
  assert.deepEqual(una.avvisi, []);
  const o = una.docenti[0].orario;
  assert.deepEqual([o.lun[6], o.gio[6], o.gio[8]], ["2A", "2B", "3C"]);

  const due = interpretaOrario("\tLunedì\t\t\n\t6\tMensa\t8\nA. B.\t1A\t1A\t1B\n", imp);
  assert.deepEqual(due.docenti[0].orario.lun.slice(5, 8), ["1A", "1A", "1B"]);

  assert.equal(nomeOra(7, imp), "mensa");
  assert.equal(nomeOra(3, imp), "3ª ora");
  assert.equal(nomeOra(3, imp, true), "3ª");
  assert.equal(modelloOrario({ impostazioni: imp, docenti: [] })[0][9], "Lun 7 (mensa)");
});

test("intervalli: colonne del modello, intestazioni su una o due righe", () => {
  const imp = impostazioniPredefinite(); // intervalli dopo la 2ª e la 4ª
  const una = interpretaOrario("Docente;Lun 2;Lun intervallo 1;LUN - INT. 2;Mar ricreazione\nA. B.;1A;1A;Cortile;", imp);
  assert.deepEqual(una.avvisi, []);
  assert.deepEqual(una.docenti[0].intervalli.lun, ["1A", "CORTILE"]);
  assert.equal(una.docenti[0].orario.lun[1], "1A");

  const due = interpretaOrario("\tLunedì\t\t\t\tMartedì\t\n\t2\tIntervallo\t3\tIntervallo\tIntervallo\t1\n" +
    "A. B.\t1A\t2B\t1A\t3C\tD\t2A\n", imp);
  const d = due.docenti[0];
  assert.deepEqual([d.intervalli.lun, d.intervalli.mar[0], d.orario.lun[2], d.orario.mar[0]],
    [["2B", "3C"], "D", "1A", "2A"]);

  const dati = applicaOrario(datiEsempio(), una.docenti).dati;
  assert.deepEqual(dati.docenti.find((x) => x.nome === "A. B.").intervalli.lun, ["1A", "CORTILE"]);
  assert.deepEqual(dati.docenti[0].intervalli.mar, ["1A", ""]); // M. R.: restano quelli che aveva
});

test("intervalli nelle impostazioni: scritti a mano e ripuliti", () => {
  assert.deepEqual(normalizzaIntervalli("4, 2 e 2; 12", 9), [2, 4]);
  const dati = datiEsempio();
  dati.impostazioni.intervalli = [3];
  const n = normalizzaDati(dati);
  assert.deepEqual(n.impostazioni.intervalli, [3]);
  assert.equal(n.docenti[0].intervalli.lun.length, 1);
});

test("ora della mensa fuori dalle ore del giorno: nessuna mensa", () => {
  const dati = datiEsempio();
  dati.impostazioni.oreGiorno = 6;
  assert.equal(normalizzaDati(dati).impostazioni.oraMensa, 0);
});

test("applicare l'orario: aggiorna i presenti e aggiunge gli altri", () => {
  const dati = datiEsempio();
  const imp = dati.impostazioni;
  const { docenti } = interpretaOrario("Docente;Lun 1\nm. r.;3C\nN. N.;D", imp);
  const { dati: nuovi, aggiornati, aggiunti } = applicaOrario(dati, docenti);
  assert.deepEqual(aggiornati, ["M. R."]);
  assert.deepEqual(aggiunti, ["N. N."]);
  assert.deepEqual(nuovi.docenti.find((d) => d.nome === "M. R.").orario.lun, ["3C", "", "", "", "", "", "", "", ""]);
  assert.equal(nuovi.docenti.length, 9);
});

test("ore da recuperare importate: il saldo diventa quello indicato", () => {
  const dati = datiEsempio(); // L. B. ha 2 ore
  const elenco = interpretaResidui("Docente\tOre\nL. B.\t5:10\nG. V.\t1\nX. Y.\t3\n");
  const { dati: nuovi, aggiornati, sconosciuti } = applicaResidui(dati, elenco, VENERDI);
  assert.deepEqual(aggiornati, ["L. B.", "G. V."]);
  assert.deepEqual(sconosciuti, ["X. Y."]);
  assert.equal(nuovi.docenti.find((d) => d.id === "d2").residui, 310);
  const reg = registroDocente(nuovi, "d2");
  assert.deepEqual([reg.voci[0].delta, reg.voci[0].saldo], [190, 310]);
});

test("modelli da compilare, rileggibili dall'importazione", () => {
  const dati = datiEsempio();
  const orario = modelloOrario(dati);
  assert.equal(orario[0].length, 1 + 5 * (9 + 2)); // 9 ore e 2 intervalli al giorno
  assert.deepEqual(orario[0].slice(2, 5), ["Lun 2", "Lun intervallo 1", "Lun 3"]);
  assert.deepEqual(orario[0].slice(0, 3), ["Docente", "Lun 1", "Lun 2"]);
  const testo = orario.map((r) => r.join(";")).join("\n");
  const { docenti, avvisi } = interpretaOrario(testo, dati.impostazioni);
  assert.deepEqual(avvisi, []);
  const mr = docenti.find((d) => d.nome === "M. R.");
  assert.deepEqual(mr.orario.ven, dati.docenti[0].orario.ven);

  assert.deepEqual(modelloResidui(dati)[0], ["Docente", "Ore da recuperare (ore:minuti)"]);
  assert.equal(modelloResidui(dati).find((r) => r[0] === "L. B.")[1], "2:00");
  const riletti = interpretaResidui(modelloResidui(dati).map((r) => r.join(";")).join("\n"));
  assert.equal(riletti.find((r) => r.nome === "L. B.").residui, 120);
});

test("nomi come Marco o Luca non sono presi per giorni", () => {
  const imp = impostazioniPredefinite();
  imp.giorni = ["lun"];
  imp.oreGiorno = 2;
  const { docenti } = interpretaOrario("Marco Rossi\t1A\t\nLuca Bianchi\t\t2B\n", imp);
  assert.deepEqual(docenti.map((d) => [d.nome, d.orario.lun]), [
    ["Marco Rossi", ["1A", ""]], ["Luca Bianchi", ["", "2B"]],
  ]);
});

test("intestazioni dei giorni scritte in vari modi", () => {
  const imp = impostazioniPredefinite();
  const testo = "Docente\tLUN1\tlunedì 2ª\tMar-1\tGiovedì 3\tVEN. 6\nA. B.\t1A\t1B\t1C\t1D\t1E\n";
  const { docenti, avvisi } = interpretaOrario(testo, imp);
  assert.deepEqual(avvisi, []);
  const o = docenti[0].orario;
  assert.deepEqual([o.lun[0], o.lun[1], o.mar[0], o.gio[2], o.ven[5]], ["1A", "1B", "1C", "1D", "1E"]);
});

// ---------------------------------------------------------------------------
// Ore da recuperare in minuti

test("minuti scritti in vari modi", () => {
  const casi = { "": 0, "2": 120, "1:50": 110, "01:50:00": 110, "1h50": 110, "1 h 50 min": 110,
    "55 min": 55, "55'": 55, "1,5": 90, "1 ora": 60, "2h": 120, "boh": 0 };
  for (const [testo, minuti] of Object.entries(casi)) assert.equal(leggiMinuti(testo), minuti, testo);
  assert.equal(formattaMinuti(110), "1 h 50 min");
  assert.equal(formattaMinuti(55), "55 min");
  assert.equal(formattaMinuti(120), "2 h");
  assert.equal(formattaMinuti(-65, true), "−1 h 5 min");
  assert.equal(formattaMinuti(55, true), "+55 min");
  assert.equal(minutiInOre(65), "1:05");
});

test("un recupero scala la durata di quell'ora, senza andare sotto zero", () => {
  const dati = datiEsempio();
  dati.impostazioni.durate = [55, 55, 65, 55, 55, 65, 60, 55, 55];
  dati.docenti.find((d) => d.id === "d2").residui = 100; // L. B.: 1 h 40 min
  const g = giornata(["d1"]);
  const r = proponi(dati, g);
  const terza = r.ore.find((o) => o.ora === 3);
  assert.equal(terza.scelto.nome, "L. B.");
  let { dati: nuovi } = conferma(dati, g, r, [terza.chiave]);
  assert.equal(nuovi.docenti.find((d) => d.id === "d2").residui, 35); // 100 − 65
  assert.equal(nuovi.storico[0].minuti, 65);

  // Alla 6ª (65 minuti) gli restano 35 minuti: scala solo quelli.
  const sesta = proponi(nuovi, g).ore.find((o) => o.ora === 6);
  ({ dati: nuovi } = conferma(nuovi, g, { ore: [{ ...sesta, scelto: sesta.candidati.find((c) => c.nome === "L. B.") }] }));
  assert.equal(nuovi.docenti.find((d) => d.id === "d2").residui, 0);
  assert.equal(nuovi.storico.at(-1).minuti, 35);

  // Annullando si restituisce esattamente quanto scalato.
  const { dati: annullati } = annullaGiornata(nuovi, VENERDI);
  assert.equal(annullati.docenti.find((d) => d.id === "d2").residui, 100);
});

test("backup della versione 2: ore intere diventano minuti", () => {
  const dati = normalizzaDati({
    versione: 2,
    docenti: [{ id: "d1", nome: "A. B.", residui: 2 }],
    storico: [{ n: 1, data: "2026-12-01", ora: 1, classe: "1A", assente: "d9", sostituto: "d1", tipo: "recupero" }],
    movimenti: [{ n: 2, data: "2026-11-01", docente: "d1", ore: 3, causale: "permesso breve" }],
  });
  assert.equal(dati.versione, 4);
  assert.equal(dati.docenti[0].residui, 120);
  assert.equal(dati.storico[0].minuti, 60);
  assert.deepEqual([dati.movimenti[0].minuti, "ore" in dati.movimenti[0]], [180, false]);
  // Rinormalizzare dati già in minuti non cambia nulla.
  assert.equal(normalizzaDati(dati).docenti[0].residui, 120);
});

// ---------------------------------------------------------------------------
// Uscite didattiche

test("uscita di alcune ore: accompagnatore coperto, chi ha la classe fuori passa per primo", () => {
  const dati = datiEsempio();
  // La 2A esce dalla 3ª alla 5ª con L. B., che alla 4ª e alla 5ª aveva 1A e 1B.
  const g = giornata([], { uscite: [{ classi: ["2a"], ore: [3, 4, 5], accompagnatori: ["d2"] }] });
  const r = proponi(dati, g);
  assert.deepEqual(r.ore.map((o) => [o.ora, o.classe, o.inUscita]), [[4, "1A", "2A"], [5, "1B", "2A"]]);
  // G. V. alla 4ª avrebbe la 2A: è libero e passa per primo, anche senza ore da recuperare.
  const quarta = r.ore[0];
  assert.deepEqual([quarta.scelto.nome, quarta.scelto.tipo], ["G. V.", "uscita"]);
  assert.match(quarta.scelto.motivo, /la sua 2A è in uscita/);
  // F. P. alla 5ª avrebbe la 2A: passa davanti a chi ha più ore da recuperare.
  const quinta = r.ore[1];
  assert.deepEqual([quinta.scelto.nome, quinta.scelto.tipo], ["F. P.", "uscita"]);

  // Confermando, a F. P. non si scala niente: era comunque in servizio.
  const { dati: nuovi } = conferma(dati, g, r);
  assert.equal(nuovi.docenti.find((d) => d.id === "d5").residui, 60);
  assert.ok(nuovi.storico.every((s) => s.tipo === "uscita" && s.minuti === 0));
  assert.equal(riepilogoMese(nuovi, "2026-12").find((x) => x.nome === "G. V.").uscita, 1);
});

test("uscita: il titolo si può spegnere nelle impostazioni", () => {
  const dati = datiEsempio();
  dati.impostazioni.ammessi.uscita = false;
  const g = giornata([], { uscite: [{ classi: ["2A"], ore: [3, 4, 5], accompagnatori: ["d2"] }] });
  const quarta = proponi(dati, g).ore[0];
  assert.ok(!quarta.candidati.some((c) => c.nome === "G. V."), "senza ore da recuperare né altri titoli");
});

test("uscita: chi ha la classe fuori non ha il tetto giornaliero", () => {
  const dati = datiEsempio();
  dati.impostazioni.tettoGiornaliero = 1;
  // Mancano G. V. e A. C.; la 1A è fuori tutto il giorno. M. R. alla 1ª e alla 2ª
  // avrebbe la 1A: copre in entrambe le ore, anche se il tetto è di una al giorno.
  const g = giornata(["d3", "d4"], { uscite: [{ classi: ["1A"], ore: null, accompagnatori: [] }] });
  const r = proponi(dati, g);
  const mr = r.ore.filter((o) => o.scelto?.nome === "M. R.");
  assert.deepEqual(mr.map((o) => [o.ora, o.scelto.tipo]), [[1, "uscita"], [2, "uscita"]]);
});

test("le classi fuori sede delle versioni precedenti diventano un'uscita", () => {
  const dati = normalizzaDati({ versione: 3, docenti: [], giornata: { data: VENERDI, classiAssenti: ["3a", "3B"] } });
  assert.deepEqual(dati.giornata.uscite, [{ classi: ["3A", "3B"], ore: null, accompagnatori: [] }]);
  assert.ok(!("classiAssenti" in dati.giornata));
});

test("uscita: la priorità è un criterio che si può spostare o spegnere", () => {
  const g = giornata([], { uscite: [{ classi: ["2A"], ore: [3, 4, 5], accompagnatori: ["d2"] }] });
  // Di base F. P., che alla 5ª avrebbe la 2A, passa davanti a tutti.
  const dati = datiEsempio();
  assert.equal(dati.impostazioni.criteri[0], "uscita");
  assert.equal(proponi(dati, g).ore[1].scelto.nome, "F. P.");
  // Messo dopo il criterio "a disposizione", passa davanti S. T.
  dati.impostazioni.criteri = ["disposizione", "uscita", "residui"];
  const quinta = proponi(dati, g).ore[1];
  assert.deepEqual(quinta.candidati.map((c) => c.nome).slice(0, 2), ["S. T.", "F. P."]);
  // F. P. resta comunque proposto a titolo di "classe in uscita": non gli si scala niente.
  assert.equal(quinta.candidati[1].tipo, "uscita");
});

test("il criterio delle uscite si aggiunge una volta sola ai dati vecchi", () => {
  const vecchi = normalizzaDati({ versione: 3, docenti: [], impostazioni: { criteri: ["residui", "equita"] } });
  assert.deepEqual(vecchi.impostazioni.criteri, ["uscita", "residui", "equita"]);
  // Nei dati nuovi, se è stato tolto, resta tolto.
  const nuovi = normalizzaDati({ versione: 4, docenti: [], impostazioni: { criteri: ["residui", "equita"] } });
  assert.deepEqual(nuovi.impostazioni.criteri, ["residui", "equita"]);
});
