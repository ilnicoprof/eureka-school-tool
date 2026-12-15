// Interfaccia della pagina delle sostituzioni. La logica sta in logica.js.
// Tutti i dati restano nel browser (localStorage) e nel file di backup.

import {
  GIORNI, NOMI_GIORNI, CRITERI, TIPI,
  datiVuoti, giornataVuota, normalizzaDati, normalizzaCella, normalizzaClasse,
  nuovoDocente, giornoDaData, oggi, proponi, conferma, annullaGiornata, riepilogoMese,
  annullaSostituzione, registraMovimento, eliminaMovimento, registroDocente, riepilogoDocenti,
  nomeOra, normalizzaIntervalli, durataOra, leggiMinuti, formattaMinuti, minutiInOre, interpretaElenco, aggiungiDocenti, interpretaOrario, interpretaResidui,
  applicaOrario, applicaResidui, modelloOrario, modelloResidui, orarioDaFet, applicaOrarioFet,
} from "./logica.js?v=__VERSIONE__";
import { leggiRisultato } from "../orario/risultato.js?v=__VERSIONE__";
import { datiEsempio } from "./esempio.js?v=__VERSIONE__";

const CHIAVE = "eureka-sostituzioni";
const GIORNI_SENZA_BACKUP = 7;

let dati = carica();
let schedaAttiva = "giornata";
let docenteAperto = null;
let docenteRegistro = null;
// Importazione: modalità scelta, testo incollato o letto da file, esito.
let modoImport = "elenco";
let testoImport = "";
let esitoImport = "";
let importAperto = null; // null: aperto solo finché non ci sono docenti
// Orario letto dal file di FET, in attesa di conferma: { file, docenti, avvisi, oreGiorno, scelti }.
let fetLetto = null;
let meseStorico = oggi().slice(0, 7);
let messaggio = "";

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
  aggiornaStatoBackup();
}

// ---------------------------------------------------------------------------
// Utilità

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);

const $ = (sel) => document.querySelector(sel);
const docente = (id) => dati.docenti.find((d) => d.id === id);
const nomeDi = (id) => docente(id)?.nome ?? "(docente eliminato)";
const ordinati = () => [...dati.docenti].sort((a, b) => a.nome.localeCompare(b.nome, "it"));

function dataEstesa(data) {
  const [a, m, g] = data.split("-").map(Number);
  return new Date(a, m - 1, g).toLocaleDateString("it-IT", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

function dataBreve(data) {
  const [a, m, g] = data.split("-");
  return `${g}/${m}/${a}`;
}

function giorniTra(da, a) {
  const t = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(a) - t(da)) / 86400000);
}

function scarica(nome, contenuto, tipo) {
  const url = URL.createObjectURL(new Blob([contenuto], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Testata

function aggiornaStatoBackup() {
  const el = $("#stato-backup");
  if (!dati.docenti.length) { el.textContent = ""; return; }
  const ultimo = dati.ultimoBackup;
  const giorni = ultimo ? giorniTra(ultimo, oggi()) : Infinity;
  el.className = "stato-backup" + (giorni > GIORNI_SENZA_BACKUP ? " da-fare" : "");
  el.innerHTML = ultimo
    ? `Ultimo backup: ${esc(dataBreve(ultimo))}`
    : "Nessun backup esportato";
  if (giorni > GIORNI_SENZA_BACKUP) {
    el.innerHTML += ` · <button type="button" class="link" data-azione="esporta">esporta ora</button>`;
  }
}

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
  if (schedaAttiva === "giornata") disegnaGiornata();
  if (schedaAttiva === "docenti") { disegnaImporta(); disegnaElenco(); disegnaDocente(); }
  if (schedaAttiva === "registro") { disegnaElencoRegistro(); disegnaDettaglioRegistro(); }
  if (schedaAttiva === "storico") disegnaStorico();
  if (schedaAttiva === "impostazioni") disegnaImpostazioni();
}

// ---------------------------------------------------------------------------
// Scheda Giornata

function disegnaGiornata() {
  const el = $("#giornata");
  if (!dati.docenti.length) {
    el.innerHTML = `
      <div class="benvenuto">
        <h2>Per iniziare</h2>
        <p class="nota-mano">Tre passi: i docenti, il loro orario, le ore da recuperare.</p>
        <p>Inserisci i docenti nella scheda <b>Docenti e orario</b>: uno alla volta, oppure
           incollando l'elenco (anche copiato da Excel). Poi compili l'orario di ciascuno.
           Se hai già lavorato su un altro computer, riprendi il backup.</p>
        <div class="azioni">
          <button type="button" data-azione="scheda" data-scheda="docenti">Inserisci i docenti</button>
          <button type="button" class="secondario" data-azione="scheda" data-scheda="impostazioni">Riprendi un backup</button>
          <button type="button" class="secondario" data-azione="esempio">Prova con dati di esempio</button>
        </div>
      </div>`;
    return;
  }

  const g = dati.giornata;
  const giorno = giornoDaData(g.data);
  const risultato = proponi(dati, g);
  const presenti = ordinati().filter((d) => !g.assenze.some((a) => a.docente === d.id)
    && !g.uscite.some((u) => u.accompagnatori.includes(d.id)));
  const sostegno = ordinati().filter((d) => d.sostegno);
  const confermate = risultato.ore.filter((o) => o.confermata).length;
  const daConfermare = risultato.ore.filter((o) => !o.confermata && o.scelto).length;

  el.innerHTML = `
    <div class="riga-data">
      <label>Giorno <input type="date" data-cambia="data" value="${esc(g.data)}"></label>
      <span class="giorno">${giorno ? NOMI_GIORNI[giorno] : "Domenica"}</span>
    </div>

    <div class="pannello">
      <h2>Docenti assenti</h2>
      <select data-cambia="aggiungi-assente" aria-label="Aggiungi un docente assente">
        <option value="">+ Aggiungi un docente assente…</option>
        ${presenti.map((d) => `<option value="${esc(d.id)}">${esc(d.nome)}</option>`).join("")}
      </select>
      ${g.assenze.length ? `<ul class="assenti">${g.assenze.map((a) => rigaAssente(a, giorno)).join("")}</ul>`
        : `<p class="nota">Nessun assente inserito.</p>`}

      ${sostegno.length ? `
      <details ${g.sostegnoLiberi.length ? "open" : ""}>
        <summary>Alunni con sostegno assenti</summary>
        <fieldset class="campo"><legend>Docenti di sostegno con l'alunno assente</legend>
          ${sostegno.map((d) => `<label class="spunta"><input type="checkbox" data-cambia="sostegno-libero"
            value="${esc(d.id)}" ${g.sostegnoLiberi.includes(d.id) ? "checked" : ""}> ${esc(d.nome)}</label>`).join("")}
        </fieldset>
      </details>` : ""}
    </div>

    <div class="pannello">
      <h2>Uscite didattiche</h2>
      ${g.uscite.length ? `<ul class="uscite">${g.uscite.map((u, i) => rigaUscita(u, i, giorno)).join("")}</ul>`
        : `<p class="nota">Nessuna uscita oggi. Se una classe esce, le sue lezioni non si coprono, i suoi
          docenti che restano a scuola sostituiscono per primi e le classi di chi accompagna vengono coperte.</p>`}
      <div class="azioni"><button type="button" class="secondario" data-azione="aggiungi-uscita">+ Aggiungi un'uscita didattica</button></div>
    </div>

    <div class="pannello">
      <h2>Proposta di sostituzione</h2>
      ${messaggio ? `<p class="successo">${esc(messaggio)}</p>` : ""}
      ${risultato.avvisi.map((a) => `<p class="avviso">${esc(a)}</p>`).join("")}
      ${risultato.ore.length ? tabellaProposta(risultato) : g.assenze.length && giorno
        ? `<p class="nota">Nessuna ora da coprire.</p>` : ""}
      <div class="azioni">
        ${daConfermare > 1 ? `<button type="button" class="secondario" data-azione="conferma">Hanno accettato tutti: conferma le ${daConfermare} sostituzioni</button>` : ""}
        ${risultato.ore.length ? `<button type="button" class="secondario" data-azione="stampa">Stampa il foglio</button>` : ""}
        ${Object.keys(g.scelte).length ? `<button type="button" class="secondario" data-azione="ripristina">Torna alla proposta automatica</button>` : ""}
        ${confermate ? `<button type="button" class="pericolo" data-azione="annulla-giornata">Annulla le conferme del giorno</button>` : ""}
      </div>
    </div>`;
  messaggio = "";
}

function rigaAssente(a, giorno) {
  const d = docente(a.docente);
  if (!d) return "";
  const ore = [];
  for (let ora = 1; ora <= dati.impostazioni.oreGiorno; ora++) {
    const v = giorno ? normalizzaCella(d.orario[giorno]?.[ora - 1]) : "";
    if (!v) continue;
    const attiva = a.ore === null || a.ore.includes(ora);
    ore.push(`<button type="button" class="ora ${attiva ? "attiva" : ""}" aria-pressed="${attiva}"
      data-azione="ora-assenza" data-docente="${esc(d.id)}" data-ora="${ora}"
      title="${esc(v === "D" ? "a disposizione" : v)}">${nomeOra(ora, dati.impostazioni, true)}</button>`);
  }
  return `<li>
    <span class="nome">${esc(d.nome)}</span>
    <span class="ore">${ore.join("") || `<span class="nota">oggi non ha ore</span>`}</span>
    <span class="nota">${a.ore === null ? "tutto il giorno" : "solo le ore evidenziate"}</span>
    <button type="button" class="icona" data-azione="togli-assente" data-docente="${esc(d.id)}"
      aria-label="Togli ${esc(d.nome)} dagli assenti">✕</button>
  </li>`;
}

function rigaUscita(u, i, giorno) {
  const imp = dati.impostazioni;
  const ore = [];
  for (let ora = 1; ora <= imp.oreGiorno; ora++) {
    const attiva = u.ore === null || u.ore.includes(ora);
    ore.push(`<button type="button" class="ora ${attiva ? "attiva" : ""}" aria-pressed="${attiva}"
      data-azione="ora-uscita" data-uscita="${i}" data-ora="${ora}">${nomeOra(ora, imp, true)}</button>`);
  }
  const accompagnatori = u.accompagnatori.map(docente).filter(Boolean);
  const altri = ordinati().filter((d) => !u.accompagnatori.includes(d.id));
  // Chi resta a scuola e in quelle ore avrebbe avuto la classe: si libera.
  const liberati = [];
  if (giorno) {
    for (const d of ordinati()) {
      if (u.accompagnatori.includes(d.id) || dati.giornata.assenze.some((a) => a.docente === d.id)) continue;
      const ore = [];
      for (let ora = 1; ora <= imp.oreGiorno; ora++) {
        if ((u.ore === null || u.ore.includes(ora)) && u.classi.includes(normalizzaCella(d.orario[giorno]?.[ora - 1]))) {
          ore.push(nomeOra(ora, imp, true));
        }
      }
      if (ore.length) liberati.push(`${d.nome} (${ore.join(", ")})`);
    }
  }
  return `<li>
    <div class="riga-uscita">
      <label class="campo">Classi in uscita <input type="text" data-cambia="uscita-classi" data-uscita="${i}"
        placeholder="es. 3A, 3B" value="${esc(u.classi.join(", "))}"></label>
      <button type="button" class="icona" data-azione="togli-uscita" data-uscita="${i}"
        aria-label="Togli questa uscita">✕</button>
    </div>
    <div class="campo">Ore fuori
      <span class="ore">${ore.join("")}</span>
      <span class="nota">${u.ore === null ? "tutto il giorno" : `solo le ore evidenziate ·
        <button type="button" class="link" data-azione="uscita-tutto" data-uscita="${i}">tutto il giorno</button>`}</span>
    </div>
    <div class="campo">Accompagnatori
      <span class="accompagnatori">${accompagnatori.map((d) => `<span class="chip">${esc(d.nome)}
        <button type="button" class="icona" data-azione="togli-accompagnatore" data-uscita="${i}" data-docente="${esc(d.id)}"
          aria-label="Togli ${esc(d.nome)} dagli accompagnatori">✕</button></span>`).join("")}
      <select data-cambia="aggiungi-accompagnatore" data-uscita="${i}" aria-label="Aggiungi un accompagnatore">
        <option value="">+ Aggiungi…</option>
        ${altri.map((d) => `<option value="${esc(d.id)}">${esc(d.nome)}</option>`).join("")}
      </select></span>
    </div>
    ${liberati.length ? `<p class="nota">Restano a scuola e si liberano: ${esc(liberati.join("; "))}.</p>` : ""}
    <p class="nota">Gli accompagnatori non vanno segnati tra gli assenti: le loro altre classi, nelle ore
      dell'uscita, compaiono da coprire qui sotto.</p>
  </li>`;
}

const CANDIDATI_IN_VISTA = 5;

function tabellaProposta(risultato) {
  return `<div class="ore-scoperte">${risultato.ore.map(oraScoperta).join("")}</div>
    <p class="nota legenda">
      <span class="et et-titolo">perché può sostituire</span>
      <span class="et et-scuola">già a scuola</span>
      <span class="et et-dopo">deve fermarsi</span>
      <span class="et et-prima">deve entrare prima</span>
      <span class="et et-info">continuità ed equità</span>
    </p>`;
}

function oraScoperta(o) {
  const titolo = `<h3>${nomeOra(o.ora, dati.impostazioni)} · ${esc(o.classe)}</h3>
    <span class="nota">${o.inUscita ? `in uscita con la ${esc(o.inUscita)}: ${esc(o.nomeAssente)}`
      : `assente: ${esc(o.nomeAssente)}`}</span>`;
  if (o.confermata) {
    return `<div class="ora-scoperta confermata"><div class="intestazione">${titolo}
      <span class="esito">✓ <b>${esc(o.scelto.nome)}</b> ha accettato · ${esc(TIPI[o.scelto.tipo] || "")}
        <button type="button" class="link" data-azione="annulla-una" data-chiave="${esc(o.chiave)}">annulla</button></span>
      </div></div>`;
  }
  const scelto = o.scelto?.id ?? "";
  const nome = `scelta-${o.chiave}`;
  const voce = (c) => `<li class="${c.id === scelto ? "scelto" : ""}">
    <label>
      <input type="radio" name="${esc(nome)}" value="${esc(c.id)}" ${c.id === scelto ? "checked" : ""}
        data-cambia="scelta" data-chiave="${esc(o.chiave)}">
      <span class="nome">${esc(c.nome)}</span>
      <span class="etichette">${c.etichette.map((e) => `<span class="et et-${e.genere}">${esc(e.testo)}</span>`).join("")}</span>
    </label>
  </li>`;
  const primi = o.candidati.slice(0, CANDIDATI_IN_VISTA);
  const altri = o.candidati.slice(CANDIDATI_IN_VISTA);
  const esito = o.scelto ? `proposta: <b>${esc(o.scelto.nome)}</b>`
    : o.candidati.length ? "lasciata scoperta" : "nessun docente disponibile";
  return `<div class="ora-scoperta ${o.scelto ? "" : "scoperta"}">
    <div class="intestazione">${titolo}<span class="esito">${esito}</span></div>
    ${o.candidati.length ? `
      <ol class="candidati">${primi.map(voce).join("")}</ol>
      ${altri.length ? `<details ${altri.some((c) => c.id === scelto) ? "open" : ""}>
        <summary>altri ${altri.length} candidati</summary>
        <ol class="candidati" start="${CANDIDATI_IN_VISTA + 1}">${altri.map(voce).join("")}</ol>
      </details>` : ""}
      <div class="piede-ora">
        <label class="lascia"><input type="radio" name="${esc(nome)}" value="" ${scelto === "" ? "checked" : ""}
          data-cambia="scelta" data-chiave="${esc(o.chiave)}"> lascia scoperta</label>
        ${o.scelto ? `<button type="button" data-azione="accetta" data-chiave="${esc(o.chiave)}">
          ✓ ${esc(o.scelto.nome)} ha accettato${o.scelto.tipo === "recupero"
            ? `: scala ${formattaMinuti(Math.min(o.scelto.residui, durataOra(dati.impostazioni, o.ora)))}` : ""}</button>` : ""}
      </div>`
      : `<p class="nota">Nessuno può sostituire secondo le regole impostate.</p>`}
  </div>`;
}

function stampa() {
  const g = dati.giornata;
  const r = proponi(dati, g);
  const conAssente = dati.impostazioni.stampaAssente;
  const righe = r.ore.map((o) => `<tr><td>${nomeOra(o.ora, dati.impostazioni, true)}</td><td>${esc(o.classe)}</td>
    <td>${o.scelto ? esc(o.scelto.nome) : "<i>da definire</i>"}</td>
    ${conAssente ? `<td>${esc(o.nomeAssente)}${o.inUscita ? ` (uscita con la ${esc(o.inUscita)})` : ""}</td>` : ""}</tr>`).join("");
  stampaPagina(`
    <h1>Sostituzioni di ${esc(dataEstesa(g.data))}</h1>
    <table><thead><tr><th>Ora</th><th>Classe</th><th>Docente in classe</th>
      ${conAssente ? "<th>In sostituzione di</th>" : ""}</tr></thead><tbody>${righe}</tbody></table>
    <p class="firma">Il referente per le sostituzioni</p>`);
}

function stampaPagina(html) {
  $("#stampa").innerHTML = html;
  window.print();
}

// ---------------------------------------------------------------------------
// Scheda Registro docenti

function disegnaElencoRegistro() {
  const righe = riepilogoDocenti(dati);
  $("#elenco-registro").innerHTML = `
    <div class="pannello">
      <h2>Situazione dei docenti</h2>
      ${righe.length ? `<div class="tabella-scorre"><table class="elenco">
        <thead><tr><th>Docente</th><th>Ore da recuperare</th><th>Recuperate</th>
          <th>Sostituzioni fatte</th><th>Ultima</th></tr></thead>
        <tbody>${righe.map((r) => `<tr class="${r.id === docenteRegistro ? "aperto" : ""}">
          <td><button type="button" class="link" data-azione="apri-registro" data-docente="${esc(r.id)}">${esc(r.nome)}</button></td>
          <td><b>${formattaMinuti(r.residui)}</b></td>
          <td>${formattaMinuti(r.recuperati)}</td>
          <td>${r.sostituzioni}</td>
          <td>${r.ultima ? esc(dataBreve(r.ultima)) : "—"}</td>
        </tr>`).join("")}</tbody></table></div>`
        : `<p class="nota">Ancora nessun docente.</p>`}
      <p class="nota">"Sostituzioni fatte" conta tutte quelle registrate, anche a disposizione
        o a pagamento; "Recuperate" solo quelle che hanno scalato ore.</p>
    </div>`;
}

function disegnaDettaglioRegistro() {
  const el = $("#dettaglio-registro");
  const d = docente(docenteRegistro);
  if (!d) {
    el.innerHTML = dati.docenti.length
      ? `<div class="pannello nota">Scegli un docente per vedere il suo registro.</div>` : "";
    return;
  }
  const reg = registroDocente(dati, d.id);
  const t = reg.totali;
  el.innerHTML = `
    <div class="pannello">
      <h2>Registro di ${esc(d.nome)}</h2>
      <div class="numeri">
        <div><span>${formattaMinuti(reg.residui)}</span>da recuperare</div>
        <div><span>${formattaMinuti(t.aggiunte)}</span>aggiunte (permessi)</div>
        <div><span>${formattaMinuti(t.recuperati)}</span>recuperate in ${t.recupero} ${t.recupero === 1 ? "sostituzione" : "sostituzioni"}</div>
        <div><span>${t.sostituzioni}</span>sostituzioni in tutto</div>
      </div>
      ${t.uscita || t.disposizione || t.eccedente ? `<p class="nota">Di cui ${t.uscita} con la propria classe
        in uscita, ${t.disposizione} a disposizione e ${t.eccedente} come ore eccedenti.</p>` : ""}

      <form class="movimento" data-azione-form="movimento">
        <h3>Registra ore da recuperare</h3>
        <div class="campi">
          <label class="campo">Operazione <select name="segno">
            <option value="1">aggiungi</option><option value="-1">togli</option></select></label>
          <label class="campo">Tempo <input type="text" name="tempo" value="" placeholder="es. 55 min, 1:05" required></label>
          <label class="campo">Data <input type="date" name="data" value="${esc(oggi())}" required></label>
          <label class="campo">Causale <input type="text" name="causale" value="permesso breve"></label>
        </div>
        <button type="submit">Registra</button>
        <span class="nota">Il tempo si scrive in ore e minuti: <b>55 min</b>, <b>1:05</b>, <b>1 h 50</b>.
          Un numero da solo sono ore. <i>Togli</i> serve per le ore recuperate in altro modo.</span>
      </form>

      <h3>Movimenti</h3>
      ${reg.voci.length ? `<div class="tabella-scorre"><table class="elenco registro">
        <thead><tr><th>Data</th><th>Voce</th><th>Variazione</th><th>Saldo</th><th></th></tr></thead>
        <tbody>${reg.voci.map((v) => `<tr>
          <td>${esc(dataBreve(v.data))}</td>
          <td>${esc(v.descrizione)}${v.genere === "sostituzione" ? ` <span class="etichetta">${esc(TIPI[v.tipo] || v.tipo)}</span>` : ""}</td>
          <td class="${v.delta > 0 ? "piu" : v.delta < 0 ? "meno" : ""}">${v.delta ? formattaMinuti(v.delta, true) : "—"}</td>
          <td>${formattaMinuti(v.saldo)}</td>
          <td>${v.genere === "movimento" ? `<button type="button" class="icona" data-azione="elimina-movimento"
            data-n="${esc(v.n)}" aria-label="Elimina questo movimento">✕</button>` : ""}</td>
        </tr>`).join("")}</tbody></table></div>`
        : `<p class="nota">Nessun movimento registrato.</p>`}
      <div class="azioni">
        <button type="button" class="secondario" data-azione="stampa-registro">Stampa il registro</button>
        <button type="button" class="secondario" data-azione="csv-registro">Scarica in CSV</button>
      </div>
    </div>`;
}

function righeRegistro(reg) {
  return reg.voci.map((v) => [
    v.data, v.descrizione + (v.genere === "sostituzione" ? ` (${TIPI[v.tipo] || v.tipo})` : ""),
    v.delta ? formattaMinuti(v.delta, true) : "0", formattaMinuti(v.saldo),
  ]);
}

function stampaRegistro() {
  const reg = registroDocente(dati, docenteRegistro);
  stampaPagina(`
    <h1>Registro delle ore da recuperare: ${esc(reg.nome)}</h1>
    <p>Situazione al ${esc(dataEstesa(oggi()))}: <b>${formattaMinuti(reg.residui)}</b>
      da recuperare, ${formattaMinuti(reg.totali.recuperati)} recuperate in ${reg.totali.recupero}
      ${reg.totali.recupero === 1 ? "sostituzione" : "sostituzioni"}, ${reg.totali.sostituzioni}
      ${reg.totali.sostituzioni === 1 ? "sostituzione" : "sostituzioni"} in tutto.</p>
    <table><thead><tr><th>Data</th><th>Voce</th><th>Variazione</th><th>Saldo</th></tr></thead>
      <tbody>${righeRegistro(reg).map((r) => `<tr><td>${esc(dataBreve(r[0]))}</td><td>${esc(r[1])}</td>
        <td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join("")}</tbody></table>`);
}

function csvRegistro() {
  const reg = registroDocente(dati, docenteRegistro);
  scaricaCsv(`registro-${reg.nome.replace(/[^\w]+/g, "")}-${oggi()}.csv`,
    [["Data", "Voce", "Variazione", "Saldo"], ...righeRegistro(reg)]);
}

// ---------------------------------------------------------------------------
// Scheda Docenti e orario

function disegnaElenco() {
  const righe = ordinati().map((d) => `
    <tr class="${d.id === docenteAperto ? "aperto" : ""}">
      <td><button type="button" class="link" data-azione="apri-docente" data-docente="${esc(d.id)}">${esc(d.nome)}</button></td>
      <td>${esc(d.disciplina)}${d.sostegno ? ' <span class="etichetta">sostegno</span>' : ""}${d.eccedenti ? ' <span class="etichetta">eccedenti</span>' : ""}</td>
      <td class="residui">
        <input type="text" class="numero-residui" value="${minutiInOre(d.residui)}" data-cambia="residui-num"
          data-docente="${esc(d.id)}" aria-label="Ore da recuperare di ${esc(d.nome)}, in ore e minuti"
          title="${esc(formattaMinuti(d.residui))}">
        <button type="button" class="icona" data-azione="residui" data-docente="${esc(d.id)}"
          title="Permesso breve di oggi: chiede quanti minuti" aria-label="Permesso breve per ${esc(d.nome)}">+</button>
      </td>
      <td class="elimina"><button type="button" class="icona pericolo" data-azione="elimina-docente"
        data-docente="${esc(d.id)}" title="Elimina ${esc(d.nome)}" aria-label="Elimina ${esc(d.nome)}">✕</button></td>
    </tr>`).join("");
  $("#elenco-docenti").innerHTML = `
    <div class="pannello">
      <h2>Docenti (${dati.docenti.length})</h2>
      <form class="aggiungi" data-azione-form="aggiungi-docente">
        <input type="text" name="nome" placeholder="Nome o iniziali, es. M. R." required aria-label="Nome del nuovo docente">
        <button type="submit">Aggiungi</button>
      </form>
      ${dati.docenti.length ? `<table class="elenco">
        <thead><tr><th>Docente</th><th>Disciplina</th><th>Ore da recuperare</th><th><span class="nascosto">Elimina</span></th></tr></thead>
        <tbody>${righe}</tbody></table>
        <p class="nota">Le ore da recuperare sono in <b>ore:minuti</b> (1:50 = un'ora e cinquanta).
          Con <b>+</b> registri un permesso breve di oggi indicando i minuti; scrivendo direttamente
          il saldo fai una correzione. Tutto resta nel Registro docenti, dove puoi anche indicare
          un'altra data o una causale diversa.</p>
        <div class="azioni">
          <button type="button" class="pericolo" data-azione="elimina-tutti">Elimina tutti i docenti</button>
          <button type="button" class="pericolo" data-azione="cancella-tutto">Ricomincia da zero</button>
        </div>` : ""}
    </div>`;
}

// ---------------------------------------------------------------------------
// Importazione da Excel o da file

const MODI_IMPORT = {
  elenco: {
    titolo: "Elenco dei docenti",
    spiega: `Un docente per riga. Copia la colonna dei nomi da Excel o da un foglio Google e
      incollala qui. Se copi più colonne, l'ordine è <b>nome · disciplina · ore da recuperare</b>
      (le ultime due facoltative). I nomi già presenti vengono saltati; l'orario lo compili
      dopo, a mano o importandolo.`,
    esempio: "M. R.\nL. B.\tMatematica\t2\nG. V.\tInglese",
    bottone: "Aggiungi i docenti",
  },
  orario: {
    titolo: "Orario",
    spiega: `Una riga per docente e una colonna per ogni ora: <b>Docente · Lun 1 · Lun 2 · … ·
      Ven 9</b>, mensa e pomeriggio compresi. In ogni casella la classe (anche quella con cui va
      in mensa), <b>D</b> se è a disposizione, vuota se è libero. Le colonne <b>intervallo</b>
      (dopo la 2ª e la 4ª) sono facoltative: la classe o il luogo che il docente sorveglia.
      Va bene anche l'intestazione su due righe (giorni sopra, ore sotto) di molti programmi
      per l'orario. Seleziona tutta la tabella in Excel, copia e incolla qui. Chi c'è già
      viene aggiornato, gli altri vengono aggiunti. Il modello contiene già i docenti inseriti.`,
    esempio: "Docente\tLun 1\tLun 2\tLun 3\nM. R.\t1A\t1A\t2A\nS. T.\t2B\tD\t",
    bottone: "Importa l'orario",
    modello: "modello-orario",
  },
  fet: {
    titolo: "Orario da FET",
    spiega: `L'orario calcolato da FET, preso direttamente dal suo file: classi, mensa e pomeriggio
      compresi. Di base si importano i <b>docenti di materia</b>: chi in FET compare solo insieme
      a un collega titolare (di solito il sostegno) resta escluso, e il suo orario lo inserisci
      a mano o con il modello. Chi c'è già riceve il nuovo orario; ore da recuperare, registro
      e spunte restano come sono.`,
  },
  residui: {
    titolo: "Ore da recuperare",
    spiega: `Una riga per docente: <b>nome · ore da recuperare</b>, in ore e minuti (<b>1:50</b>,
      <b>55 min</b>; un numero da solo sono ore). Il saldo di ciascuno diventa
      quello indicato, e la differenza resta nel Registro docenti. I nomi devono essere scritti
      come nell'elenco dei docenti. Il modello contiene i docenti con il saldo attuale.`,
    esempio: "Docente\tOre da recuperare\nL. B.\t1:50\nF. P.\t0:55",
    bottone: "Aggiorna le ore",
    modello: "modello-residui",
  },
};

function anteprimaImport() {
  if (!testoImport.trim()) return "";
  if (modoImport === "elenco") {
    const n = interpretaElenco(testoImport).length;
    return `${n} ${n === 1 ? "docente trovato" : "docenti trovati"}`;
  }
  if (modoImport === "orario") {
    const { docenti, avvisi } = interpretaOrario(testoImport, dati.impostazioni);
    const presenti = docenti.filter((d) => dati.docenti.some((x) => x.nome.toLowerCase() === d.nome.toLowerCase())).length;
    return `${docenti.length} docenti trovati (${presenti} già presenti, ${docenti.length - presenti} nuovi)` +
      (avvisi.length ? ". " + avvisi.join(" ") : "");
  }
  const righe = interpretaResidui(testoImport);
  const ignoti = righe.filter((d) => !dati.docenti.some((x) => x.nome.toLowerCase() === d.nome.toLowerCase()));
  return `${righe.length} righe trovate` + (ignoti.length ? `; non trovati: ${ignoti.map((d) => d.nome).join(", ")}` : "");
}

function disegnaImporta() {
  const m = MODI_IMPORT[modoImport];
  const aperto = importAperto ?? (!dati.docenti.length || testoImport || esitoImport || fetLetto);
  $("#importa-docenti").innerHTML = `
    <details class="pannello importa" ${aperto ? "open" : ""}>
      <summary><h2>Importa da Excel o da file</h2>
        <span class="nota-mano">elenco dei docenti, orario (anche da FET), ore da recuperare</span></summary>
      <div class="modi" role="group" aria-label="Cosa importare">
        ${Object.entries(MODI_IMPORT).map(([k, v]) => `<button type="button" class="chip"
          data-azione="modo-import" data-modo="${k}" aria-pressed="${k === modoImport}">${v.titolo}</button>`).join("")}
      </div>
      <p class="nota">${m.spiega}</p>
      ${modoImport === "fet" ? corpoImportaFet() : `
      <textarea rows="7" data-input="import" placeholder="${esc(m.esempio.replace(/\t/g, "    "))}"
        aria-label="${esc(m.titolo)} da importare">${esc(testoImport)}</textarea>
      <p class="nota" id="anteprima-import">${esc(anteprimaImport())}</p>
      <div class="azioni">
        <button type="button" data-azione="importa">${m.bottone}</button>
        <label class="bottone secondario">Carica un file CSV o di testo
          <input type="file" accept=".csv,.txt,text/csv,text/plain" data-cambia="import-file" hidden></label>
        ${m.modello ? `<button type="button" class="secondario" data-azione="${m.modello}">Scarica il modello da compilare</button>` : ""}
      </div>`}
      ${esitoImport ? `<p class="successo">${esc(esitoImport)}</p>` : ""}
    </details>`;
  esitoImport = "";
}

function corpoImportaFet() {
  const scegli = `<label class="bottone ${fetLetto ? "secondario" : ""}">${fetLetto ? "Scegli un altro file" : "Scegli il file di FET"}
    <input type="file" accept=".fet" data-cambia="import-fet" hidden></label>`;
  const quale = `<p class="nota"><i>Il file da scegliere è quello che finisce con <b>_data_and_timetable.fet</b>:
    FET lo salva nella cartella dei risultati, di solito Documenti › fet-results › timetables ›
    nome dell'orario. Non serve altro: né il tabellone Excel né i file HTML.</i></p>`;
  if (!fetLetto) return `${quale}<div class="azioni">${scegli}</div>`;
  const { docenti, avvisi, scelti } = fetLetto;
  const presente = (nome) => dati.docenti.some((x) => x.nome.toLowerCase() === nome.toLowerCase());
  const n = docenti.filter((d) => scelti.has(d.nome)).length;
  return `${quale}
    <p class="nota">Dal file <b>${esc(fetLetto.file)}</b>: ${docenti.length} docenti con un orario.
      Togli o aggiungi la spunta, poi importa.</p>
    ${avvisi.map((a) => `<p class="avviso">${esc(a)}</p>`).join("")}
    <ul class="elenco-fet">${docenti.map((d) => `<li>
      <label class="spunta"><input type="checkbox" data-cambia="fet-scelto" value="${esc(d.nome)}"
        ${scelti.has(d.nome) ? "checked" : ""}> <b>${esc(d.nome)}</b>
        <span class="nota">${esc(d.disciplina)}</span></label>
      <span class="et ${presente(d.nome) ? "et-scuola" : "et-info"}">${presente(d.nome) ? "già presente: aggiorno l'orario" : "nuovo"}</span>
      ${d.sostegno ? `<span class="et et-dopo">probabilmente di sostegno</span>` : ""}
    </li>`).join("")}</ul>
    <div class="azioni">
      <button type="button" data-azione="importa-fet" ${n ? "" : "disabled"}>Importa l'orario di ${n} ${n === 1 ? "docente" : "docenti"}</button>
      ${scegli}
      <button type="button" class="secondario" data-azione="annulla-fet">Annulla</button>
    </div>`;
}

function importaFet() {
  const scelti = fetLetto.docenti.filter((d) => fetLetto.scelti.has(d.nome));
  if (!scelti.length) return;
  const presenti = scelti.filter((d) => dati.docenti.some((x) => x.nome.toLowerCase() === d.nome.toLowerCase())).length;
  const docenti = (n) => `${n} ${n === 1 ? "docente" : "docenti"}`;
  if (presenti && !confirm(`Sostituisco l'orario di ${docenti(presenti)} già ${presenti === 1 ? "presente" : "presenti"}? `
    + "Ore da recuperare, registro e spunte restano come sono.")) return;
  const esito = applicaOrarioFet(dati, scelti, fetLetto.oreGiorno);
  dati = esito.dati;
  esitoImport = `Orario da FET importato: ${docenti(esito.aggiornati.length)} ${esito.aggiornati.length === 1 ? "aggiornato" : "aggiornati"}, `
    + `${esito.aggiunti.length} ${esito.aggiunti.length === 1 ? "aggiunto" : "aggiunti"}. `
    + "Se FET non le conosceva, aggiungi a mano le ore a disposizione (D) e la sorveglianza degli intervalli.";
  fetLetto = null;
  salva(); disegna();
}

function importa() {
  if (!testoImport.trim()) { alert("Incolla prima i dati da importare, o carica un file."); return; }
  const oggiData = oggi();
  if (modoImport === "elenco") {
    const esito = aggiungiDocenti(dati, interpretaElenco(testoImport), oggiData);
    dati = esito.dati;
    esitoImport = `Aggiunti ${esito.aggiunti.length} docenti.` +
      (esito.saltati.length ? ` Già presenti, saltati: ${esito.saltati.join(", ")}` : "");
  } else if (modoImport === "orario") {
    const { docenti, oreGiorno } = interpretaOrario(testoImport, dati.impostazioni);
    if (!docenti.length) { alert("Non ho trovato righe di docenti nell'orario."); return; }
    const presenti = docenti.filter((d) => dati.docenti.some((x) => x.nome.toLowerCase() === d.nome.toLowerCase())).length;
    if (presenti && !confirm(`Sostituisco l'orario di ${presenti} docenti già presenti?`)) return;
    const esito = applicaOrario(dati, docenti, oreGiorno);
    dati = esito.dati;
    esitoImport = `Orario importato: ${esito.aggiornati.length} docenti aggiornati, ${esito.aggiunti.length} aggiunti. ` +
      "Controlla qualche docente qui sotto prima di usarlo.";
  } else {
    const esito = applicaResidui(dati, interpretaResidui(testoImport), oggiData);
    dati = esito.dati;
    esitoImport = `Ore da recuperare aggiornate per ${esito.aggiornati.length} docenti.` +
      (esito.sconosciuti.length ? ` Non trovati, controlla come sono scritti: ${esito.sconosciuti.join(", ")}` : "");
  }
  testoImport = "";
  salva(); disegna();
}

function disegnaDocente() {
  const el = $("#scheda-docente");
  const d = docente(docenteAperto);
  if (!d) {
    el.innerHTML = dati.docenti.length
      ? `<div class="pannello nota">Scegli un docente dall'elenco per modificarne l'orario.</div>` : "";
    return;
  }
  const imp = dati.impostazioni;
  const giorni = GIORNI.filter((g) => imp.giorni.includes(g));
  let griglia = `<tr><th></th>${giorni.map((g) => `<th>${NOMI_GIORNI[g].slice(0, 3)}</th>`).join("")}</tr>`;
  for (let ora = 1; ora <= imp.oreGiorno; ora++) {
    griglia += `<tr><th>${nomeOra(ora, imp, true)}</th>${giorni.map((g) => `<td><input type="text" class="cella"
      data-cambia="cella" data-giorno="${g}" data-ora="${ora}" maxlength="12"
      aria-label="${NOMI_GIORNI[g]}, ${nomeOra(ora, imp)}" value="${esc(d.orario[g]?.[ora - 1] ?? "")}"></td>`).join("")}</tr>`;
    const k = imp.intervalli.indexOf(ora);
    if (k >= 0) {
      griglia += `<tr class="intervallo"><th>intervallo</th>${giorni.map((g) => `<td><input type="text" class="cella"
        data-cambia="cella" data-giorno="${g}" data-intervallo="${k}" maxlength="12"
        aria-label="${NOMI_GIORNI[g]}, intervallo dopo la ${ora}ª ora"
        value="${esc(d.intervalli?.[g]?.[k] ?? "")}"></td>`).join("")}</tr>`;
    }
  }
  el.innerHTML = `
    <div class="pannello">
      <h2>${esc(d.nome)}</h2>
      <div class="campi">
        <label class="campo">Nome <input type="text" data-cambia="campo" data-campo="nome" value="${esc(d.nome)}"></label>
        <label class="campo">Disciplina <input type="text" data-cambia="campo" data-campo="disciplina" value="${esc(d.disciplina)}"></label>
        <label class="campo">Ore da recuperare (ore:minuti) <input type="text" data-cambia="campo" data-campo="residui" value="${minutiInOre(d.residui)}"></label>
      </div>
      <label class="spunta"><input type="checkbox" data-cambia="campo" data-campo="sostegno" ${d.sostegno ? "checked" : ""}>
        Docente di sostegno <span class="nota">(se e quando proporlo si sceglie nelle impostazioni)</span></label>
      <label class="spunta"><input type="checkbox" data-cambia="campo" data-campo="eccedenti" ${d.eccedenti ? "checked" : ""}>
        Disponibile a ore eccedenti</label>
      <h3>Orario settimanale</h3>
      <p class="nota">In ogni casella scrivi la classe (es. <b>2B</b>), <b>D</b> se è a disposizione,
        oppure lasciala vuota se è libero. Per il sostegno scrivi la classe in cui lavora.</p>
      <div class="tabella-scorre"><table class="griglia">${griglia}</table></div>
      <div class="azioni">
        <button type="button" class="pericolo" data-azione="elimina-docente" data-docente="${esc(d.id)}">Elimina docente</button>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Scheda Storico

function disegnaStorico() {
  const voci = dati.storico.filter((s) => s.data.slice(0, 7) === meseStorico);
  const riepilogo = riepilogoMese(dati, meseStorico);
  $("#storico").innerHTML = `
    <div class="pannello">
      <div class="riga-data">
        <label>Mese <input type="month" data-cambia="mese" value="${esc(meseStorico)}"></label>
        ${voci.length ? `<button type="button" class="secondario" data-azione="csv">Scarica il mese in CSV</button>` : ""}
      </div>
      ${voci.length ? `
        <h2>Riepilogo per docente</h2>
        <table class="elenco"><thead><tr><th>Docente</th><th>Classe in uscita</th><th>A disposizione</th><th>Recupero ore</th>
          <th>Ore eccedenti</th><th>Totale</th></tr></thead><tbody>
          ${riepilogo.map((r) => `<tr><td>${esc(r.nome)}</td><td>${r.uscita}</td><td>${r.disposizione}</td>
            <td>${r.recupero}${r.recupero ? ` <span class="nota">(${formattaMinuti(r.minuti)})</span>` : ""}</td>
            <td>${r.eccedente}</td><td><b>${r.totale}</b></td></tr>`).join("")}
        </tbody></table>
        <h2>Registro</h2>
        <div class="tabella-scorre"><table class="elenco"><thead><tr><th>Data</th><th>Ora</th><th>Classe</th>
          <th>Sostituto</th><th>Assente</th><th>Tipo</th></tr></thead><tbody>
          ${voci.map((s) => `<tr><td>${esc(dataBreve(s.data))}</td><td>${nomeOra(s.ora, dati.impostazioni, true)}</td>
            <td>${esc(s.classe)}</td><td>${esc(s.nomeSostituto)}</td><td>${esc(s.nomeAssente)}</td>
            <td>${esc(TIPI[s.tipo] || s.tipo)}</td></tr>`).join("")}
        </tbody></table></div>` : `<p class="nota">Nessuna sostituzione registrata in questo mese.</p>`}
    </div>`;
}

function csvMese() {
  const righe = [["Data", "Ora", "Classe", "Sostituto", "Assente", "Tipo", "Minuti recuperati"]];
  for (const s of dati.storico.filter((s) => s.data.slice(0, 7) === meseStorico)) {
    righe.push([s.data, nomeOra(s.ora, dati.impostazioni, true), s.classe, s.nomeSostituto, s.nomeAssente,
      TIPI[s.tipo] || s.tipo, s.tipo === "recupero" ? s.minuti : ""]);
  }
  scaricaCsv(`sostituzioni-${meseStorico}.csv`, righe);
}

function scaricaCsv(nome, righe) {
  const cella = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  // Punto e virgola e BOM: così Excel in italiano apre il file con le colonne giuste.
  const testo = "\ufeff" + righe.map((r) => r.map(cella).join(";")).join("\r\n");
  scarica(nome, testo, "text/csv;charset=utf-8");
}

// ---------------------------------------------------------------------------
// Scheda Impostazioni e backup

function disegnaImpostazioni() {
  const imp = dati.impostazioni;
  const attivi = imp.criteri;
  const spenti = Object.keys(CRITERI).filter((k) => !attivi.includes(k));
  const criterio = (k, i) => `<li>
    <label class="spunta"><input type="checkbox" data-cambia="criterio" value="${k}" ${attivi.includes(k) ? "checked" : ""}>
      ${esc(CRITERI[k].etichetta)}</label>
    ${attivi.includes(k) ? `
      <button type="button" class="icona" data-azione="sposta-criterio" data-criterio="${k}" data-delta="-1"
        ${i === 0 ? "disabled" : ""} aria-label="Sposta su">↑</button>
      <button type="button" class="icona" data-azione="sposta-criterio" data-criterio="${k}" data-delta="1"
        ${i === attivi.length - 1 ? "disabled" : ""} aria-label="Sposta giù">↓</button>` : ""}
  </li>`;

  const spunta = (gruppo, chiave, testo) => `<label class="spunta"><input type="checkbox"
    data-cambia="imp-gruppo" data-gruppo="${gruppo}" data-campo="${chiave}"
    ${imp[gruppo][chiave] ? "checked" : ""}> ${esc(testo)}</label>`;

  $("#impostazioni").innerHTML = `
    <div class="pannello">
      <h2>Orario scolastico</h2>
      <fieldset class="campo"><legend>Giorni di lezione</legend>
        ${GIORNI.map((g) => `<label class="spunta in-riga"><input type="checkbox" data-cambia="giorno" value="${g}"
          ${imp.giorni.includes(g) ? "checked" : ""}> ${NOMI_GIORNI[g]}</label>`).join("")}
      </fieldset>
      <label class="campo">Ore al giorno <input type="number" min="1" max="12" data-cambia="imp" data-campo="oreGiorno" value="${imp.oreGiorno}"></label>
      <label class="campo">Ora della mensa <input type="number" min="0" max="${imp.oreGiorno}" data-cambia="imp" data-campo="oraMensa" value="${imp.oraMensa}"></label>
      <p class="nota">Contando anche la mensa e il pomeriggio del tempo prolungato (es. 9 ore, mensa
        alla 7ª). Nei giorni senza rientro le ore in più restano vuote e non danno fastidio.
        Ora della mensa 0 = nessuna.</p>
      <fieldset class="campo durate"><legend>Durata di ogni ora, in minuti</legend>
        ${Array.from({ length: imp.oreGiorno }, (_, k) => `<label class="durata">${nomeOra(k + 1, imp, true)}
          <input type="number" min="1" max="240" data-cambia="durata" data-ora="${k + 1}" value="${durataOra(imp, k + 1)}"></label>`).join("")}
      </fieldset>
      <p class="nota">È quanto scala una sostituzione fatta a recupero: chi copre un'ora da 65 minuti
        recupera 65 minuti. Se gliene restano meno, si scala solo quello che deve.</p>
      <label class="campo">Intervallo dopo le ore <input type="text" data-cambia="intervalli"
        value="${esc(imp.intervalli.join(", "))}" placeholder="es. 2, 4"></label>
      <p class="nota">Nell'orario di ogni docente compare una riga <i>intervallo</i>, dove puoi
        scrivere la classe o il luogo che sorveglia. Per ora serve solo da promemoria: le proposte
        di sostituzione non la usano.</p>
    </div>

    <div class="pannello">
      <h2>Chi può essere proposto</h2>
      <p class="nota">Si propone chi in quell'ora non è in classe e ha almeno uno dei titoli spuntati.</p>
      <fieldset class="campo"><legend>Titoli</legend>
        ${spunta("ammessi", "uscita", "In quell'ora avrebbe avuto una classe in uscita didattica (non scala ore)")}
        ${spunta("ammessi", "residui", "Ha ore da recuperare (permessi brevi)")}
        ${spunta("ammessi", "disposizione", "È a disposizione in quell'ora, anche senza ore da recuperare")}
        ${spunta("ammessi", "eccedenti", "Ha dato la disponibilità a ore eccedenti (a pagamento)")}
      </fieldset>
      ${!Object.values(imp.ammessi).some(Boolean)
        ? `<p class="avviso">Nessun titolo spuntato: la pagina non proporrà nessuno.</p>` : ""}
      <fieldset class="campo"><legend>Dove si trova in quell'ora</legend>
        <p class="nota">Chi è a disposizione è sempre a scuola. Per gli altri:</p>
        ${spunta("presenza", "buca", "È già a scuola: ha lezione prima e dopo (ora buca)")}
        ${spunta("presenza", "dopo", "Ha appena finito le sue ore e si può fermare un'ora in più")}
        ${spunta("presenza", "prima", "Entrerebbe un'ora prima del suo orario: compare in fondo alla lista ed è proposto solo se non c'è nessun altro, perché va avvisato")}
      </fieldset>
      <label class="campo">Docenti di sostegno
        <select data-cambia="imp-sostegno">
          ${[["residui", "solo se hanno ore da recuperare"], ["mai", "mai"], ["come-altri", "con gli stessi titoli degli altri"]]
            .map(([v, t]) => `<option value="${v}" ${imp.sostegno === v ? "selected" : ""}>${t}</option>`).join("")}
        </select></label>
      <label class="campo">Massimo di sostituzioni per docente nello stesso giorno (0 = nessun limite)
        <input type="number" min="0" max="12" data-cambia="imp" data-campo="tettoGiornaliero" value="${imp.tettoGiornaliero}"></label>
    </div>

    <div class="pannello">
      <h2>Ordine di priorità</h2>
      <p class="nota">Tra chi può essere proposto, si guarda il primo criterio; a parità il
        secondo, e così via. Spostali con le frecce per seguire il regolamento d'istituto;
        togli la spunta a quelli che non usate.</p>
      <ol class="criteri">${attivi.map(criterio).join("")}${spenti.map((k) => criterio(k, -1)).join("")}</ol>
    </div>

    <div class="pannello">
      <h2>Foglio da stampare</h2>
      <label class="spunta"><input type="checkbox" data-cambia="imp" data-campo="stampaAssente" ${imp.stampaAssente ? "checked" : ""}>
        Indica anche il docente assente</label>
    </div>

    <div class="pannello">
      <h2>Backup</h2>
      <p class="nota">I dati sono salvati solo in questo browser. Esporta un backup almeno una
        volta a settimana e conservalo sul Drive della scuola: serve anche per lavorare da un
        altro computer. Il file contiene dati personali dei colleghi: non pubblicarlo.</p>
      <div class="azioni">
        <button type="button" data-azione="esporta">Esporta backup</button>
        <label class="bottone secondario">Importa backup
          <input type="file" accept=".json,application/json" data-cambia="importa" hidden></label>
        <button type="button" class="secondario" data-azione="esempio">Carica dati di esempio</button>
        <button type="button" class="pericolo" data-azione="cancella-tutto">Ricomincia da zero: cancella tutto</button>
      </div>
    </div>`;
}

function esporta() {
  dati.ultimoBackup = oggi();
  salva();
  scarica(`sostituzioni-backup-${oggi()}.json`, JSON.stringify(dati, null, 2), "application/json");
  disegna();
}

function importaBackup(file) {
  const lettore = new FileReader();
  lettore.onload = () => {
    try {
      const nuovi = normalizzaDati(JSON.parse(lettore.result));
      if (dati.docenti.length && !confirm("Il backup sostituirà tutti i dati attuali. Procedo?")) return;
      dati = nuovi;
      docenteAperto = null;
      salva();
      alert(`Backup importato: ${dati.docenti.length} docenti, ${dati.storico.length} sostituzioni nello storico.`);
      mostraScheda("giornata");
    } catch (e) {
      alert("Il file non è un backup valido delle sostituzioni.");
    }
  };
  lettore.readAsText(file);
}

// ---------------------------------------------------------------------------
// Azioni (clic) e modifiche (change)

const azioni = {
  scheda: (b) => mostraScheda(b.dataset.scheda),
  esporta,
  stampa,
  csv: csvMese,

  esempio() {
    if (dati.docenti.length && !confirm("I dati di esempio sostituiranno quelli attuali. Procedo?")) return;
    dati = datiEsempio();
    salva();
    mostraScheda("giornata");
  },
  "cancella-tutto"() {
    if (!confirm("Ricomincio da zero? Cancello docenti, orari, ore da recuperare, registro, storico e "
      + "impostazioni da questo browser. Senza backup non si recuperano.")) return;
    dati = datiVuoti();
    docenteAperto = null;
    salva();
    mostraScheda("giornata");
  },

  "togli-assente"(b) {
    const g = dati.giornata;
    g.assenze = g.assenze.filter((a) => a.docente !== b.dataset.docente);
    salva(); disegna();
  },
  "ora-assenza"(b) {
    const a = dati.giornata.assenze.find((x) => x.docente === b.dataset.docente);
    const ora = Number(b.dataset.ora);
    if (a.ore === null) {
      const giorno = giornoDaData(dati.giornata.data);
      const d = docente(a.docente);
      a.ore = [];
      for (let k = 1; k <= dati.impostazioni.oreGiorno; k++) {
        if (normalizzaCella(d.orario[giorno]?.[k - 1])) a.ore.push(k);
      }
    }
    a.ore = a.ore.includes(ora) ? a.ore.filter((k) => k !== ora) : [...a.ore, ora].sort((x, y) => x - y);
    if (!a.ore.length) dati.giornata.assenze = dati.giornata.assenze.filter((x) => x !== a);
    salva(); disegna();
  },
  "aggiungi-uscita"() {
    dati.giornata.uscite.push({ classi: [], ore: null, accompagnatori: [] });
    salva(); disegna();
    const campi = document.querySelectorAll('[data-cambia="uscita-classi"]');
    campi[campi.length - 1]?.focus();
  },
  "togli-uscita"(b) {
    const u = dati.giornata.uscite[Number(b.dataset.uscita)];
    if ((u.classi.length || u.accompagnatori.length) && !confirm("Tolgo questa uscita?")) return;
    dati.giornata.uscite.splice(Number(b.dataset.uscita), 1);
    salva(); disegna();
  },
  "ora-uscita"(b) {
    const u = dati.giornata.uscite[Number(b.dataset.uscita)];
    const ora = Number(b.dataset.ora);
    if (u.ore === null) u.ore = Array.from({ length: dati.impostazioni.oreGiorno }, (_, k) => k + 1);
    u.ore = u.ore.includes(ora) ? u.ore.filter((k) => k !== ora) : [...u.ore, ora].sort((x, y) => x - y);
    if (u.ore.length === dati.impostazioni.oreGiorno) u.ore = null;
    salva(); disegna();
  },
  "uscita-tutto"(b) {
    dati.giornata.uscite[Number(b.dataset.uscita)].ore = null;
    salva(); disegna();
  },
  "togli-accompagnatore"(b) {
    const u = dati.giornata.uscite[Number(b.dataset.uscita)];
    u.accompagnatori = u.accompagnatori.filter((id) => id !== b.dataset.docente);
    salva(); disegna();
  },
  accetta(b) {
    const chiave = b.dataset.chiave;
    const { dati: nuovi } = conferma(dati, dati.giornata, proponi(dati, dati.giornata), [chiave]);
    dati = nuovi;
    delete dati.giornata.scelte[chiave];
    salva(); disegna();
  },
  "annulla-una"(b) {
    if (!confirm("Annullo questa sostituzione? Se aveva scalato un'ora, viene restituita.")) return;
    dati = annullaSostituzione(dati, dati.giornata.data, b.dataset.chiave).dati;
    salva(); disegna();
  },
  conferma() {
    const { dati: nuovi, registrate } = conferma(dati, dati.giornata, proponi(dati, dati.giornata));
    dati = nuovi;
    dati.giornata.scelte = {};
    messaggio = `Registrate ${registrate} ${registrate === 1 ? "sostituzione" : "sostituzioni"}; le ore da recuperare sono state aggiornate.`;
    salva(); disegna();
  },
  ripristina() {
    dati.giornata.scelte = {};
    salva(); disegna();
  },
  "annulla-giornata"() {
    if (!confirm("Tolgo dallo storico le sostituzioni confermate oggi e restituisco le ore di recupero?")) return;
    dati = annullaGiornata(dati, dati.giornata.data).dati;
    salva(); disegna();
  },

  "apri-docente"(b) {
    docenteAperto = b.dataset.docente;
    disegna();
  },
  residui(b) {
    const d = docente(b.dataset.docente);
    const risposta = prompt(`Permesso breve di oggi per ${d.nome}: quanti minuti? (es. 55, 65 oppure 1:50)`, "");
    if (risposta === null) return;
    // Qui un numero da solo sono minuti: la domanda li chiede.
    const minuti = /^\s*\d+\s*$/.test(risposta) ? Number(risposta) : leggiMinuti(risposta);
    if (!minuti) return;
    dati = registraMovimento(dati, {
      docente: d.id, minuti, data: oggi(), causale: "permesso breve",
    }).dati;
    salva(); disegna();
  },
  "modo-import"(b) {
    modoImport = b.dataset.modo;
    disegna();
  },
  importa,
  "importa-fet": importaFet,
  "annulla-fet"() { fetLetto = null; disegna(); },
  "modello-orario"() { scaricaCsv(`modello-orario-${oggi()}.csv`, modelloOrario(dati)); },
  "modello-residui"() { scaricaCsv(`modello-ore-da-recuperare-${oggi()}.csv`, modelloResidui(dati)); },
  "apri-registro"(b) {
    docenteRegistro = b.dataset.docente;
    disegna();
  },
  "elimina-movimento"(b) {
    if (!confirm("Elimino questo movimento? Il saldo delle ore viene corretto di conseguenza.")) return;
    dati = eliminaMovimento(dati, Number(b.dataset.n)).dati;
    salva(); disegna();
  },
  "stampa-registro": stampaRegistro,
  "csv-registro": csvRegistro,
  "elimina-docente"(b) {
    const d = docente(b.dataset.docente);
    if (!confirm(`Elimino ${d.nome}? Le sostituzioni già registrate restano nello storico.`)) return;
    dati.docenti = dati.docenti.filter((x) => x !== d);
    dati.movimenti = dati.movimenti.filter((m) => m.docente !== d.id);
    const g = dati.giornata;
    g.assenze = g.assenze.filter((a) => a.docente !== d.id);
    g.sostegnoLiberi = g.sostegnoLiberi.filter((id) => id !== d.id);
    for (const u of g.uscite) u.accompagnatori = u.accompagnatori.filter((id) => id !== d.id);
    if (docenteAperto === d.id) docenteAperto = null;
    if (docenteRegistro === d.id) docenteRegistro = null;
    salva(); disegna();
  },
  "elimina-tutti"() {
    if (!confirm(`Elimino tutti i ${dati.docenti.length} docenti con orari, ore da recuperare e registro? `
      + "Impostazioni e storico delle sostituzioni restano. Senza backup non si recuperano.")) return;
    dati.docenti = [];
    dati.movimenti = [];
    dati.giornata = giornataVuota(dati.giornata.data);
    docenteAperto = null;
    docenteRegistro = null;
    salva(); disegna();
  },

  "sposta-criterio"(b) {
    const c = dati.impostazioni.criteri;
    const i = c.indexOf(b.dataset.criterio);
    const j = i + Number(b.dataset.delta);
    if (i < 0 || j < 0 || j >= c.length) return;
    [c[i], c[j]] = [c[j], c[i]];
    salva(); disegna();
  },
};

const modifiche = {
  data(el) {
    if (!el.value) return;
    dati.giornata = giornataVuota(el.value);
    salva(); disegna();
  },
  "aggiungi-assente"(el) {
    if (!el.value) return;
    dati.giornata.assenze.push({ docente: el.value, ore: null });
    salva(); disegna();
  },
  "uscita-classi"(el) {
    const u = dati.giornata.uscite[Number(el.dataset.uscita)];
    u.classi = [...new Set(el.value.split(/[,;\s]+/).map(normalizzaClasse).filter(Boolean))];
    salva(); disegna();
  },
  "aggiungi-accompagnatore"(el) {
    if (!el.value) return;
    const g = dati.giornata;
    g.uscite[Number(el.dataset.uscita)].accompagnatori.push(el.value);
    // Chi accompagna non è anche un assente "normale": lo tolgo, se c'era.
    g.assenze = g.assenze.filter((a) => a.docente !== el.value);
    salva(); disegna();
  },
  "sostegno-libero"(el) {
    const g = dati.giornata;
    g.sostegnoLiberi = g.sostegnoLiberi.filter((id) => id !== el.value);
    if (el.checked) g.sostegnoLiberi.push(el.value);
    salva(); disegna();
  },
  scelta(el) {
    dati.giornata.scelte[el.dataset.chiave] = el.value;
    salva(); disegna();
  },

  "residui-num"(el) {
    const d = docente(el.dataset.docente);
    const nuovo = leggiMinuti(el.value);
    dati = registraMovimento(dati, {
      docente: d.id, minuti: nuovo - d.residui, data: oggi(), causale: "correzione manuale",
    }).dati;
    salva(); disegna();
  },
  "import-fet"(el) {
    const file = el.files[0];
    el.value = "";
    if (!file) return;
    const lettore = new FileReader();
    lettore.onload = () => {
      try {
        const letto = orarioDaFet(leggiRisultato(String(lettore.result)), dati.impostazioni);
        if (!letto.docenti.length) throw new Error("Nel file non ho trovato docenti con un orario.");
        fetLetto = { file: file.name, ...letto, scelti: new Set(letto.docenti.filter((d) => !d.sostegno).map((d) => d.nome)) };
      } catch (e) {
        alert(e.message);
        fetLetto = null;
      }
      disegna();
    };
    lettore.readAsText(file);
  },
  "fet-scelto"(el) {
    if (el.checked) fetLetto.scelti.add(el.value);
    else fetLetto.scelti.delete(el.value);
    disegna();
  },
  "import-file"(el) {
    const file = el.files[0];
    el.value = "";
    if (!file) return;
    const lettore = new FileReader();
    lettore.onload = () => { testoImport = String(lettore.result); disegna(); };
    lettore.readAsText(file);
  },
  campo(el) {
    const d = docente(docenteAperto);
    const campo = el.dataset.campo;
    if (el.type === "checkbox") d[campo] = el.checked;
    else if (campo === "residui") {
      // Anche una correzione diretta lascia traccia nel registro.
      const nuovo = leggiMinuti(el.value);
      dati = registraMovimento(dati, {
        docente: d.id, minuti: nuovo - d.residui, data: oggi(), causale: "correzione manuale",
      }).dati;
      el.value = minutiInOre(nuovo);
      salva();
      disegnaElenco();
      return;
    }
    else if (campo === "nome") d.nome = el.value.trim() || d.nome;
    else d[campo] = el.value.trim();
    salva();
    disegnaElenco();
    $("#scheda-docente h2").textContent = d.nome;
  },
  cella(el) {
    // Si aggiorna solo la casella, senza ridisegnare: così il tasto Tab
    // continua a scorrere la griglia senza perdere il punto.
    const d = docente(docenteAperto);
    const v = normalizzaCella(el.value);
    el.value = v;
    if (el.dataset.intervallo !== undefined) d.intervalli[el.dataset.giorno][Number(el.dataset.intervallo)] = v;
    else d.orario[el.dataset.giorno][Number(el.dataset.ora) - 1] = v;
    salva();
  },

  mese(el) {
    if (el.value) meseStorico = el.value;
    disegna();
  },

  giorno(el) {
    const imp = dati.impostazioni;
    const scelti = new Set(imp.giorni);
    if (el.checked) scelti.add(el.value); else scelti.delete(el.value);
    imp.giorni = GIORNI.filter((g) => scelti.has(g));
    salva(); disegna();
  },
  imp(el) {
    const imp = dati.impostazioni;
    const campo = el.dataset.campo;
    if (el.type === "checkbox") imp[campo] = el.checked;
    else imp[campo] = Number(el.value) || 0;
    dati = normalizzaDati(dati); // adegua le griglie se cambia il numero di ore
    salva(); disegna();
  },
  durata(el) {
    const imp = dati.impostazioni;
    imp.durate[Number(el.dataset.ora) - 1] = Number(el.value) || 60;
    dati = normalizzaDati(dati);
    salva(); disegna();
  },
  intervalli(el) {
    dati.impostazioni.intervalli = normalizzaIntervalli(el.value, dati.impostazioni.oreGiorno);
    dati = normalizzaDati(dati);
    salva(); disegna();
  },
  "imp-gruppo"(el) {
    dati.impostazioni[el.dataset.gruppo][el.dataset.campo] = el.checked;
    salva(); disegna();
  },
  "imp-sostegno"(el) {
    dati.impostazioni.sostegno = el.value;
    salva(); disegna();
  },
  criterio(el) {
    const imp = dati.impostazioni;
    imp.criteri = imp.criteri.filter((k) => k !== el.value);
    if (el.checked) imp.criteri.push(el.value);
    salva(); disegna();
  },
  importa(el) {
    if (el.files[0]) importaBackup(el.files[0]);
    el.value = "";
  },
};

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-azione]");
  if (b && azioni[b.dataset.azione]) azioni[b.dataset.azione](b, e);
});

document.addEventListener("change", (e) => {
  const el = e.target.closest("[data-cambia]");
  if (el && modifiche[el.dataset.cambia]) modifiche[el.dataset.cambia](el);
});

// Il riquadro di importazione resta come l'ha lasciato chi usa la pagina.
document.addEventListener("toggle", (e) => {
  if (e.target.classList?.contains("importa")) importAperto = e.target.open;
}, true);

document.addEventListener("input", (e) => {
  if (e.target.dataset?.input !== "import") return;
  testoImport = e.target.value;
  $("#anteprima-import").textContent = anteprimaImport();
});

document.addEventListener("submit", (e) => {
  const mov = e.target.closest("[data-azione-form='movimento']");
  if (mov) {
    e.preventDefault();
    const minuti = leggiMinuti(mov.elements.tempo.value) * Number(mov.elements.segno.value);
    if (!minuti || !mov.elements.data.value) return;
    const esito = registraMovimento(dati, {
      docente: docenteRegistro, minuti, data: mov.elements.data.value, causale: mov.elements.causale.value,
    });
    if (esito.minuti !== minuti) {
      alert(`Il saldo non può scendere sotto zero: tolti ${formattaMinuti(-esito.minuti)}.`);
    }
    dati = esito.dati;
    salva(); disegna();
    return;
  }
  const form = e.target.closest("[data-azione-form='aggiungi-docente']");
  if (!form) return;
  e.preventDefault();
  const nome = form.elements.nome.value.trim();
  if (!nome) return;
  const d = nuovoDocente(dati, nome);
  dati.docenti.push(d);
  docenteAperto = d.id;
  salva(); disegna();
  $("#scheda-docente input[data-campo='disciplina']")?.focus();
});

// La giornata in corso è salvata, ma se la si era preparata per un giorno ormai
// passato si riparte da oggi (le sostituzioni confermate restano nello storico).
if (dati.giornata.data < oggi()) dati.giornata = giornataVuota(oggi());
mostraScheda("giornata");
