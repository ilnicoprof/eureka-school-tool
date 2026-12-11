// Interfaccia della pagina dei residui. La logica sta in logica.js.
// Tutti i dati restano nel browser (localStorage) e nel file di backup.

import {
  GIORNI, NOMI_GIORNI, MAX_ORE,
  datiVuoti, datiEsempio, intervalliVuoti, nomeOra, normalizzaDati, orarioVuoto, cambiaOreGiorno,
  leggiMinuti, formattaMinuti, residuoOra, settimana, calcola, inUnita, durataTipica,
  registraRecupero, eliminaRecupero, registroRecuperi, giorniEffettivi, nuovoAnno, oggi,
  durataIntervallo, cambiaIntervalli, giorniNelPeriodo,
  leggiOrarioScuola, applicaScuola, residuiScuola, modelloScuola, tabellaPerSostituzioni, usaComeMio,
} from "./logica.js?v=__VERSIONE__";

const CHIAVE = "eureka-residui";

let dati = carica();
let schedaAttiva = "orario";
// Tutta la scuola: testo incollato o letto da file, non ancora caricato.
let testoScuola = "";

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

// 40,6 con la virgola, al massimo un decimale.
const numero = (n) => n.toLocaleString("it-IT", { maximumFractionDigits: 1 });

// "35 lunedì", "1 sabato", "33 settimane", "40,6 settimane".
function volte(n, giorno) {
  if (imp().periodo !== "calendario") return `${numero(n)} ${n === 1 ? "settimana" : "settimane"}`;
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

const annoScolastico = () => imp().anno;

// Una riga che dice come si è contato l'anno, per il riepilogo e la stampa.
function comeSiConta(c) {
  const i = imp();
  if (i.periodo === "giorni") {
    const g = c.giorni;
    const dal = i.inizio && i.fine ? `dal ${dataBreve(i.inizio)} al ${dataBreve(i.fine)}: ` : "";
    return `${dal}${g.previsti} giorni previsti − ${g.tolti} di sospensione = ${g.effettivi} giorni di lezione,
      cioè ${numero(g.settimane)} settimane da ${i.giorni.length} giorni`;
  }
  if (i.periodo === "settimane") {
    return `${i.inizio && i.fine ? `dal ${dataBreve(i.inizio)} al ${dataBreve(i.fine)}: ` : ""}${i.settimane} settimane`;
  }
  return `dal ${dataBreve(i.inizio || oggi())} al ${dataBreve(i.fine || oggi())}, tolte feste e sospensioni`;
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
        <p>Se non l'hai ancora fatto, comincia da <b>Impostazioni e backup</b>: giorni di lezione,
          intervalli e periodo del conteggio (di solito dall'orario definitivo). Poi in <b>Il mio orario</b>,
          in ogni ora in cui sei in servizio, scrivi la classe (oppure <b>D</b> se sei a
          disposizione). Se le ore della tua scuola non durano 55 minuti, cambia la durata
          accanto a ogni ora. Il residuo compare subito qui in alto.</p>
        <div class="azioni">
          <button type="button" data-azione="esempio">Prova con un orario di esempio</button>
          <button type="button" class="secondario" data-azione="scheda" data-scheda="scuola">Carica l'orario di tutta la scuola</button>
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
        ${!c.valido ? "mancano i giorni dell'anno"
          : imp().periodo === "giorni" ? `in ${c.giorni.effettivi} giorni di lezione`
          : imp().periodo === "settimane" ? `in ${imp().settimane} settimane` : "dal calendario"}</div>
      <div>Già recuperati<span>${esc(formattaMinuti(c.recuperati))}</span>
        ${dati.recuperi.length} ${dati.recuperi.length === 1 ? "recupero" : "recuperi"}</div>
      <div>${credito ? "Recuperato in più" : "Da recuperare"}<span>${esc(saldo)}</span>
        ${c.valido && c.saldo > 0 ? `pari a ${esc(inOreDi(c.saldo))}` : c.valido ? "sei in pari" : "&nbsp;"}</div>
    </div>
    ${c.valido ? "" : `<p class="avviso">Per il conto dell'anno servono i giorni di lezione del ${esc(imp().anno)}:
      <button type="button" class="link" data-azione="scheda" data-scheda="impostazioni">inseriscili nelle impostazioni</button>.</p>`}`;
}

// Il conto dei giorni sotto le sospensioni: si riscrive anche mentre si digita.
function giorniEffettiviHtml(i) {
  const g = giorniEffettivi(i);
  return `${g.previsti} − ${g.tolti} = <b>${g.effettivi}</b>
    <span class="nota">giorni, cioè ${numero(g.settimane)} settimane da ${i.giorni.length} giorni</span>`;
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
      <tr class="${ora === i.oraMensa ? "mensa" : ""}${ora === i.oraMensa + 1 && i.oraMensa ? " pomeriggio" : ""}">
        <th scope="row">${nomeOra(i, ora)}</th>
        <td><input type="number" class="durata" min="1" max="240" inputmode="numeric"
          aria-label="Durata dell'ora ${nomeOra(i, ora)}, in minuti" data-cambia="durata" data-ora="${ora}" value="${i.durate[k]}"></td>
        ${giorni.map((g) => `
          <td><input type="text" class="cella" maxlength="20" autocomplete="off" placeholder=" "
            aria-label="${NOMI_GIORNI[g]}, ${ora === i.oraMensa ? "mensa" : `${ora}ª ora`}" data-cella="${g}" data-ora="${ora}"
            value="${esc(dati.orario[g][k])}"></td>`).join("")}
        <td class="per-ora ${r > 0 ? "debito" : r < 0 ? "credito" : ""}">${r ? esc(formattaMinuti(r, true)) : "—"}</td>
      </tr>${rigaIntervallo(ora)}`;
  }).join("");

  $("#orario").innerHTML = `
    <div class="pannello">
      <h2>Il mio orario</h2>
      <p class="nota">Scrivi la classe in ogni ora in cui sei in servizio, <b>D</b> se sei a
        disposizione: conta ogni casella piena. Nelle righe degli <b>intervalli</b> scrivi la classe o il
        luogo che sorvegli: l'intervallo è fuori dai ${durataTipica(i)} minuti, quindi ogni sorveglianza
        toglie i suoi minuti dal residuo. Nella riga della mensa scrivi la classe con cui ci
        vai; nei giorni senza rientro mensa e pomeriggio restano vuoti. Nella colonna <i>min</i> c'è quanto dura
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

// La riga dell'intervallo che segue un'ora, se c'è: si scrive la classe o il
// luogo sorvegliato, e ogni sorveglianza toglie la durata dell'intervallo.
function rigaIntervallo(ora) {
  const i = imp();
  const k = i.intervalli.indexOf(ora);
  if (k < 0) return "";
  const d = durataIntervallo(i, k);
  const nome = `${k + 1}° intervallo`;
  return `
      <tr class="intervallo">
        <th scope="row">${nome}</th>
        <td><input type="number" class="durata" min="0" max="120" inputmode="numeric"
          aria-label="Durata del ${nome}, in minuti" data-cambia="durata-intervallo" data-k="${k}" value="${d}"></td>
        ${i.giorni.map((g) => `
          <td><input type="text" class="cella" maxlength="20" autocomplete="off" placeholder=" "
            aria-label="${NOMI_GIORNI[g]}, sorveglianza del ${nome}" data-intervallo="${g}" data-k="${k}"
            value="${esc(dati.intervalli[g]?.[k] ?? "")}"></td>`).join("")}
        <td class="per-ora ${d ? "credito" : ""}">${d ? esc(formattaMinuti(-d)) : "—"}</td>
      </tr>`;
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
      ${i.intervalli.length ? `<tr><th scope="row" colspan="2">Intervalli</th>
        ${i.giorni.map((g) => `<td>${sett.giorni[g].intervalli}</td>`).join("")}<td><b>${sett.intervalli}</b></td></tr>` : ""}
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
  // Gli intervalli sorvegliati, se durano tutti uguale, entrano nella formula.
  const pause = [...new Set(i.durateIntervalli)];
  const meno = !sett.intervalli ? ""
    : pause.length === 1 ? ` − ${sett.intervalli} ${sett.intervalli === 1 ? "intervallo" : "intervalli"} × ${pause[0]} min`
    : ` − ${sett.intervalli} ${sett.intervalli === 1 ? "intervallo" : "intervalli"}`;
  const conto = durate.length === 1 && (sett.ore || sett.intervalli)
    ? `<p class="formula">${sett.ore} ${sett.ore === 1 ? "ora" : "ore"} × ${residuoOra(i, 1)} min${meno} =
        <b>${esc(formattaMinuti(sett.minuti))}</b> a settimana</p>`
    : sett.ore ? `<p class="formula">In una settimana: <b>${esc(formattaMinuti(sett.minuti))}</b></p>` : "";
  const regolaPause = i.intervalli.length
    ? `<p>Ogni intervallo che sorvegli (${pause.length === 1 ? `${pause[0]} minuti` : "la sua durata"}) è servizio
        in più, fuori dall'ora di lezione: si toglie dal residuo.</p>` : "";
  spieg.innerHTML = `<p>${regola}</p>${regolaPause}${conto}
    <p class="nota">Il conto sull'anno è nella scheda
      <button type="button" class="link" data-azione="scheda" data-scheda="anno">Il conto</button>.</p>`;
}

// ---------------------------------------------------------------------------
// Il conto

function disegnaAnno() {
  const i = imp();
  const c = calcola(dati);
  const g = c.giorni;
  const spiegazione = i.periodo === "giorni"
    ? `<ol class="passi">
        <li>Giorni di lezione: ${g.previsti} previsti − ${g.tolti} di sospensione = <b>${g.effettivi}</b>.</li>
        <li>La tua settimana ha ${i.giorni.length} giorni di lezione: ${g.effettivi} ÷ ${i.giorni.length} =
          <b>${numero(g.settimane)} settimane</b>.</li>
        <li>Ogni giorno della settimana conta ${numero(g.settimane)} volte: il residuo di ciascun giorno per
          ${numero(g.settimane)}, come nella tabella.</li>
      </ol>`
    : i.periodo === "settimane"
      ? `<p>Ogni giorno della settimana conta ${i.settimane} volte, una per settimana.</p>`
      : `<p>Ogni giorno della settimana conta quante volte cade davvero tra il primo e l'ultimo giorno di
          lezione, tolte feste e vacanze.</p>`;

  const conto = !c.valido
    ? `<p class="nota-mano">Mancano i giorni di lezione del ${esc(i.anno)}.</p>
       <button type="button" data-azione="scheda" data-scheda="impostazioni">Inseriscili nelle impostazioni</button>`
    : `
      ${spiegazione}
      <div class="tabella-scorre">
        <table class="conto">
          <thead><tr><th scope="col">Giorno</th><th scope="col">Ore</th><th scope="col">Intervalli</th><th scope="col">Residuo del giorno</th>
            <th scope="col">Quante volte</th><th scope="col">Totale</th></tr></thead>
          <tbody>${c.righe.map((r) => `
            <tr><td>${NOMI_GIORNI[r.giorno]}</td><td>${r.ore}</td><td>${r.intervalli}</td><td>${esc(formattaMinuti(r.minutiGiorno))}</td>
              <td>× ${esc(volte(r.volte, r.giorno))}</td><td><b>${esc(formattaMinuti(r.minuti))}</b></td></tr>`).join("")}
          </tbody>
          <tfoot><tr><th scope="row" colspan="5">Nell'anno</th><td><b>${esc(formattaMinuti(c.totale))}</b></td></tr></tfoot>
        </table>
      </div>
      <p>In tutto <b>${esc(formattaMinuti(c.totale))}</b>${c.totale > 0 ? `, pari a ${esc(inOreDi(c.totale))}` : ""}.</p>`;

  $("#anno").innerHTML = `
    <div class="pannello">
      <h2>Il conto dell'anno ${esc(i.anno)}, passo per passo</h2>
      ${conto}
      <p class="nota">I giorni dell'anno e il modo di contarli si cambiano in
        <button type="button" class="link" data-azione="scheda" data-scheda="impostazioni">Impostazioni</button>.</p>
    </div>`;
}

// Il riquadro dei dati dell'anno, nelle impostazioni.
function pannelloAnno() {
  const i = imp();
  const c = calcola(dati);
  const cal = i.periodo === "calendario" ? c.calendario : null;
  const modo = (valore, testo) => `<button type="button" class="chip" data-azione="periodo"
    data-valore="${valore}" aria-pressed="${i.periodo === valore}">${testo}</button>`;

  const nelPeriodo = giorniNelPeriodo(i);
  const dettaglio = i.periodo === "giorni" ? `
      <label class="campo">Giorni di lezione ${nelPeriodo === null ? "previsti dal calendario scolastico" : "nel periodo del conteggio"}
        <input type="number" min="0" max="366" data-cambia="giorniLezione" value="${i.giorniLezione || ""}" placeholder="es. 206"></label>
      ${nelPeriodo === null
        ? `<p class="nota">Contali come li fa la tua scuola: con la settimana corta i sabati non sono giorni di lezione.</p>`
        : `<div class="azioni"><button type="button" class="secondario" data-azione="conta-periodo">Contali dalle date: ${nelPeriodo} giorni</button></div>
           <p class="nota">Sono i giorni di lezione dal ${esc(dataBreve(i.inizio))} al ${esc(dataBreve(i.fine))}
             (${i.giorni.length} giorni a settimana), tolte le feste nazionali. Qui sotto togli vacanze e
             chiusure che cadono nel periodo: vacanze di Natale e di Pasqua, patrono, ponti…</p>`}
      <h3>Giorni di sospensione</h3>
      <table class="voci">
        <thead><tr><th scope="col">Voce</th><th scope="col">Giorni</th><th scope="col"><span class="nascosto">Elimina</span></th></tr></thead>
        <tbody>${i.voci.map((v, k) => `
          <tr><td><input type="text" maxlength="80" data-cambia="voce" data-i="${k}" value="${esc(v.voce)}"
                aria-label="Voce ${k + 1}"></td>
            <td><input type="number" min="0" max="366" data-cambia="voce-giorni" data-i="${k}" value="${v.giorni}"
                aria-label="Giorni di ${esc(v.voce || `voce ${k + 1}`)}"></td>
            <td class="elimina"><button type="button" class="icona pericolo" data-azione="elimina-voce" data-i="${k}"
                aria-label="Elimina ${esc(v.voce || `voce ${k + 1}`)}">✕</button></td></tr>`).join("")}
        </tbody>
        <tfoot><tr><th scope="row">Giorni di lezione effettivi</th>
          <td colspan="2" data-giorni-effettivi>${giorniEffettiviHtml(i)}</td></tr></tfoot>
      </table>
      <div class="azioni"><button type="button" class="secondario" data-azione="aggiungi-voce">+ una voce</button></div>`
    : i.periodo === "settimane" ? `
      <label class="campo">Settimane di lezione
        <input type="number" min="1" max="60" data-cambia="settimane" value="${i.settimane}"></label>
      <p class="nota">Ogni settimana conta uguale, anche quelle con un giorno di vacanza.
        ${nelPeriodo === null ? "" : `Contale dal ${esc(dataBreve(i.inizio))} al ${esc(dataBreve(i.fine))}.`}</p>`
    : `
      ${nelPeriodo === null ? `<p class="avviso">Indica sopra il periodo del conteggio.</p>` : ""}
      <label class="spunta"><input type="checkbox" data-cambia="festeNazionali" ${i.festeNazionali ? "checked" : ""}>
        Togli da sole le feste nazionali (Ognissanti, Immacolata, Natale, Pasquetta, 25 aprile, 1° maggio, 2 giugno…)</label>
      <label class="campo" for="sospensioni">Vacanze e giorni di chiusura, uno per riga</label>
      <textarea id="sospensioni" rows="6" data-cambia="sospensioni"
        placeholder="23/12 - 6/1 vacanze di Natale&#10;7/12 santo patrono&#10;15/2 - 16/2 Carnevale&#10;25/3 - 30/3 vacanze di Pasqua">${esc(i.sospensioni)}</textarea>
      <p class="nota">Un giorno o un intervallo, poi una descrizione facoltativa. L'anno si può
        omettere: da settembre a dicembre è quello di inizio, poi il successivo.</p>
      ${cal?.errori.length ? `<p class="avviso">Non capisco queste righe:
        ${cal.errori.map((e) => `<br>riga ${e.riga}: «${esc(e.testo)}»`).join("")}</p>` : ""}
      ${cal?.valido && cal.tolti.length ? `
        <details class="tolti"><summary>Giorni tolti dal conto: ${cal.tolti.length}</summary>
          <ul>${cal.tolti.map((t) => `<li>${esc(dataBreve(t.data))} · ${esc(t.nome)}</li>`).join("")}</ul>
        </details>` : ""}`;

  return `
    <div class="pannello">
      <h2>Anno scolastico</h2>
      <p class="nota">Questi dati cambiano ogni anno: li trovi nel calendario scolastico della regione e
        nelle delibere del Consiglio d'istituto.</p>
      <label class="campo">Anno scolastico
        <input type="text" maxlength="7" data-cambia="anno" value="${esc(i.anno)}" placeholder="2026/27"></label>
      <fieldset class="campo">
        <legend>Periodo del conteggio</legend>
        <div class="campi">
          <label class="campo">Dal (di solito il giorno dell'orario definitivo)
            <input type="date" data-cambia="inizio" value="${esc(i.inizio)}"></label>
          <label class="campo">Al (ultimo giorno di lezione)
            <input type="date" data-cambia="fine" value="${esc(i.fine)}"></label>
        </div>
        <p class="nota">I residui si contano con l'orario definitivo, che di solito non parte il primo
          giorno di scuola. ${i.periodo === "calendario" ? "Il calendario conta i giorni tra queste due date."
            : "Lasciale vuote se i giorni li indichi già per tutto l'anno."}</p>
        ${i.inizio && i.fine && i.fine < i.inizio ? `<p class="avviso">La data finale è prima di quella iniziale.</p>` : ""}
      </fieldset>
      <fieldset class="campo">
        <legend>Come contare i giorni di lezione</legend>
        <div class="modi">
          ${modo("giorni", "Giorni di scuola dell'anno")}
          ${modo("settimane", "Un numero di settimane")}
          ${modo("calendario", "Calendario giorno per giorno")}
        </div>
      </fieldset>
      ${dettaglio}
      <div class="azioni">
        <button type="button" class="pericolo" data-azione="nuovo-anno">Inizia un nuovo anno scolastico</button>
      </div>
      <p class="nota">A settembre: l'orario resta, i recuperi e i giorni dell'anno si azzerano.
        Prima esporta un backup, se vuoi conservare quelli dell'anno che finisce.</p>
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
    ${pannelloAnno()}

    <div class="pannello">
      <h2>La tua scuola</h2>
      <fieldset class="campo">
        <legend>Giorni di lezione</legend>
        ${GIORNI.map((g) => `<label class="spunta in-riga"><input type="checkbox" data-cambia="giorno" data-giorno="${g}"
          ${i.giorni.includes(g) ? "checked" : ""}> ${NOMI_GIORNI[g]}</label>`).join("")}
      </fieldset>
      <div class="campi">
        <label class="campo">Ore al giorno, mensa e pomeriggio compresi
          <input type="number" min="1" max="${MAX_ORE}" data-cambia="oreGiorno" value="${i.oreGiorno}"></label>
        <label class="campo">Ora della mensa (0 = nessuna)
          <input type="number" min="0" max="${MAX_ORE}" data-cambia="oraMensa" value="${i.oraMensa}"></label>
        <label class="campo">Intervallo dopo le ore (es. 2, 4; vuoto = nessuno)
          <input type="text" inputmode="numeric" data-cambia="intervalli" value="${esc(i.intervalli.join(", "))}"></label>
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
        <tr><td>${nomeOra(i, k + 1)}</td><td>${i.durate[k]} min</td>
          ${i.giorni.map((g) => `<td>${esc(dati.orario[g][k])}</td>`).join("")}</tr>
        ${i.intervalli.includes(k + 1) ? (() => {
          const n = i.intervalli.indexOf(k + 1);
          return `<tr><td>${n + 1}° intervallo</td><td>${durataIntervallo(i, n)} min</td>
            ${i.giorni.map((g) => `<td>${esc(dati.intervalli[g]?.[n] ?? "")}</td>`).join("")}</tr>`;
        })() : ""}`).join("")}
      </tbody>
    </table>
    <h2>Calcolo</h2>
    <table>
      <thead><tr><th>Giorno</th><th>Ore</th><th>Intervalli</th><th>Residuo del giorno</th><th>Quante volte</th><th>Totale</th></tr></thead>
      <tbody>${c.righe.map((r) => `<tr><td>${NOMI_GIORNI[r.giorno]}</td><td>${r.ore}</td><td>${r.intervalli}</td>
        <td>${esc(formattaMinuti(r.minutiGiorno))}</td><td>${esc(volte(r.volte, r.giorno))}</td>
        <td>${esc(formattaMinuti(r.minuti))}</td></tr>`).join("")}</tbody>
    </table>
    <p>Residuo settimanale: <b>${esc(formattaMinuti(c.settimana.minuti))}</b> ·
      nell'anno: <b>${esc(formattaMinuti(c.totale))}</b>
      (${esc(comeSiConta(c))}).</p>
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

// Righe di celle → CSV con il punto e virgola, che Excel in italiano apre bene.
function inCsv(righe) {
  return "\uFEFF" + righe.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
}

function csv() {
  const c = calcola(dati);
  const righe = [["Data", "Voce", "Minuti recuperati", "Minuti che restano"]];
  for (const r of [...registroRecuperi(dati, c.totale)].reverse()) {
    righe.push([dataBreve(r.data), r.causale || "recupero", r.minuti, r.resta]);
  }
  scarica(`residui-recuperi-${oggi()}.csv`, inCsv(righe), "text/csv");
}

// ---------------------------------------------------------------------------
// Tutta la scuola

function disegnaScuola() {
  const i = imp();
  const s = dati.scuola;
  const r = residuiScuola(dati);
  const elenco = !s.docenti.length ? "" : `
    <div class="pannello">
      <h2>Residui di tutti i docenti</h2>
      <p class="nota">Anno ${esc(i.anno)} · ${r.valido ? esc(comeSiConta(calcola(dati))) : "mancano i giorni dell'anno"} ·
        durate delle ore e mensa come nella scheda Il mio orario. Orario caricato il ${esc(dataBreve(s.data || oggi()))}.</p>
      ${r.valido ? "" : `<p class="avviso">Per il conto dell'anno servono i giorni di lezione del ${esc(i.anno)}:
        <button type="button" class="link" data-azione="scheda" data-scheda="impostazioni">inseriscili nelle impostazioni</button>.</p>`}
      <div class="tabella-scorre">
        <table class="scuola">
          <thead><tr><th scope="col">Docente</th><th scope="col">Ore a settimana</th><th scope="col">Intervalli</th><th scope="col">Residuo a settimana</th>
            <th scope="col">Nell'anno</th><th scope="col">In ore da ${durataTipica(i)} min</th>
            <th scope="col"><span class="nascosto">Azioni</span></th></tr></thead>
          <tbody>${r.righe.map((x) => `
            <tr><td class="nome">${esc(x.nome)}</td><td>${x.ore}</td><td>${x.intervalli}</td><td>${esc(formattaMinuti(x.settimana))}</td>
              <td><b>${r.valido ? esc(formattaMinuti(x.totale)) : "?"}</b></td>
              <td>${r.valido && x.totale > 0 ? esc(inOreDi(x.totale).replace(/ da \d+ min/, "")) : ""}</td>
              <td><button type="button" class="link" data-azione="usa-come-mio" data-i="${x.i}">usa come mio orario</button></td></tr>`).join("")}
          </tbody>
          <tfoot><tr><th scope="row">${r.righe.length} docenti</th><td>${r.righe.reduce((a, x) => a + x.ore, 0)}</td>
            <td>${r.righe.reduce((a, x) => a + x.intervalli, 0)}</td>
            <td>${esc(formattaMinuti(r.righe.reduce((a, x) => a + x.settimana, 0)))}</td>
            <td><b>${r.valido ? esc(formattaMinuti(r.totale)) : "?"}</b></td><td colspan="2"></td></tr></tfoot>
        </table>
      </div>
      <div class="azioni">
        <button type="button" data-azione="stampa-scuola">Stampa</button>
        <button type="button" class="secondario" data-azione="csv-scuola">Scarica la tabella (CSV)</button>
        <button type="button" class="secondario" data-azione="csv-sostituzioni" ${r.valido ? "" : "disabled"}>Scarica per Sostituzioni</button>
        <button type="button" class="pericolo" data-azione="svuota-scuola">Togli l'elenco</button>
      </div>
      <p class="nota"><i>Scarica per Sostituzioni</i> prepara il file con le ore da recuperare nell'anno di ogni
        docente: in Sostituzioni si importa da <i>Docenti e orario → Importa da Excel o da file → Ore da recuperare</i>.</p>
    </div>`;

  $("#scuola").innerHTML = `
    <div class="pannello">
      <h2>L'orario di tutta la scuola</h2>
      <p class="nota">Lo stesso modello delle Sostituzioni: una riga per docente e una colonna per ogni ora,
        <b>Docente · Lun 1 · … · Lun 7 (mensa) · Lun 8 · Lun 9 · Mar 1 · … · Ven 9</b>. Copia la tabella da Excel
        (o da un foglio Google) e incollala qui, oppure carica il file CSV. Le colonne degli intervalli
        (<b>Lun intervallo 1</b>, <b>Lun intervallo 2</b>…) sono le sorveglianze: contano, e tolgono i loro minuti. Se hai già un orario preparato per le Sostituzioni, va bene così.</p>
      <div class="azioni">
        <button type="button" class="secondario" data-azione="modello-scuola">Scarica il modello</button>
        <label class="bottone secondario">Carica un file CSV
          <input type="file" accept=".csv,.txt,text/csv,text/plain" data-cambia="file-scuola" hidden></label>
      </div>
      <label class="campo" for="testo-scuola">Oppure incolla qui la tabella</label>
      <textarea id="testo-scuola" rows="7" data-testo-scuola
        placeholder="Docente&#9;Lun 1&#9;Lun 2&#9;…&#10;M. R.&#9;2B&#9;2B&#9;…">${esc(testoScuola)}</textarea>
      <div id="anteprima-scuola"></div>
      <p class="nota">Nomi e orari dei colleghi restano solo in questo browser e nel tuo file di backup:
        non pubblicarlo. Nei nomi bastano le iniziali.</p>
    </div>
    ${elenco}`;
  aggiornaAnteprimaScuola();
}

// Aggiorna solo l'anteprima, così chi incolla non perde il punto in cui si trova.
function aggiornaAnteprimaScuola() {
  const el = $("#anteprima-scuola");
  if (!el) return;
  if (!testoScuola.trim()) { el.innerHTML = ""; return; }
  const letti = leggiOrarioScuola(testoScuola, imp());
  const n = letti.docenti.length;
  const sostituisce = dati.scuola.docenti.length ? ` al posto dei ${dati.scuola.docenti.length} caricati prima` : "";
  el.innerHTML = `
    ${letti.avvisi.map((a) => `<p class="avviso">${esc(a)}</p>`).join("")}
    ${n ? `<p class="nota-mano">Trovo ${n} ${n === 1 ? "docente" : "docenti"}:
        ${esc(letti.docenti.slice(0, 8).map((d) => d.nome).join(", "))}${n > 8 ? "…" : ""}</p>
      <div class="azioni"><button type="button" data-azione="carica-scuola">Carica l'orario di ${n}
        ${n === 1 ? "docente" : "docenti"}${esc(sostituisce)}</button>
        <button type="button" class="secondario" data-azione="annulla-scuola">Annulla</button></div>`
      : `<p class="avviso">Non trovo nessun docente: controlla che ci sia una riga per docente con il nome nella prima colonna.</p>`}`;
}

function stampaScuola() {
  const i = imp();
  const r = residuiScuola(dati);
  $("#stampa").innerHTML = `
    <h1>Residui orari dei docenti · a.s. ${esc(i.anno)}</h1>
    <p>${esc(comeSiConta(calcola(dati)))}. Ore da ${esc([...new Set(i.durate)].join(", "))} minuti
      rispetto a ${i.riferimento}.</p>
    <table>
      <thead><tr><th>Docente</th><th>Ore a settimana</th><th>Intervalli</th><th>Residuo a settimana</th><th>Nell'anno</th></tr></thead>
      <tbody>${r.righe.map((x) => `<tr><td>${esc(x.nome)}</td><td>${x.ore}</td><td>${x.intervalli}</td>
        <td>${esc(formattaMinuti(x.settimana))}</td><td>${esc(formattaMinuti(x.totale))}</td></tr>`).join("")}</tbody>
    </table>
    <p class="firma">Data ${esc(dataBreve(oggi()))}<br><br>Firma ______________________________</p>`;
  window.print();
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
  // Il riepilogo in alto riguarda il proprio orario: nella scheda della scuola
  // confonderebbe.
  $("#riepilogo").hidden = schedaAttiva === "scuola";
  disegnaRiepilogo();
  if (schedaAttiva === "scuola") disegnaScuola();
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
  "stampa-scuola": stampaScuola,
  "modello-scuola"() {
    scarica(`orario-docenti-modello-${oggi()}.csv`, inCsv(modelloScuola(dati)), "text/csv");
  },
  "csv-scuola"() {
    const r = residuiScuola(dati);
    scarica(`residui-docenti-${oggi()}.csv`, inCsv([
      ["Docente", "Ore a settimana", "Intervalli sorvegliati", "Minuti a settimana", "Minuti nell'anno", "Nell'anno"],
      ...r.righe.map((x) => [x.nome, x.ore, x.intervalli, x.settimana, x.totale, formattaMinuti(x.totale)]),
    ]), "text/csv");
  },
  "csv-sostituzioni"() {
    scarica(`ore-da-recuperare-${oggi()}.csv`, inCsv(tabellaPerSostituzioni(dati)), "text/csv");
  },
  "carica-scuola"() {
    applicaScuola(dati, leggiOrarioScuola(testoScuola, imp()));
    testoScuola = "";
    salva(); disegna();
  },
  "annulla-scuola"() { testoScuola = ""; disegna(); },
  "svuota-scuola"() {
    if (!confirm("Tolgo l'elenco dei docenti e i loro orari da questo browser? Il tuo orario resta.")) return;
    dati.scuola = { data: null, docenti: [] };
    salva(); disegna();
  },
  "usa-come-mio"(b) {
    const nome = dati.scuola.docenti[Number(b.dataset.i)]?.nome;
    if (!orarioVuotoDavvero() && !confirm(`Il tuo orario sarà sostituito da quello di ${nome}. Procedo?`)) return;
    usaComeMio(dati, Number(b.dataset.i));
    salva();
    mostraScheda("orario");
  },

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
    if (!confirm("Svuoto tutte le caselle dell'orario e degli intervalli? Durate e recuperi restano.")) return;
    dati.orario = orarioVuoto(imp().oreGiorno);
    dati.intervalli = intervalliVuoti(imp().intervalli.length);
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
  "conta-periodo"() {
    const n = giorniNelPeriodo(imp());
    if (n === null) return;
    imp().giorniLezione = n;
    salva(); disegna();
  },
  "aggiungi-voce"() { imp().voci.push({ voce: "", giorni: 0 }); salva(); disegna(); },
  "elimina-voce"(b) { imp().voci.splice(Number(b.dataset.i), 1); salva(); disegna(); },
  "nuovo-anno"() {
    if (!confirm("Inizio un nuovo anno scolastico? L'orario resta; recuperi registrati e giorni dell'anno "
      + "si azzerano. Se vuoi conservarli, annulla ed esporta prima un backup.")) return;
    nuovoAnno(dati);
    salva(); disegna();
  },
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
  anno(el) { if (/^\d{4}\/\d{2}$/.test(el.value.trim())) imp().anno = el.value.trim(); },
  giorniLezione(el) { imp().giorniLezione = Math.max(0, Math.min(366, Math.round(Number(el.value)) || 0)); },
  voce(el) { imp().voci[Number(el.dataset.i)].voce = el.value.trim().slice(0, 80); },
  "voce-giorni"(el) {
    imp().voci[Number(el.dataset.i)].giorni = Math.max(0, Math.min(366, Math.round(Number(el.value)) || 0));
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
  "durata-intervallo"(el) {
    const v = Math.round(Number(el.value));
    if (v >= 0 && v <= 120) imp().durateIntervalli[Number(el.dataset.k)] = v;
  },
  intervalli(el) { cambiaIntervalli(dati, el.value); },
  oraMensa(el) { imp().oraMensa = Math.max(0, Math.min(MAX_ORE, Math.trunc(Number(el.value)) || 0)); },
  riferimento(el) {
    const v = Math.round(Number(el.value));
    if (v > 0 && v <= 240) imp().riferimento = v;
  },
  docente(el) { dati.docente = el.value.trim().slice(0, 80); },
  "file-scuola"(el) {
    const file = el.files[0];
    el.value = "";
    if (!file) return false;
    if (/\.xlsx?$/i.test(file.name)) {
      alert("I file Excel non si leggono direttamente: in Excel scegli File → Salva con nome → CSV, "
        + "oppure copia la tabella e incollala nella casella.");
      return false;
    }
    const lettore = new FileReader();
    lettore.onload = () => { testoScuola = String(lettore.result); disegna(); };
    lettore.readAsText(file);
    return false;
  },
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

// I numeri dell'anno si contano a ogni tasto, senza ridisegnare la scheda
// (si perderebbe la casella in cui si sta scrivendo).
const NUMERI_ANNO = ["giorniLezione", "voce-giorni", "settimane"];
document.addEventListener("input", (ev) => {
  const el = ev.target.closest("[data-cambia]");
  if (!el || !NUMERI_ANNO.includes(el.dataset.cambia) || el.value === "") return;
  modifiche[el.dataset.cambia](el);
  salva();
  aggiornaStatoBackup();
  disegnaRiepilogo();
  const cella = $("[data-giorni-effettivi]");
  if (cella) cella.innerHTML = giorniEffettiviHtml(imp());
});

// Il testo incollato per la scuola aggiorna solo l'anteprima.
document.addEventListener("input", (ev) => {
  if (!ev.target.matches("[data-testo-scuola]")) return;
  testoScuola = ev.target.value;
  aggiornaAnteprimaScuola();
});

// Le caselle dell'orario e delle sorveglianze si salvano a ogni tasto e
// aggiornano solo i totali.
document.addEventListener("input", (ev) => {
  const el = ev.target.closest("[data-cella], [data-intervallo]");
  if (!el) return;
  if (el.dataset.cella) dati.orario[el.dataset.cella][Number(el.dataset.ora) - 1] = el.value.trim();
  else dati.intervalli[el.dataset.intervallo][Number(el.dataset.k)] = el.value.trim();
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

// Si parte dalle impostazioni finché non c'è un orario: prima il calendario, poi le ore.
mostraScheda(orarioVuotoDavvero() && !dati.scuola.docenti.length ? "impostazioni" : "orario");
