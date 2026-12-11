// Lettura degli orari incollati da Excel (o da un foglio Google) o da file CSV,
// comune alle mini app nel browser: Sostituzioni e Residui leggono lo stesso
// modello, così un orario preparato per l'una va bene anche per l'altra.
// Copiando da un foglio di calcolo negli appunti arriva testo con le celle
// separate da tabulazioni: lo si legge senza librerie.
//
// Il modello ha una riga per docente e una colonna per ogni ora:
//   Docente · Lun 1 · … · Lun 7 (mensa) · Lun 8 · Lun 9 · Mar 1 · … · Ven 9
// con, facoltative, le colonne "Lun intervallo 1" per la sorveglianza.

const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab"];
const NOMI_GIORNI = {
  lun: "Lunedì", mar: "Martedì", mer: "Mercoledì",
  gio: "Giovedì", ven: "Venerdì", sab: "Sabato",
};

// Divide un testo in righe di celle. Il separatore è la tabulazione, se c'è,
// altrimenti il punto e virgola, altrimenti la virgola; le virgolette dei CSV
// sono rispettate. Le righe vuote si scartano, le celle vuote no: nell'orario
// una cella vuota è un'ora libera e sposta tutte le altre.
export function leggiTabella(testo) {
  const t = String(testo || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const sep = t.includes("\t") ? "\t" : t.includes(";") ? ";" : ",";
  const righe = [];
  let riga = [], cella = "", virgolette = false;
  for (let i = 0; i <= t.length; i++) {
    const c = t[i];
    if (virgolette) {
      if (c === '"' && t[i + 1] === '"') { cella += '"'; i++; }
      else if (c === '"') virgolette = false;
      else if (c === undefined) { riga.push(cella); righe.push(riga); }
      else cella += c;
    } else if (c === '"' && cella.trim() === "") {
      virgolette = true; cella = "";
    } else if (c === sep) {
      riga.push(cella); cella = "";
    } else if (c === "\n" || c === undefined) {
      riga.push(cella); righe.push(riga); riga = []; cella = "";
    } else {
      cella += c;
    }
  }
  return righe
    .map((r) => r.map((v) => v.trim()))
    .filter((r) => r.some((v) => v !== ""));
}

export const INTESTAZIONE = /^(docente|docenti|nome|nominativo|cognome|insegnante)\b/i;

const NOMI_COLONNA = { lun: "Lun", mar: "Mar", mer: "Mer", gio: "Gio", ven: "Ven", sab: "Sab" };

// Riconosce un'intestazione di colonna: "Lunedì", "LUN", "Lu", "lun 3",
// "Lunedì 3ª", "MAR-2". Tutta la cella deve essere così: un nome come "Marco
// Rossi" non è un giorno.
const GIORNO_INTESTAZIONE = new RegExp(
  "^(lu|ma|me|gi|ve|sa)(n|nedi|nedì|r|rtedi|rtedì|r?coledi|r?coledì|o|ovedi|ovedì|n|nerdi|nerdì|b|bato)?\\.?" +
  "\\s*[-_/]?\\s*(\\d{1,2})?\\s*(ª|°|a|ora)?\\s*\\(?\\s*(mensa|pranzo)?\\s*\\)?$", "i");

// "Lun intervallo 1", "LUN - INT. 2", "Martedì ricreazione": il numero indica
// quale intervallo della giornata (il primo se manca).
const INTERVALLO_INTESTAZIONE = new RegExp(
  "^(lu|ma|me|gi|ve|sa)(n|nedi|nedì|r|rtedi|rtedì|r?coledi|r?coledì|o|ovedi|ovedì|nerdi|nerdì|b|bato)?\\.?\\s*[-_/]?\\s*\\(?\\s*(intervallo|interv\\.?|int\\.?|ricreazione)\\s*(\\d)?\\s*\\)?$", "i");
const INTERVALLO_SOLO = /^\(?\s*(intervallo|interv\.?|int\.?|ricreazione)\s*(\d)?\s*\)?$/i;
const SIGLE_GIORNI = { lu: "lun", ma: "mar", me: "mer", gi: "gio", ve: "ven", sa: "sab" };

function intestazione(v) {
  const t = String(v).trim();
  const i = t.match(INTERVALLO_INTESTAZIONE);
  if (i) return { giorno: SIGLE_GIORNI[i[1].toLowerCase()], ora: null, intervallo: Number(i[4] || 1) };
  const m = t.match(GIORNO_INTESTAZIONE);
  if (!m) return null;
  const giorno = { lu: "lun", ma: "mar", me: "mer", gi: "gio", ve: "ven", sa: "sab" }[m[1].toLowerCase()];
  return { giorno, ora: m[3] ? Number(m[3]) : null, mensa: Boolean(m[5]) };
}

// Interpreta il valore di una casella dell'orario esportato: la classe, "D" se
// è a disposizione, vuota se è libero. Dalla classe si toglie quello che segue
// ("2B MAT", "2B - lab" → "2B").
export function cellaImportata(v) {
  const grezzo = String(v ?? "").trim().toUpperCase();
  const t = grezzo.replace(/\s+/g, "");
  if (!t || /^[-–—.]+$/.test(t)) return "";
  if (/^(D|A\/?D|POT|POTENZIAMENTO)$/.test(t) || t.startsWith("DISP")) return "D";
  // "MENSA 2A" o "MENSA - 2A": conta la classe con cui va in mensa.
  const mensa = grezzo.match(/^(MENSA|PRANZO)\W*(\d\s?[A-Z]{1,3})\b/);
  if (mensa) return mensa[2].replace(/\s/g, "");
  const m = grezzo.match(/^(\d\s?[A-Z]{1,3})[\s\-_/(]/);
  return m ? m[1].replace(/\s/g, "") : t;
}

// Legge un orario: una riga per docente, una colonna per ogni ora della
// settimana. Le colonne si riconoscono dall'intestazione:
//   - su una riga: "Docente · Lun 1 · Lun 2 · ... · Ven 6";
//   - su due righe, come negli export dei programmi per l'orario: i giorni
//     sopra (anche in celle unite, che copiate diventano vuote) e le ore sotto.
// Senza intestazione riconoscibile si assume l'ordine lunedì 1ª, 2ª... dei
// giorni di lezione impostati.
export function interpretaOrario(testo, impostazioni) {
  const righe = leggiTabella(testo);
  const avvisi = [];
  const mensa = impostazioni.oraMensa || null;
  if (!righe.length) return { docenti: [], avvisi, oreGiorno: impostazioni.oreGiorno };

  const oreDi = (v) => {
    const t = String(v).trim();
    if (mensa && /^\(?\s*(mensa|pranzo)\s*\)?$/i.test(t)) return mensa;
    const m = t.match(/^(\d{1,2})\s*(ª|°|a|ora)?\s*\(?\s*(mensa|pranzo)?\s*\)?$/i);
    return m ? Number(m[1]) : null;
  };
  // Una cella "Lun mensa" senza numero vale l'ora della mensa impostata.
  const colonna = (v) => {
    const c = intestazione(v);
    if (!c) return null;
    if (c.intervallo) return { giorno: c.giorno, intervallo: c.intervallo };
    const ora = c.ora || (c.mensa ? mensa : null);
    return { giorno: c.giorno, ora };
  };
  let colonne = null; // indice di colonna → { giorno, ora }
  let inizio = 0;

  // Intestazione su una riga: giorno e ora nella stessa cella.
  const una = righe[0].map((v) => { const c = colonna(v); return c && (c.ora || c.intervallo) ? c : null; });
  if (una.some(Boolean)) {
    colonne = una; inizio = 1;
  } else if (righe.length > 1 && righe[0].some((v) => intestazione(v))) {
    // Intestazione su due righe: il giorno vale fino al successivo.
    let giorno = null, pause = 0;
    colonne = righe[0].map((v, i) => {
      const nuovo = intestazione(v)?.giorno || (v ? null : giorno);
      if (nuovo !== giorno) pause = 0;
      giorno = nuovo;
      if (!giorno) return null;
      const sotto = String(righe[1][i] ?? "").trim();
      const p = sotto.match(INTERVALLO_SOLO);
      if (p) { pause = Number(p[2]) || pause + 1; return { giorno, intervallo: pause }; }
      const ora = oreDi(sotto);
      return ora ? { giorno, ora } : null;
    });
    inizio = 2;
  }
  if (colonne && !colonne.some(Boolean)) colonne = null;
  if (!colonne) {
    if (INTESTAZIONE.test(righe[0][0])) inizio = 1;
    colonne = [null];
    for (const g of impostazioni.giorni) {
      for (let o = 1; o <= impostazioni.oreGiorno; o++) colonne.push({ giorno: g, ora: o });
    }
    avvisi.push("Intestazione non riconosciuta: ho letto le colonne in ordine, dalla 1ª ora del " +
      `${NOMI_GIORNI[impostazioni.giorni[0]].toLowerCase()} in poi.`);
  }
  // Se il file ha più ore di quelle impostate (es. il pomeriggio), le ore al
  // giorno crescono fino all'ultima presente, al massimo 12.
  const pause = impostazioni.intervalli?.length || 0;
  const valide = (c) => c && impostazioni.giorni.includes(c.giorno) &&
    (c.intervallo ? c.intervallo <= pause : c.ora <= 12);
  const fuori = colonne.filter((c) => c && !valide(c));
  if (fuori.length) {
    avvisi.push(`${fuori.length} colonne cadono fuori dai giorni di lezione o dagli intervalli ` +
      "impostati e sono state ignorate.");
  }
  const oreGiorno = Math.max(impostazioni.oreGiorno,
    ...colonne.filter((c) => valide(c) && c.ora).map((c) => c.ora));
  if (oreGiorno > impostazioni.oreGiorno) {
    avvisi.push(`Il file arriva alla ${oreGiorno}ª ora: le ore al giorno passano da ` +
      `${impostazioni.oreGiorno} a ${oreGiorno}.`);
  }

  const docenti = [];
  for (const r of righe.slice(inizio)) {
    const nome = r[0];
    if (!nome) continue;
    const orario = {}, intervalli = {};
    for (const g of GIORNI) {
      orario[g] = Array(oreGiorno).fill("");
      intervalli[g] = Array(pause).fill("");
    }
    r.forEach((v, i) => {
      const c = colonne[i];
      if (!valide(c)) return;
      if (c.intervallo) intervalli[c.giorno][c.intervallo - 1] = cellaImportata(v);
      else orario[c.giorno][c.ora - 1] = cellaImportata(v);
    });
    docenti.push({ nome, orario, intervalli });
  }
  return { docenti, avvisi, oreGiorno };
}

// Prima riga del modello da scaricare: "Docente", poi un'ora per colonna, con
// la mensa segnata e, se impostati, gli intervalli (impostazioni.intervalli).
export function intestazioneModello(impostazioni) {
  const intest = ["Docente"];
  const intervalli = impostazioni.intervalli || [];
  for (const g of impostazioni.giorni) {
    for (let o = 1; o <= impostazioni.oreGiorno; o++) {
      intest.push(`${NOMI_COLONNA[g]} ${o}${o === impostazioni.oraMensa ? " (mensa)" : ""}`);
      const k = intervalli.indexOf(o);
      if (k >= 0) intest.push(`${NOMI_COLONNA[g]} intervallo ${k + 1}`);
    }
  }
  return intest;
}
