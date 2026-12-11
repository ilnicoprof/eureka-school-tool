// Interfaccia della pagina dei residui. La logica sta in logica.js.
// Tutti i dati restano nel browser (localStorage) e nel file di backup.

import {
  GIORNI, NOMI_GIORNI, MAX_ORE,
  datiVuoti, datiEsempio, normalizzaDati, orarioVuoto, cambiaOreGiorno,
  leggiMinuti, formattaMinuti, residuoOra, settimana, calcola, inUnita, durataTipica,
  registraRecupero, eliminaRecupero, registroRecuperi, oggi,
} from "./logica.js";

const CHIAVE = "eureka-residui";

let dati = carica();
let schedaAttiva = "orario";

// ---------------------------------------------------------------------------
// Salvataggio

function carica() {
  try {
    const testo = localStorage.getItem(CHIAVE);
    if (testo) return normalizzaDati(JSON.parse(testo));
  } catch (e) {
    console.error(e);
    alert("Non sono riuscito a leggere i dati salvati. Se hai un backup, importalo.");
  }
  return datiVuoti();
}

function salva() {
  try {
    localStorage.setItem(CHIAVE, JSON.stringify(dati));
  } catch (e) {
    console.error(e);
    alert("Non riesco a salvare nel browser: esporta subito un backup.");
  }
}

// ---------------------------------------------------------------------------
// Utilità

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);

const $ = (sel) => document.querySelector(sel);
const imp = () => dati.impostazioni;

function dataBreve(data) {
  const [a, m, g] = data.split("-");
  return `${g}/${m}/${a}`;
}

function scarica(nome, contenuto, tipo) {
  const url = URL.createObjectURL(new Blob([contenuto], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// "35 lunedì", "1 sabato", "33 settimane".
function volte(n, giorno) {
  if (imp().periodo === "settimane") return `${n} ${n === 1 ? "settimana" : "settimane"}`;
  const nome = NOMI_GIORNI[giorno].toLowerCase();
  return `${n} ${giorno === "sab" && n !== 1 ? "sabati" : nome}`;
}

// "27 ore da 55 min e 25 min"
function inOreDi(minuti) {
  const durata = durataTipica(imp());
  const { ore, resto } = inUnita(minuti, durata);
  let testo = `${ore} ${ore === 1 ? "ora" : "ore"} da ${durata} min`;
  if (resto) testo += ` e ${resto} min`;
  return testo;
}

function annoScolastico() {
  const rif = imp().inizio || oggi();
  const a = Number(rif.slice(0, 4)), m = Number(rif.slice(5, 7));
  const inizio = m >= 8 ? a : a - 1;
  return `${inizio}/${String(inizio + 1).slice(2)}`;
}

const orarioVuotoDavvero = () => !settimana(dati).ore;

// ---------------------------------------------------------------------------
// Testata e riepilogo, sempre visibili

function aggiornaStatoBackup() {
  const el = $("#stato-backup");
  if (orarioVuotoDavvero() && !dati.recuperi.length) { el.textContent = ""; return; }
  el.textContent = dati.ultimoBackup ? `Ultimo backup: ${dataBreve(dati.ultimoBackup)}` : "";
}

function disegnaRiepilogo() {
  const el = $("#riepilogo");
  if (orarioVuotoDavvero()) {
    el.innerHTML = `
      <div class="benvenuto">
        <h2>Per iniziare</h2>
        <p class="nota-mano">Scrivi le tue classi nell'orario: al conto pensa la pagina.</p>
        <p>In ogni ora in cui sei in servizio scrivi la classe (oppure <b>D</b> se sei a
          disposizione). Se le ore della tua scuola non durano 55 minuti, cambia la durata
          accanto a ogni ora. Il residuo compare subito qui in alto.</p>
        <div class="azioni">
          <button type="button" data-azione="esempio">Prova con un orario di esempio</button>
          <button type="button" class="secondario" data-azione="scheda" data-scheda="impostazioni">Riprendi un backup</button>
        </div>
      </div>`;
    return;
  }
  const c = calcola(dati);
  const anno = c.valido ? formattaMinuti(c.totale) : "?";
  const saldo = c.valido ? formattaMinuti(Math.abs(c.saldo)) : "?";
  const credito = c.valido && c.saldo < 0;
  const settimanaCredito = c.settimana.minuti < 0;
  el.innerHTML = `
    <div class="numeri">
      <div>${settimanaCredito ? "A credito a settimana" : "A settimana"}<span>${esc(formattaMinuti(Math.abs(c.settimana.minuti)))}</span>
        ${c.settimana.ore} ${c.settimana.ore === 1 ? "ora" : "ore"} di servizio</div>
      <div>Nell'anno<span>${esc(anno)}</span>
        ${c.valido ? (imp().periodo === "settimane" ? `in ${imp().settimane} settimane` : "dal calendario") : "manca il periodo"}</div>
      <div>Già recuperati<span>${esc(formattaMinuti(c.recuperati))}</span>
        ${dati.recuperi.length} ${dati.recuperi.length === 1 ? "recupero" : "recuperi"}</div>
      <div>${credito ? "Recuperato in più" : "Da recuperare"}<span>${esc(saldo)}</span>
        ${c.valido && c.saldo > 0 ? `pari a ${esc(inOreDi(c.saldo))}` : c.valido ? "sei in pari" : "&nbsp;"}</div>
    </div>
    ${c.valido ? "" : `<p class="avviso">Per il conto dell'anno manca il periodo:
      <button type="button" class="link" data-azione="scheda" data-scheda="anno">impostalo nella scheda Anno scolastico</button>.</p>`}`;
}

// ---------------------------------------------------------------------------
// Il mio orario

function disegnaOrario() {
  const i = imp();
  const giorni = i.giorni;
  const righe = Array.from({ length: i.oreGiorno }, (_, k) => {
    const ora = k + 1;
    const r = residuoOra(i, ora);
    return `
      <tr>
        <th scope="row">${ora}ª</th>
        <td><input type="number" class="durata" min="1" max="240" inputmode="numeric"
          aria-label="Durata della ${ora}ª ora, in minuti" data-cambia="durata" data-ora="${ora}" value="${i.durate[k]}"></td>
        ${giorni.map((g) => `
          <td><input type="text" class="cella" maxlength="20" autocomplete="off" placeholder=" "
            aria-label="${NOMI_GIORNI[g]}, ${ora}ª ora" data-cella="${g}" data-ora="${ora}"
            value="${esc(dati.orario[g][k])}"></td>`).join("")}
        <td class="per-ora ${r > 0 ? "debito" : r < 0 ? "credito" : ""}">${r ? esc(formattaMinuti(r, true)) : "—"}</td>
      </tr>`;
  }).join("");

  $("#orario").innerHTML = `
    <div class="pannello">
      <h2>Il mio orario</h2>
      <p class="nota">Scrivi la classe in ogni ora in cui sei in servizio, <b>D</b> se sei a
        disposizione: conta ogni casella piena. Nella colonna <i>min</i> c'è quanto dura
        ciascuna ora nella tua scuola; l'ultima colonna dice quanto lascia da recuperare
        rispetto a un'ora da ${i.riferimento} minuti.</p>
      <div class="tabella-scorre">
        <table class="orario">
          <thead>
            <tr><th scope="col">Ora</th><th scope="col">min</th>
              ${giorni.map((g) => `<th scope="col">${NOMI_GIORNI[g].slice(0, 3)}</th>`).join("")}
              <th scope="col">Residuo</th></tr>
          </thead>
          <tbody>${righe}</tbody>
          <tfoot id="totali-orario"></tfoot>
        </table>
      </div>
      <div class="azioni">
        <button type="button" class="secondario" data-azione="aggiungi-ora" ${i.oreGiorno >= MAX_ORE ? "disabled" : ""}>+ un'ora</button>
        <button type="button" class="secondario" data-azione="togli-ora" ${i.oreGiorno <= 1 ? "disabled" : ""}>− un'ora</button>
        <button type="button" class="pericolo" data-azione="svuota-orario">Svuota l'orario</button>
      </div>
    </div>
    <div class="pannello">
      <h2>Come si calcola</h2>
      <div id="spiegazione-settimana"></div>
    </div>`;
  aggiornaTotaliOrario();
}

// Aggiorna solo i totali sotto la griglia e la spiegazione, senza ridisegnare
// le caselle: chi sta scrivendo non perde il punto in cui si trova.
function aggiornaTotaliOrario() {
  const i = imp();
  const sett = settimana(dati);
  const piede = $("#totali-orario");
  if (piede) {
    piede.innerHTML = `
      <tr><th scope="row" colspan="2">Ore</th>
        ${i.giorni.map((g) => `<td>${sett.giorni[g].ore}</td>`).join("")}<td><b>${sett.ore}</b></td></tr>
      <tr><th scope="row" colspan="2">Residuo</th>
        ${i.giorni.map((g) => `<td>${esc(formattaMinuti(sett.giorni[g].minuti))}</td>`).join("")}
        <td><b>${esc(formattaMinuti(sett.minuti))}</b></td></tr>`;
  }
  const spieg = $("#spiegazione-settimana");
  if (!spieg) return;
  const durate = [...new Set(i.durate)];
  const regola = durate.length === 1
    ? `Ogni ora dura ${durate[0]} minuti invece di ${i.riferimento}: ${residuoOra(i, 1) >= 0
      ? `restano ${residuoOra(i, 1)} minuti da recuperare per ogni ora di servizio`
      : `ogni ora di servizio dà ${-residuoOra(i, 1)} minuti in più`}.`
    : `Le ore non durano tutte uguali: ogni ora lascia ${i.riferimento} minuti meno la sua
       durata (colonna <i>Residuo</i>); le ore più lunghe di ${i.riferimento} minuti tolgono minuti dal conto.`;
  const conto = durate.length === 1 && sett.ore
    ? `<p class="formula">${sett.ore} ${sett.ore === 1 ? "ora" : "ore"} × ${residuoOra(i, 1)} min =
        <b>${esc(formattaMinuti(sett.minuti))}</b> a settimana</p>`
    : sett.ore ? `<p class="formula">In una settimana: <b>${esc(formattaMinuti(sett.minuti))}</b></p>` : "";
  spieg.innerHTML = `<p>${regola}</p>${conto}
    <p class="nota">Il conto sull'anno, settimana per settimana o con il calendario vero, è nella scheda
      <button type="button" class="link" data-azione="scheda" data-scheda="anno">Anno scolastico</button>.</p>`;
}

// ---------------------------------------------------------------------------
// Anno scolastico

function disegnaAnno() {
  const i = imp();
  const c = calcola(dati);
  const cal = c.calendario;
  const settimane = i.periodo === "settimane";

  const periodo = settimane ? `
      <label class="campo">Settimane di lezione
        <input type="number" min="1" max="60" data-cambia="settimane" value="${i.settimane}"></label>
      <p class="nota">Il numero lo decide la scuola (spesso 33): chiedi quello deliberato. Con un
        numero fisso ogni settimana conta uguale, anche quelle con un giorno di vacanza.</p>`
    : `
      <div class="campi">
        <label class="campo">Primo giorno di lezione
          <input type="date" data-cambia="inizio" value="${esc(i.inizio)}"></label>
        <label class="campo">Ultimo giorno di lezione
          <input type="date" data-cambia="fine" value="${esc(i.fine)}"></label>
      </div>
      <label class="spunta"><input type="checkbox" data-cambia="festeNazionali" ${i.festeNazionali ? "checked" : ""}>
        Togli da sole le feste nazionali (Ognissanti, Immacolata, Natale, Pasquetta, 25 aprile, 1° maggio, 2 giugno…)</label>
      <label class="campo" for="sospensioni">Vacanze e giorni di chiusura, uno per riga</label>
      <textarea id="sospensioni" rows="6" data-cambia="sospensioni"
        placeholder="23/12 - 6/1 vacanze di Natale&#10;7/12 santo patrono&#10;15/2 - 16/2 Carnevale&#10;25/3 - 30/3 vacanze di Pasqua">${esc(i.sospensioni)}</textarea>
      <p class="nota">Un giorno o un intervallo, poi una descrizione facoltativa. L'anno si può
        omettere: da settembre a dicembre è quello di inizio, poi il successivo. Le date si
        trovano nel calendario scolastico della regione e nelle delibere del Consiglio d'istituto.</p>
      ${cal?.errori.length ? `<p class="avviso">Non capisco queste righe:
        ${cal.errori.map((e) => `<br>riga ${e.riga}: «${esc(e.testo)}»`).join("")}</p>` : ""}
      ${cal?.valido && cal.tolti.length ? `
        <details class="tolti"><summary>Giorni tolti dal conto: ${cal.tolti.length}</summary>
          <ul>${cal.tolti.map((t) => `<li>${esc(dataBreve(t.data))} · ${esc(t.nome)}</li>`).join("")}</ul>
        </details>` : ""}`;

  const conto = !c.valido
    ? `<p class="nota-mano">${settimane ? "Indica il numero di settimane." : "Indica il primo e l'ultimo giorno di lezione."}</p>`
    : `
      <div class="tabella-scorre">
        <table class="conto">
          <thead><tr><th scope="col">Giorno</th><th scope="col">Ore</th><th scope="col">Residuo del giorno</th>
            <th scope="col">Quante volte</th><th scope="col">Totale</th></tr></thead>
          <tbody>${c.righe.map((r) => `
            <tr><td>${NOMI_GIORNI[r.giorno]}</td><td>${r.ore}</td><td>${esc(formattaMinuti(r.minutiGiorno))}</td>
              <td>× ${esc(volte(r.volte, r.giorno))}</td><td><b>${esc(formattaMinuti(r.minuti))}</b></td></tr>`).join("")}
          </tbody>
          <tfoot><tr><th scope="row" colspan="4">Nell'anno</th><td><b>${esc(formattaMinuti(c.totale))}</b></td></tr></tfoot>
        </table>
      </div>
      <p>${settimane
        ? `${esc(formattaMinuti(c.settimana.minuti))} a settimana × ${i.settimane} settimane =
           <b>${esc(formattaMinuti(c.totale))}</b>${c.totale > 0 ? `, pari a ${esc(inOreDi(c.totale))}` : ""}.`
        : `Ogni giorno della settimana conta quante volte cade davvero tra il primo e l'ultimo giorno di
           lezione, tolte feste e vacanze: per questo il totale può essere diverso da quello "a settimane".
           ${c.totale > 0 ? `In tutto <b>${esc(formattaMinuti(c.totale))}</b>, pari a ${esc(inOreDi(c.totale))}.` : ""}`}</p>`;

  $("#anno").innerHTML = `
    <div class="pannello">
      <h2>Su quale periodo</h2>
      <div class="modi" role="group" aria-label="Come contare l'anno">
        <button type="button" class="chip" data-azione="periodo" data-valore="settimane" aria-pressed="${settimane}">Un numero di settimane</button>
        <button type="button" class="chip" data-azione="periodo" data-valore="calendario" aria-pressed="${!settimane}">Il calendario vero</button>
      </div>
      ${periodo}
    </div>
    <div class="pannello">
      <h2>Il conto, passo per passo</h2>
      ${conto}
    </div>`;
}

// ---------------------------------------------------------------------------
// Recuperi fatti

function disegnaRecuperi() {
  const c = calcola(dati);
  const registro = registroRecuperi(dati, c.totale);
  const tipica = durataTipica(imp());
  $("#recuperi").innerHTML = `
    <div class="pannello">
      <h2>Registra un recupero</h2>
      <form class="campi" data-form="recupero">
        <label class="campo">Data <input type="date" name="data" value="${oggi()}" required></label>
        <label class="campo">Quanto <input type="text" name="minuti" value="${tipica}" required
          placeholder="55, 1h, 1:50" inputmode="text"></label>
        <label class="campo voce">Che cosa <input type="text" name="causale" list="voci" maxlength="80"
          placeholder="supplenza in 2B"></label>
        <datalist id="voci">
          <option value="supplenza"><option value="sorveglianza"><option value="uscita didattica">
          <option value="progetto"><option value="attività di recupero">
        </datalist>
        <div class="azioni"><button type="submit">Registra</button></div>
      </form>
      <p class="nota">Un numero da solo sono minuti (55); si può scrivere anche 1h, 1h 30 o 1:30.
        Nel registro non scrivere nomi di alunni.</p>
    </div>
    <div class="pannello">
      <h2>Registro</h2>
      ${registro.length ? `
        <div class="tabella-scorre">
          <table class="registro">
            <thead><tr><th scope="col">Data</th><th scope="col">Voce</th><th scope="col">Recuperati</th>
              <th scope="col">Restano</th><th scope="col"><span class="nascosto">Elimina</span></th></tr></thead>
            <tbody>${registro.map((r) => `
              <tr><td>${esc(dataBreve(r.data))}</td><td>${esc(r.causale || "recupero")}</td>
                <td class="meno">${esc(formattaMinuti(-r.minuti))}</td>
                <td>${esc(formattaMinuti(r.resta))}</td>
                <td class="elimina"><button type="button" class="icona pericolo" data-azione="elimina-recupero"
                  data-n="${r.n}" aria-label="Elimina il recupero del ${esc(dataBreve(r.data))}">✕</button></td></tr>`).join("")}
            </tbody>
          </table>
        </div>`
      : `<p class="nota-mano">Ancora nessun recupero registrato.</p>`}
      <div class="azioni">
        <button type="button" data-azione="stampa">Stampa il prospetto</button>
        <button type="button" class="secondario" data-azione="csv" ${registro.length ? "" : "disabled"}>Scarica il registro (CSV)</button>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Impostazioni e backup

function disegnaImpostazioni() {
  const i = imp();
  $("#impostazioni").innerHTML = `
    <div class="pannello">
      <h2>La tua scuola</h2>
      <fieldset class="campo">
        <legend>Giorni di lezione</legend>
        ${GIORNI.map((g) => `<label class="spunta in-riga"><input type="checkbox" data-cambia="giorno" data-giorno="${g}"
          ${i.giorni.includes(g) ? "checked" : ""}> ${NOMI_GIORNI[g]}</label>`).join("")}
      </fieldset>
      <div class="campi">
        <label class="campo">Ore al giorno
          <input type="number" min="1" max="${MAX_ORE}" data-cambia="oreGiorno" value="${i.oreGiorno}"></label>
        <label class="campo">Un'ora "piena" dura, in minuti
          <input type="number" min="1" max="240" data-cambia="riferimento" value="${i.riferimento}"></label>
      </div>
      <div class="azioni">
        <label class="campo in-riga">Tutte le ore durano
          <input type="number" min="1" max="240" id="durata-tutte" value="${durataTipica(i)}"> min</label>
        <button type="button" class="secondario" data-azione="durata-tutte">Applica a tutte</button>
      </div>
      <p class="nota">Il residuo di ogni ora è la durata piena (di solito 60) meno quanto dura davvero.
        Le durate delle singole ore si cambiano anche nella scheda Il mio orario.</p>
    </div>

    <div class="pannello">
      <h2>Prospetto da stampare</h2>
      <label class="campo">Nome del docente, come deve comparire sul prospetto
        <input type="text" maxlength="80" data-cambia="docente" value="${esc(dati.docente)}" placeholder="facoltativo"></label>
    </div>

    <div class="pannello">
      <h2>Backup</h2>
      <p class="nota">I dati sono salvati solo in questo browser. Con un backup li ritrovi su un altro
        computer, o se il browser viene ripulito.</p>
      <div class="azioni">
        <button type="button" data-azione="esporta">Esporta backup</button>
        <label class="bottone secondario">Importa backup
          <input type="file" accept=".json,application/json" data-cambia="importa" hidden></label>
        <button type="button" class="secondario" data-azione="esempio">Carica l'orario di esempio</button>
        <button type="button" class="pericolo" data-azione="cancella-tutto">Ricomincia da zero</button>
      </div>
    </div>`;
}

function esporta() {
  dati.ultimoBackup = oggi();
  salva();
  scarica(`residui-backup-${oggi()}.json`, JSON.stringify(dati, null, 2), "application/json");
  disegna();
}

function importaBackup(file) {
  const lettore = new FileReader();
  lettore.onload = () => {
    try {
      const nuovi = normalizzaDati(JSON.parse(lettore.result));
      if (!orarioVuotoDavvero() && !confirm("Il backup sostituirà orario e recuperi attuali. Procedo?")) return;
      dati = nuovi;
      salva();
      mostraScheda("orario");
    } catch (e) {
      alert("Il file non è un backup valido di Eureka! Residui.");
    }
  };
  lettore.readAsText(file);
}

// ---------------------------------------------------------------------------
// Stampa e CSV

function stampa() {
  const i = imp();
  const c = calcola(dati);
  const registro = registroRecuperi(dati, c.totale);
  $("#stampa").innerHTML = `
    <h1>Prospetto dei residui orari · a.s. ${esc(annoScolastico())}</h1>
    ${dati.docente ? `<p>Docente: <b>${esc(dati.docente)}</b></p>` : ""}
    <h2>Orario settimanale</h2>
    <table>
      <thead><tr><th>Ora</th><th>Durata</th>${i.giorni.map((g) => `<th>${NOMI_GIORNI[g]}</th>`).join("")}</tr></thead>
      <tbody>${Array.from({ length: i.oreGiorno }, (_, k) => `
        <tr><td>${k + 1}ª</td><td>${i.durate[k]} min</td>
          ${i.giorni.map((g) => `<td>${esc(dati.orario[g][k])}</td>`).join("")}</tr>`).join("")}
      </tbody>
    </table>
    <h2>Calcolo</h2>
    <table>
      <thead><tr><th>Giorno</th><th>Ore</th><th>Residuo del giorno</th><th>Quante volte</th><th>Totale</th></tr></thead>
      <tbody>${c.righe.map((r) => `<tr><td>${NOMI_GIORNI[r.giorno]}</td><td>${r.ore}</td>
        <td>${esc(formattaMinuti(r.minutiGiorno))}</td><td>${esc(volte(r.volte, r.giorno))}</td>
        <td>${esc(formattaMinuti(r.minuti))}</td></tr>`).join("")}</tbody>
    </table>
    <p>Residuo settimanale: <b>${esc(formattaMinuti(c.settimana.minuti))}</b> ·
      nell'anno: <b>${esc(formattaMinuti(c.totale))}</b>
      (${i.periodo === "settimane" ? `${i.settimane} settimane`
        : `dal ${esc(dataBreve(i.inizio || oggi()))} al ${esc(dataBreve(i.fine || oggi()))}, tolte feste e sospensioni`}).</p>
    ${registro.length ? `
      <h2>Recuperi</h2>
      <table>
        <thead><tr><th>Data</th><th>Voce</th><th>Recuperati</th><th>Restano</th></tr></thead>
        <tbody>${[...registro].reverse().map((r) => `<tr><td>${esc(dataBreve(r.data))}</td>
          <td>${esc(r.causale || "recupero")}</td><td>${esc(formattaMinuti(r.minuti))}</td>
          <td>${esc(formattaMinuti(r.resta))}</td></tr>`).join("")}</tbody>
      </table>` : ""}
    <p>Recuperati: <b>${esc(formattaMinuti(c.recuperati))}</b> ·
      ${c.saldo >= 0 ? "da recuperare" : "recuperati in più"}: <b>${esc(formattaMinuti(Math.abs(c.saldo)))}</b></p>
    <p class="firma">Data ${esc(dataBreve(oggi()))}<br><br>Firma ______________________________</p>`;
  window.print();
}

function csv() {
  const c = calcola(dati);
  const righe = [["Data", "Voce", "Minuti recuperati", "Minuti che restano"]];
  for (const r of [...registroRecuperi(dati, c.totale)].reverse()) {
    righe.push([dataBreve(r.data), r.causale || "recupero", r.minuti, r.resta]);
  }
  const testo = righe.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  scarica(`residui-recuperi-${oggi()}.csv`, "﻿" + testo, "text/csv");
}

// ---------------------------------------------------------------------------
// Disegno

function mostraScheda(nome) {
  schedaAttiva = nome;
  for (const s of document.querySelectorAll(".scheda")) s.hidden = s.id !== nome;
  for (const b of document.querySelectorAll(".schede button")) {
    b.setAttribute("aria-current", b.dataset.scheda === nome ? "page" : "false");
  }
  disegna();
}

function disegna() {
  aggiornaStatoBackup();
  disegnaRiepilogo();
  if (schedaAttiva === "orario") disegnaOrario();
  if (schedaAttiva === "anno") disegnaAnno();
  if (schedaAttiva === "recuperi") disegnaRecuperi();
  if (schedaAttiva === "impostazioni") disegnaImpostazioni();
}

// ---------------------------------------------------------------------------
// Azioni (clic) e modifiche (change)

const azioni = {
  scheda: (b) => mostraScheda(b.dataset.scheda),
  esporta,
  stampa,
  csv,

  esempio() {
    if (!orarioVuotoDavvero() && !confirm("L'orario di esempio sostituirà il tuo. Procedo?")) return;
    dati = datiEsempio();
    salva();
    mostraScheda("orario");
  },
  "cancella-tutto"() {
    if (!confirm("Ricomincio da zero? Cancello orario, recuperi e impostazioni da questo browser.")) return;
    dati = datiVuoti();
    salva();
    mostraScheda("orario");
  },
  "svuota-orario"() {
    if (!confirm("Svuoto tutte le caselle dell'orario? Durate e recuperi restano.")) return;
    dati.orario = orarioVuoto(imp().oreGiorno);
    salva(); disegna();
  },
  "aggiungi-ora"() { cambiaOreGiorno(dati, imp().oreGiorno + 1); salva(); disegna(); },
  "togli-ora"() {
    const ultima = imp().oreGiorno - 1;
    if (GIORNI.some((g) => dati.orario[g][ultima])
      && !confirm(`Nella ${ultima + 1}ª ora hai delle classi: le tolgo?`)) return;
    cambiaOreGiorno(dati, imp().oreGiorno - 1); salva(); disegna();
  },
  "durata-tutte"() {
    const v = Math.round(Number($("#durata-tutte").value));
    if (!(v > 0 && v <= 240)) return;
    imp().durate = imp().durate.map(() => v);
    salva(); disegna();
  },
  periodo(b) { imp().periodo = b.dataset.valore; salva(); disegna(); },
  "elimina-recupero"(b) {
    if (!confirm("Elimino questo recupero dal registro?")) return;
    eliminaRecupero(dati, Number(b.dataset.n));
    salva(); disegna();
  },
};

const modifiche = {
  durata(el) {
    const v = Math.round(Number(el.value));
    if (v > 0 && v <= 240) imp().durate[Number(el.dataset.ora) - 1] = v;
  },
  settimane(el) { imp().settimane = Math.max(0, Math.min(60, Number(el.value) || 0)); },
  inizio(el) { imp().inizio = el.value; },
  fine(el) { imp().fine = el.value; },
  festeNazionali(el) { imp().festeNazionali = el.checked; },
  sospensioni(el) { imp().sospensioni = el.value; },
  giorno(el) {
    const scelti = new Set(imp().giorni);
    if (el.checked) scelti.add(el.dataset.giorno); else scelti.delete(el.dataset.giorno);
    if (!scelti.size) { el.checked = true; return; }
    imp().giorni = GIORNI.filter((g) => scelti.has(g));
  },
  oreGiorno(el) { cambiaOreGiorno(dati, el.value); },
  riferimento(el) {
    const v = Math.round(Number(el.value));
    if (v > 0 && v <= 240) imp().riferimento = v;
  },
  docente(el) { dati.docente = el.value.trim().slice(0, 80); },
  importa(el) { if (el.files[0]) importaBackup(el.files[0]); el.value = ""; return false; },
};

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-azione]");
  if (!b || !azioni[b.dataset.azione]) return;
  azioni[b.dataset.azione](b);
});

document.addEventListener("change", (ev) => {
  const el = ev.target.closest("[data-cambia]");
  if (!el || !modifiche[el.dataset.cambia]) return;
  if (modifiche[el.dataset.cambia](el) === false) return;
  salva();
  disegna();
});

// Le caselle dell'orario si salvano a ogni tasto e aggiornano solo i totali.
document.addEventListener("input", (ev) => {
  const el = ev.target.closest("[data-cella]");
  if (!el) return;
  dati.orario[el.dataset.cella][Number(el.dataset.ora) - 1] = el.value.trim();
  salva();
  aggiornaStatoBackup();
  aggiornaTotaliOrario();
  disegnaRiepilogo();
});

document.addEventListener("submit", (ev) => {
  const form = ev.target.closest("[data-form=recupero]");
  if (!form) return;
  ev.preventDefault();
  const f = new FormData(form);
  try {
    registraRecupero(dati, { data: f.get("data"), minuti: leggiMinuti(f.get("minuti")), causale: f.get("causale") });
  } catch (e) {
    alert(e.message);
    return;
  }
  salva();
  disegna();
});

mostraScheda("orario");
