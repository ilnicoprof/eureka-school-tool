// Interfaccia della pagina dell'orario. La logica sta in logica.js.
// Tutti i dati restano nel browser (localStorage) e nel file di backup.

import {
  GIORNI, NOMI_GIORNI, MAX_ORE, MAX_POSTI, MAX_POMERIGGIO, MAX_SERVIZIO, ORE_CATTEDRA, oreGiorno, diPomeriggio, pomeriggiChiusi,
  aTempoProlungato, cambiaRientriScuola, cambiaTempo, conMensa, oraMensa, MATERIA_MENSA, diMensa, giorniMensa, mensaDaCoprire, MATERIE, SETTIMANA_CORTA, SETTIMANA_LUNGA, settimanaLunga,
  datiVuoti, datiEsempio, normalizzaDati, slot, slotDelGiorno, nomeOra, chiuseValide,
  divisioneDi, formattaDivisione, conGiornoLibero, giornoLiberoDi, oreDiSpazio, postiSpazio, oreDiClasse, oreDiDocente, postiClasse, postiDocente,
  rinomina, elimina, aggiungiNomi, aggiungiCattedra, controlla, generaFet, nomeFileFet, riepilogo,
} from "./logica.js?v=__VERSIONE__";
import { leggiRisultato, tabelloneDocenti, creaExcel, nomeFileExcel } from "./risultato.js?v=__VERSIONE__";

const CHIAVE = "eureka-orario";
// Nel modulo delle cattedre: una mensa senza docente, da coprire dopo.
const DA_COPRIRE = "-";

let dati = carica();
let schedaAttiva = "scuola";
// Le griglie aperte (indisponibilità di un docente, ore di una classe), da
// riaprire dopo ogni ridisegno.
const aperte = new Set();
// Il modulo della cattedra si ricorda le scelte tra un'aggiunta e l'altra.
const modulo = { docente: "", materia: "", classi: [], ore: "", divisione: "", compresenza: "", insieme: false, spazio: "" };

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
const oggi = () => new Date().toISOString().slice(0, 10);
const vuoto = () => !dati.classi.length && !dati.docenti.length && !dati.lezioni.length;
const ore = (n) => `${n} ${n === 1 ? "ora" : "ore"}`;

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

// La griglia della settimana: una casella per ora, premuta = chiusa.
// tipo: "classi", "docenti" o "spazi"; i: posizione nell'elenco.
// automatiche: caselle chiuse dalla pagina (i pomeriggi senza rientro), da non toccare.
function griglia(tipo, i, chiuse, { libero = "", automatiche = [] } = {}) {
  const chiuso = new Set(chiuse);
  const auto = new Set(automatiche);
  const giorni = imp().giorni;
  const testa = giorni.map((g) => `<th scope="col">
      <button type="button" class="link" data-azione="giorno-intero" data-tipo="${tipo}" data-i="${i}" data-giorno="${g}"
        title="Chiudi o riapri tutto il giorno">${NOMI_GIORNI[g].slice(0, 3)}</button></th>`).join("");
  const righe = Array.from({ length: oreGiorno(imp()) }, (_, k) => {
    const celle = giorni.map((g) => {
      const s = slot(g, k + 1);
      if (g === libero) return `<td><span class="casella libera" title="Giorno libero">libero</span></td>`;
      if (auto.has(s)) return `<td><span class="casella fuori" title="Pomeriggio senza rientro">—</span></td>`;
      const premuto = chiuso.has(s);
      return `<td><button type="button" class="casella" data-azione="casella" data-tipo="${tipo}" data-i="${i}" data-slot="${s}"
        aria-pressed="${premuto}" aria-label="${NOMI_GIORNI[g]} ${nomeOra(k + 1)}: ${premuto ? "chiusa" : "aperta"}">${premuto ? "✕" : ""}</button></td>`;
    }).join("");
    const pomeriggio = diPomeriggio(imp(), k + 1);
    const primo = pomeriggio && k === imp().ore;
    return `<tr class="${pomeriggio ? "pomeriggio" : ""} ${primo ? "primo-pomeriggio" : ""}">
      <th scope="row">${nomeOra(k + 1)}${pomeriggio
        ? `<small>${conMensa(imp()) && k + 1 === oraMensa(imp()) ? "mensa" : "pom."}</small>` : ""}</th>${celle}</tr>`;
  }).join("");
  return `<table class="griglia"><thead><tr><th></th>${testa}</tr></thead><tbody>${righe}</tbody></table>`;
}

function contoOre(fatte, posti) {
  const classe = fatte > posti ? "troppe" : fatte === posti ? "giuste" : "poche";
  return `<span class="conto ${classe}">${fatte} / ${posti}</span>`;
}

// ---------------------------------------------------------------------------
// Testata e riepilogo

function aggiornaStatoBackup() {
  const el = $("#stato-backup");
  el.textContent = !vuoto() && dati.ultimoBackup ? `Ultimo backup: ${dataBreve(dati.ultimoBackup)}` : "";
}

function disegnaRiepilogo() {
  const el = $("#riepilogo");
  if (vuoto()) {
    el.innerHTML = `
      <div class="benvenuto">
        <h2>Per iniziare</h2>
        <p class="nota-mano">Sette passi, nell'ordine delle schede qui sopra.</p>
        <p>Scegli nella scheda <b>scuola</b> se la settimana è corta o lunga e quante ore al giorno,
          scrivi le <b>classi</b>, i <b>docenti</b> e gli <b>spazi</b> condivisi (palestra, laboratori),
          poi le <b>cattedre</b>: chi insegna cosa, in quali classi, per quante ore. Scegli le
          <b>regole</b> e scarica il file: lo apri con FET, che calcola l'orario.</p>
        <div class="azioni">
          <button type="button" data-azione="esempio">Prova con una scuola di esempio</button>
          <button type="button" class="secondario" data-azione="scheda" data-scheda="scuola">Riprendi un backup</button>
        </div>
      </div>`;
    return;
  }
  const r = riepilogo(dati);
  const { errori, avvisi } = controlla(dati);
  el.innerHTML = `
    <div class="numeri">
      <div>Classi<span>${r.classi}</span>${ore(dati.classi.reduce((s, c) => s + oreDiClasse(dati, c.nome), 0))} di lezione</div>
      <div>Docenti<span>${r.docenti}</span>${conGiornoLibero(imp())
        ? `${dati.docenti.filter((d) => giornoLiberoDi(dati, d)).length} con giorno libero`
        : `${dati.docenti.filter((d) => chiuseValide(imp(), d.chiuse).length).length} con indisponibilità`}</div>
      <div>Lezioni<span>${r.lezioni}</span>${r.attivita} da collocare</div>
      <div>${errori.length ? "Da sistemare" : "Pronto per FET"}<span>${errori.length ? errori.length : "✓"}</span>
        ${errori.length ? `<button type="button" class="link" data-azione="scheda" data-scheda="esporta">vedi i problemi</button>`
          : `${avvisi.length} ${avvisi.length === 1 ? "avviso" : "avvisi"}`}</div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Introduzione: che cos'è e come funziona, la prima pagina al primo avvio

function disegnaIntro() {
  const iniziato = !vuoto();
  $("#intro").innerHTML = `
    <div class="intro-apertura pannello">
      <p class="nota-mano">L'orario della scuola, scritto con le parole della scuola.</p>
      <h2>Prepari i dati come li pensi tu. L'orario lo calcola FET.</h2>
      <p>Fare l'orario vuol dire incastrare decine di docenti, classi e richieste: spezzoni, compresenze,
        la palestra che il mercoledì non c'è. <b>FET</b> è un programma libero e gratuito, usato da
        vent'anni in tante scuole italiane, che questi incastri li risolve molto bene; ma va istruito con
        un linguaggio tutto suo. <b>Eureka! Orario</b> fa da interprete: tu scrivi classi, docenti e
        cattedre come si dice a scuola, la pagina controlla che i conti tornino e prepara il file che
        FET apre e calcola.</p>
      <div class="azioni">
        ${iniziato
          ? `<button type="button" data-azione="scheda" data-scheda="cattedre">Riprendi da dove eri</button>`
          : `<button type="button" data-azione="scheda" data-scheda="scuola">Inizia dalla scuola</button>`}
        <button type="button" class="secondario" data-azione="esempio">Prova con una scuola di esempio</button>
      </div>
    </div>

    <h2 class="titoletto-intro">Come funziona</h2>
    <ol class="tre-passi">
      <li class="giallo">
        <span class="numero-passo">1</span>
        <h3>Tu scrivi</h3>
        <p>La settimana, le classi, i docenti con le loro indisponibilità, gli spazi condivisi,
          le cattedre e qualche regola. Si incolla da un foglio di calcolo, si clicca sulle ore.</p>
        <span class="dove">qui, nel browser</span>
      </li>
      <li class="azzurro">
        <span class="numero-passo">2</span>
        <h3>Eureka! Orario controlla</h3>
        <p>Ore delle classi, ore dei docenti, spazi che non bastano, divisioni che non tornano:
          te lo dice in italiano, con i nomi, prima di perdere tempo. Poi prepara il file per FET.</p>
        <span class="dove">qui, nel browser</span>
      </li>
      <li class="verde">
        <span class="numero-passo">3</span>
        <h3>FET calcola</h3>
        <p>Apri il file con FET e premi <i>Genera</i>: in pochi minuti hai l'orario per classe e per
          docente, pronto da stampare. Se non ci riesce, ti dice quale regola non riesce a rispettare.</p>
        <span class="dove">sul tuo computer</span>
      </li>
    </ol>

    <div class="due-colonne">
      <div class="pannello">
        <h2>Che cosa sa gestire</h2>
        <ul class="punti-intro">
          <li><b>Settimana corta o lunga</b>, tempo normale e prolungato, uscite anticipate di singole classi.</li>
          <li><b>Spezzoni e indisponibilità</b>: il docente che il giovedì è in un'altra scuola, chi entra alla seconda ora.</li>
          <li><b>Compresenze</b>: sostegno, e Religione con Alternativa nella stessa ora.</li>
          <li><b>Classi insieme</b>: classi aperte, laboratori, gruppi.</li>
          <li><b>Palestre e laboratori condivisi</b>, anche per più classi alla volta o chiusi in certe ore.</li>
          <li><b>Regole</b>: niente ore buche per le classi, ore buche e ore al giorno dei docenti, la stessa
            materia in giorni diversi.</li>
        </ul>
      </div>
      <div class="pannello">
        <h2>Che cosa ti serve</h2>
        <ul class="punti-intro">
          <li><b>FET</b>, gratuito, per Windows, Mac e Linux: si scarica dal sito ufficiale e non serve installarlo.</li>
          <li><b>I dati della scuola</b>: cattedre, disponibilità dei docenti, spazi. Il lavoro vero è raccoglierli;
            inserirli è veloce.</li>
        </ul>
        <h2>I dati restano tuoi</h2>
        <p>Tutto resta in questo browser: nessun server, nessun account. Per conservarli o passarli a un collega
          scarichi un backup, dalla scheda <b>Scuola</b>.</p>
        <h3>Che cosa non fa (ancora)</h3>
        <p class="nota">Non rilegge l'orario calcolato da FET (per ora si stampa da FET) e non importa le cattedre da Excel.</p>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// 1 · Scuola

function disegnaScuola() {
  const i = imp();
  $("#scuola").innerHTML = `
    <div class="due-colonne">
      <div class="pannello">
        <h2>La settimana</h2>
        <fieldset class="campo settimana">
          <legend>Che settimana fa la scuola?</legend>
          <label class="scelta-settimana"><input type="radio" name="settimana" data-cambia="settimana" value="corta"
            ${settimanaLunga(i) ? "" : "checked"}><span><b>Settimana corta</b> da lunedì a venerdì</span></label>
          <label class="scelta-settimana"><input type="radio" name="settimana" data-cambia="settimana" value="lunga"
            ${settimanaLunga(i) ? "checked" : ""}><span><b>Settimana lunga</b> da lunedì a sabato</span></label>
        </fieldset>
        <p class="nota">${settimanaLunga(i)
          ? "Con il sabato, nella scheda <b>Docenti</b> si può dare a ciascuno un giorno libero."
          : "Con la settimana corta i docenti non hanno un giorno libero."}</p>
        <label class="campo">Ore del mattino
          <input type="number" min="1" max="${MAX_ORE}" data-cambia="ore" value="${i.ore}">
        </label>
        <fieldset class="campo settimana">
          <legend>Tempo scuola</legend>
          <label class="scelta-settimana"><input type="radio" name="tempo" data-cambia="tempo-scuola" value="normale"
            ${i.prolungato ? "" : "checked"}><span><b>Solo tempo normale</b> tutte le classi al mattino</span></label>
          <label class="scelta-settimana"><input type="radio" name="tempo" data-cambia="tempo-scuola" value="prolungato"
            ${i.prolungato ? "checked" : ""}><span><b>Anche tempo prolungato</b> alcune classi rientrano il pomeriggio</span></label>
        </fieldset>
        ${i.prolungato ? `
        <div class="prolungato">
          <label class="campo">Ore del pomeriggio nei giorni di rientro${i.mensa ? ", mensa compresa" : ""}
            <input type="number" min="1" max="${MAX_POMERIGGIO}" data-cambia="ore-pomeriggio" value="${i.orePomeriggio}">
          </label>
          <label class="spunta"><input type="checkbox" data-cambia="mensa" ${i.mensa ? "checked" : ""}>
            <span>La prima ora del pomeriggio è la <b>mensa</b>, con un docente in sorveglianza</span></label>
          <fieldset class="campo">
            <legend>Giorni di rientro</legend>
            ${i.giorni.map((g) => `<label class="spunta in-riga"><input type="checkbox" data-cambia="rientro-scuola" data-giorno="${g}"
              ${i.giorniRientro.includes(g) ? "checked" : ""}> ${NOMI_GIORNI[g]}</label>`).join("")}
          </fieldset>
          <p class="nota">Una classe a prolungato fa ${i.ore * i.giorni.length + i.orePomeriggio * i.giorniRientro.length} ore
            (${i.ore * i.giorni.length} al mattino + ${i.orePomeriggio * i.giorniRientro.length} nei rientri), una a tempo normale
            ${i.ore * i.giorni.length}. Quali classi fanno il prolungato, ed eventuali giorni diversi per una classe,
            si scelgono nella scheda <b>Classi</b>.</p>
          <p class="nota">${i.mensa
            ? `La mensa è un'ora come le altre: nella scheda <b>Cattedre</b> si aggiunge, per ogni classe a prolungato,
              la materia «${MATERIA_MENSA}» con il docente che sorveglia, un'ora per ogni rientro. FET la mette
              sempre alla ${nomeOra(oraMensa(i))} dei giorni di rientro. Una mensa che si assegnerà dopo, per
              esempio a chi ha ore residue, si aggiunge con il docente «nessuno: mensa da coprire».`
            : "La mensa non è contata tra le ore: il pomeriggio comincia dopo."}</p>
        </div>` : ""}
        <label class="campo">Nome della scuola (facoltativo, compare nell'orario stampato da FET)
          <input type="text" data-cambia="scuola" value="${esc(i.scuola)}" maxlength="80" placeholder="Scuola secondaria di primo grado">
        </label>
        <p class="nota">Se una classe ha meno ore in certi giorni (per esempio esce alla 5ª il venerdì),
          lo indichi nella scheda <b>Classi</b>.</p>
      </div>
      <div class="pannello">
        <h2>Backup</h2>
        <p>I dati stanno solo in questo browser. Salva un backup ogni tanto e tienilo al sicuro:
          serve anche per passare il lavoro a un collega o su un altro computer.</p>
        <div class="azioni">
          <button type="button" data-azione="esporta-backup">Scarica il backup</button>
          <label class="bottone secondario">Riprendi un backup
            <input type="file" accept=".json,application/json" data-cambia="importa" class="nascosto"></label>
        </div>
        <h3>Ricominciare</h3>
        <div class="azioni">
          <button type="button" class="secondario" data-azione="esempio">Carica la scuola di esempio</button>
          <button type="button" class="pericolo" data-azione="svuota">Cancella tutto</button>
        </div>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// 2 · Classi

function disegnaClassi() {
  const righe = dati.classi.map((c, i) => {
    const chiave = `classi-${i}`;
    const chiuse = chiuseValide(imp(), c.chiuse).filter((s) => !pomeriggiChiusi(dati, c).includes(s)).length;
    const lungo = aTempoProlungato(dati, c);
    return `<tr>
      <td><input type="text" class="nome" data-cambia="nome" data-tipo="classi" data-i="${i}" value="${esc(c.nome)}" maxlength="20" aria-label="Nome della classe"></td>
      ${imp().prolungato ? `<td class="tempo">
        <select data-cambia="tempo-classe" data-i="${i}" aria-label="Tempo scuola di ${esc(c.nome)}">
          <option value="normale" ${lungo ? "" : "selected"}>tempo normale</option>
          <option value="prolungato" ${lungo ? "selected" : ""}>tempo prolungato</option>
        </select>
        ${lungo ? `<div class="rientri" role="group" aria-label="Giorni di rientro di ${esc(c.nome)}">${imp().giorni.map((g) => `
          <label class="chip-giorno"><input type="checkbox" data-cambia="rientro-classe" data-i="${i}" data-giorno="${g}"
            ${c.rientri.includes(g) ? "checked" : ""}><span>${NOMI_GIORNI[g].slice(0, 3)}</span></label>`).join("")}</div>` : ""}
      </td>` : ""}
      <td>${contoOre(oreDiClasse(dati, c.nome), postiClasse(dati, c))}</td>
      <td><details data-chiave="${chiave}" ${aperte.has(chiave) ? "open" : ""}>
        <summary>${chiuse ? `${ore(chiuse)} senza lezione` : "tutte le ore"}</summary>
        <p class="nota">Premi le ore in cui la classe <b>non</b> ha lezione (✕): per esempio un'uscita
          anticipata.${imp().prolungato ? " I pomeriggi senza rientro (—) li chiude la pagina." : ""}</p>
        ${griglia("classi", i, c.chiuse, { automatiche: pomeriggiChiusi(dati, c) })}
      </details></td>
      <td><button type="button" class="icona" data-azione="elimina" data-tipo="classi" data-i="${i}" aria-label="Elimina ${esc(c.nome)}">✕</button></td>
    </tr>`;
  }).join("");
  $("#classi").innerHTML = `
    <div class="pannello">
      <h2>Classi</h2>
      ${aggiungiNomiHtml("classi", "1A\n1B\n2A", "Una classe per riga, oppure separate da virgole. Puoi incollarle da un foglio di calcolo.",
        imp().prolungato ? `<label class="spunta"><input type="checkbox" name="prolungato"> a tempo prolungato</label>` : "")}
      ${dati.classi.length ? `
        <div class="tabella-scorre"><table class="elenco">
          <thead><tr><th>Classe</th>${imp().prolungato ? "<th>Tempo e rientri</th>" : ""}<th title="Ore di lezione assegnate / ore di scuola nella settimana">Ore</th><th>Ore di scuola</th><th></th></tr></thead>
          <tbody>${righe}</tbody>
        </table></div>
        <p class="nota"><span class="conto giuste">30 / 30</span> ore assegnate pari alle ore di scuola,
          <span class="conto poche">28 / 30</span> ne mancano, <span class="conto troppe">32 / 30</span> sono troppe.</p>` : ""}
    </div>`;
}

function aggiungiNomiHtml(tipo, esempio, spiegazione, extra = "") {
  return `<form class="aggiungi-nomi" data-form="nomi" data-tipo="${tipo}">
    <label class="campo">${spiegazione}
      <textarea name="nomi" rows="3" placeholder="${esc(esempio)}"></textarea></label>
    <div class="invia">${extra}<button type="submit">Aggiungi</button></div>
  </form>`;
}

// ---------------------------------------------------------------------------
// 3 · Docenti

function disegnaDocenti() {
  const giorni = imp().giorni;
  const settimanaLunga = conGiornoLibero(imp());
  const righe = dati.docenti.map((d, i) => {
    const chiave = `docenti-${i}`;
    const chiuse = chiuseValide(imp(), d.chiuse).length;
    const posti = postiDocente(dati, d);
    const scelte = [["", "nessuno"], ["uno", "uno qualsiasi"], ...giorni.map((g) => [g, NOMI_GIORNI[g].toLowerCase()])];
    return `<tr>
      <td><input type="text" class="nome" data-cambia="nome" data-tipo="docenti" data-i="${i}" value="${esc(d.nome)}" maxlength="40" aria-label="Nome del docente"></td>
      <td><input type="number" class="numero" min="0" max="${MAX_SERVIZIO}" data-cambia="ore-servizio" data-i="${i}"
        value="${d.oreServizio || ""}" placeholder="—" aria-label="Ore di servizio di ${esc(d.nome)}"></td>
      <td>${d.oreServizio ? contoOre(oreDiDocente(dati, d.nome), d.oreServizio)
        : `<span class="conto">${oreDiDocente(dati, d.nome)}</span>`}</td>
      ${settimanaLunga ? `<td><select data-cambia="giorno-libero" data-i="${i}" aria-label="Giorno libero di ${esc(d.nome)}">
        ${scelte.map(([v, t]) => `<option value="${v}" ${giornoLiberoDi(dati, d) === v ? "selected" : ""}>${t}</option>`).join("")}
      </select></td>` : ""}
      <td><details data-chiave="${chiave}" ${aperte.has(chiave) ? "open" : ""}>
        <summary>${chiuse ? `${ore(chiuse)} non disponibile` : "sempre disponibile"}</summary>
        <p class="nota">Premi le ore in cui il docente <b>non può</b> fare lezione (✕): altra scuola,
          spezzone, permessi per allattamento o studio.</p>
        ${griglia("docenti", i, d.chiuse, { libero: GIORNI.includes(giornoLiberoDi(dati, d)) ? giornoLiberoDi(dati, d) : "" })}
      </details></td>
      <td><button type="button" class="icona" data-azione="elimina" data-tipo="docenti" data-i="${i}" aria-label="Elimina ${esc(d.nome)}">✕</button></td>
    </tr>`;
  }).join("");
  $("#docenti").innerHTML = `
    <div class="pannello">
      <h2>Docenti</h2>
      ${aggiungiNomiHtml("docenti", "M. Rossi\nL. Bianchi", "Un docente per riga, oppure separati da virgole. Il nome compare così nell'orario.",
        `<label class="servizio">ore di servizio <input type="number" class="numero" name="oreServizio" min="0" max="${MAX_SERVIZIO}"
          value="${ORE_CATTEDRA}"></label>`)}
      ${dati.docenti.length ? `
        <div class="tabella-scorre"><table class="elenco">
          <thead><tr><th>Docente</th><th title="18 la cattedra intera, meno per uno spezzone">Ore di servizio</th>
            <th title="Ore di lezione assegnate / ore di servizio">Assegnate</th>
            ${settimanaLunga ? "<th>Giorno libero</th>" : ""}<th>Disponibilità</th><th></th></tr></thead>
          <tbody>${righe}</tbody>
        </table></div>
        ${settimanaLunga
          ? `<p class="nota"><b>Giorno libero «uno qualsiasi»</b>: lo sceglie FET, quello che rende l'orario
            migliore. <b>Un giorno preciso</b>: quel giorno il docente non c'è, senza eccezioni.</p>`
          : `<p class="nota">Con la settimana corta non c'è giorno libero. Se un docente manca un giorno
            intero (spezzone, part-time), apri la sua disponibilità e premi il nome del giorno.</p>`}
        <p class="nota"><b>Ore di servizio</b>: 18 per la cattedra intera, meno per uno spezzone (per esempio 9).
          Accanto, le ore già assegnate nelle cattedre: verde se arrivano alle ore di servizio, giallo se ne mancano,
          rosso se sono di più. Lasciate vuoto per non fare il conto.</p>` : ""}
    </div>`;
}

// ---------------------------------------------------------------------------
// 4 · Spazi

function disegnaSpazi() {
  const righe = dati.spazi.map((s, i) => {
    const chiave = `spazi-${i}`;
    const chiuse = chiuseValide(imp(), s.chiuse).length;
    return `<tr>
      <td><input type="text" class="nome" data-cambia="nome" data-tipo="spazi" data-i="${i}" value="${esc(s.nome)}" maxlength="40" aria-label="Nome dello spazio"></td>
      <td><label class="posti"><input type="number" class="numero" min="1" max="${MAX_POSTI}" data-cambia="posti" data-i="${i}" value="${s.posti}"
        aria-label="Classi alla volta"> ${s.posti === 1 ? "classe" : "classi"} alla volta</label></td>
      <td>${contoOre(oreDiSpazio(dati, s.nome), postiSpazio(dati, s))}</td>
      <td><details data-chiave="${chiave}" ${aperte.has(chiave) ? "open" : ""}>
        <summary>${chiuse ? `chiuso ${ore(chiuse)}` : "sempre aperto"}</summary>
        <p class="nota">Premi le ore in cui lo spazio <b>non</b> si può usare (✕): una palestra comunale
          prenotata da altri, un laboratorio occupato.</p>
        ${griglia("spazi", i, s.chiuse)}
      </details></td>
      <td><button type="button" class="icona" data-azione="elimina" data-tipo="spazi" data-i="${i}" aria-label="Elimina ${esc(s.nome)}">✕</button></td>
    </tr>`;
  }).join("");
  $("#spazi").innerHTML = `
    <div class="pannello">
      <h2>Spazi condivisi</h2>
      <p>Solo gli spazi che più classi si contendono: palestra, laboratori, aula di musica o di
        informatica. Le lezioni nell'aula della classe non hanno bisogno di nulla.</p>
      ${aggiungiNomiHtml("spazi", "Palestra\nLaboratorio di scienze", "Uno spazio per riga.")}
      ${dati.spazi.length ? `
        <div class="tabella-scorre"><table class="elenco">
          <thead><tr><th>Spazio</th><th>Quante classi insieme</th><th title="Ore di lezione che lo usano / ore che può ospitare">Ore</th>
            <th>Quando è aperto</th><th></th></tr></thead>
          <tbody>${righe}</tbody>
        </table></div>
        <p class="nota"><b>Quante classi insieme</b>: una palestra con due metà, o con due docenti di
          Scienze motorie in contemporanea, ospita 2 classi alla volta. Per assegnare uno spazio a una
          lezione, sceglilo nelle <button type="button" class="link" data-azione="scheda" data-scheda="cattedre">cattedre</button>.</p>` : ""}
    </div>`;
}

// ---------------------------------------------------------------------------
// 5 · Cattedre

function disegnaCattedre() {
  const el = $("#cattedre");
  if (!dati.classi.length || !dati.docenti.length) {
    el.innerHTML = `<div class="pannello"><h2>Cattedre</h2>
      <p>Prima scrivi le <button type="button" class="link" data-azione="scheda" data-scheda="classi">classi</button>
      e i <button type="button" class="link" data-azione="scheda" data-scheda="docenti">docenti</button>.</p></div>`;
    return;
  }
  const opzioniDocenti = (scelto, vuota) => `<option value="">${vuota}</option>`
    + dati.docenti.map((d) => `<option value="${esc(d.nome)}" ${d.nome === scelto ? "selected" : ""}>${esc(d.nome)}`
      + ` · ${oreDiDocente(dati, d.nome)}${d.oreServizio ? `/${d.oreServizio}` : ""} ore</option>`).join("");
  const opzioniSpazi = (scelto) => `<option value="">aula della classe</option>`
    + dati.spazi.map((s) => `<option ${s.nome === scelto ? "selected" : ""}>${esc(s.nome)}</option>`).join("");
  const docentiOrdinati = [...dati.docenti].sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  const ordine = new Map(docentiOrdinati.map((d, k) => [d.nome, k]));
  const lezioni = dati.lezioni.map((l, i) => ({ l, i })).sort((a, b) =>
    (ordine.get(a.l.docenti[0]) ?? 1e9) - (ordine.get(b.l.docenti[0]) ?? 1e9)
    || a.l.materia.localeCompare(b.l.materia, "it") || a.l.classi[0].localeCompare(b.l.classi[0], "it"));
  const righe = lezioni.map(({ l, i }) => {
    const parti = divisioneDi(l, dati);
    return `<tr>
      <td>${l.docenti.length ? l.docenti.map(esc).join(" <span class='piu'>+</span> ")
        : mensaDaCoprire(dati, l) ? "<span class='etichetta' title='Si assegna dopo, per esempio con le ore residue'>da coprire</span>"
        : "<span class='mancante'>nessun docente</span>"}</td>
      <td>${esc(l.materia)}</td>
      <td>${l.classi.map(esc).join(" + ")}${l.classi.length > 1 ? " <span class='etichetta'>insieme</span>" : ""}</td>
      <td><input type="number" class="numero" min="1" max="40" data-cambia="ore-lezione" data-i="${i}" value="${l.ore}" aria-label="Ore a settimana"></td>
      ${diMensa(dati, l) ? `<td class="giorni-mensa">
        <div class="rientri" role="group" aria-label="Giorni già stabiliti per la mensa">${giorniMensa(dati, l).map((g) => `
          <label class="chip-giorno" title="${NOMI_GIORNI[g]}: la mensa la fa ${esc(l.docenti.join(" e ") || "nessuno")}">
            <input type="checkbox" data-cambia="giorno-mensa" data-i="${i}" data-giorno="${g}"
            ${l.giorni.includes(g) ? "checked" : ""}><span>${NOMI_GIORNI[g].slice(0, 3)}</span></label>`).join("")
          || "<span class='mancante'>nessun rientro</span>"}</div>
        <small>${l.giorni.length ? "giorni stabiliti" : "il giorno lo sceglie FET"}</small></td>`
      : `<td><input type="text" class="divisione" data-cambia="divisione" data-i="${i}" value="${esc(l.divisione)}"
        placeholder="${parti ? formattaDivisione(parti) : ""}" aria-label="Divisione in lezioni"></td>`}
      ${dati.spazi.length ? `<td><select data-cambia="spazio-lezione" data-i="${i}" aria-label="Spazio">${opzioniSpazi(l.spazio)}</select></td>` : ""}
      <td><button type="button" class="icona" data-azione="elimina-lezione" data-i="${i}" aria-label="Elimina la lezione">✕</button></td>
    </tr>`;
  }).join("");

  el.innerHTML = `
    <div class="pannello">
      <h2>Aggiungi una cattedra</h2>
      <form data-form="cattedra" class="cattedra">
        <div class="campi">
          <label class="campo">Docente
            <select name="docente" required>${opzioniDocenti(modulo.docente, "scegli…")}${conMensa(imp())
              ? `<option value="${DA_COPRIRE}" ${modulo.docente === DA_COPRIRE ? "selected" : ""}>nessuno: mensa da coprire</option>` : ""}</select></label>
          <label class="campo">Materia
            <input type="text" name="materia" list="materie" value="${esc(modulo.materia)}" maxlength="40" required></label>
          <label class="campo stretto">Ore a settimana
            <input type="number" name="ore" min="1" max="40" value="${esc(modulo.ore)}" required></label>
          <label class="campo stretto">Divisione (facoltativa)
            <input type="text" name="divisione" value="${esc(modulo.divisione)}" placeholder="es. 2+2+1+1"></label>
          ${dati.spazi.length ? `<label class="campo">Dove
            <select name="spazio">${opzioniSpazi(modulo.spazio)}</select></label>` : ""}
        </div>
        <fieldset class="campo">
          <legend>In quali classi</legend>
          <div class="scelte-classi">
            ${dati.classi.map((c) => `<label class="chip-classe"><input type="checkbox" name="classi" value="${esc(c.nome)}"
              ${modulo.classi.includes(c.nome) ? "checked" : ""}><span>${esc(c.nome)}</span></label>`).join("")}
          </div>
        </fieldset>
        <details ${modulo.compresenza || modulo.insieme ? "open" : ""}>
          <summary>Compresenza o classi insieme</summary>
          <div class="campi">
            <label class="campo">Insieme a un altro docente (sostegno, compresenza, Religione con Alternativa)
              <select name="compresenza">${opzioniDocenti(modulo.compresenza, "nessuno")}</select></label>
          </div>
          <label class="spunta"><input type="checkbox" name="insieme" ${modulo.insieme ? "checked" : ""}>
            Le classi scelte fanno lezione <b>insieme</b>, nella stessa ora (classi aperte, laboratori, gruppi)</label>
        </details>
        <datalist id="materie">${[...MATERIE, ...(conMensa(imp()) ? [MATERIA_MENSA] : [])].map((m) => `<option value="${esc(m)}">`).join("")}</datalist>
        <div class="azioni"><button type="submit">Aggiungi</button>
          <span class="nota">Una riga per classe: «Matematica, 6 ore, 1A 2A 3A» sono tre lezioni da 6 ore.</span></div>
      </form>
    </div>
    ${dati.lezioni.length ? `
    <div class="pannello">
      <h2>Le lezioni</h2>
      <p class="nota">La <b>divisione</b> dice come spezzare le ore nella settimana: «2+2+1+1» sono due
        lezioni da due ore e due da un'ora. Se la lasci vuota la pagina propone quella in grigio, tenendo
        conto dei giorni in cui il docente c'è.</p>
      <div class="tabella-scorre"><table class="elenco lezioni">
        <thead><tr><th>Docenti</th><th>Materia</th><th>Classi</th><th>Ore</th><th>Divisione${conMensa(imp()) ? " o giorni" : ""}</th>${dati.spazi.length ? "<th>Dove</th>" : ""}<th></th></tr></thead>
        <tbody>${righe}</tbody>
      </table></div>
    </div>` : ""}`;
}

// ---------------------------------------------------------------------------
// 6 · Regole

function disegnaRegole() {
  const r = dati.regole;
  $("#regole").innerHTML = `
    <div class="pannello regole">
      <h2>Regole per tutto l'orario</h2>
      <div class="regola fissa">
        <p class="titolo-regola">✓ Le classi non hanno ore buche ed entrano alla prima ora</p>
        <p class="nota">Sempre attiva: a scuola una classe non resta mai senza docente.</p>
      </div>
      <div class="regola">
        <label class="spunta"><input type="checkbox" data-cambia="regola-attiva" data-regola="bucheDocenti" ${r.bucheDocenti.attiva ? "checked" : ""}>
          <span class="titolo-regola">Ogni docente ha al massimo
          <input type="number" class="numero" min="0" max="20" data-cambia="regola-max" data-regola="bucheDocenti" value="${r.bucheDocenti.max}" aria-label="Ore buche a settimana">
          ore buche a settimana</span></label>
        <p class="nota">Più il numero è basso, più l'orario è comodo per i docenti ma difficile da trovare.</p>
      </div>
      <div class="regola">
        <label class="spunta"><input type="checkbox" data-cambia="regola-attiva" data-regola="oreGiornoDocenti" ${r.oreGiornoDocenti.attiva ? "checked" : ""}>
          <span class="titolo-regola">Ogni docente fa al massimo
          <input type="number" class="numero" min="1" max="${MAX_ORE}" data-cambia="regola-max" data-regola="oreGiornoDocenti" value="${r.oreGiornoDocenti.max}" aria-label="Ore al giorno">
          ore di lezione al giorno</span></label>
      </div>
      <div class="regola">
        <label class="spunta"><input type="checkbox" data-cambia="regola-attiva" data-regola="giorniDiversi" ${r.giorniDiversi.attiva ? "checked" : ""}>
          <span class="titolo-regola">Le lezioni della stessa materia nella stessa classe cadono in giorni diversi</span></label>
        <p class="nota">Se due finiscono nello stesso giorno, sono attaccate.</p>
        <fieldset class="peso" ${r.giorniDiversi.attiva ? "" : "disabled"}>
          <label class="spunta in-riga"><input type="radio" name="giorni-diversi" data-cambia="giorni-diversi" value="no" ${r.giorniDiversi.obbligatoria ? "" : "checked"}> se possibile</label>
          <label class="spunta in-riga"><input type="radio" name="giorni-diversi" data-cambia="giorni-diversi" value="si" ${r.giorniDiversi.obbligatoria ? "checked" : ""}> sempre</label>
        </fieldset>
      </div>
      <details class="perche">
        <summary>Perché solo l'ultima regola può essere «se possibile»?</summary>
        <p>FET accetta le ore buche dei docenti e le indisponibilità (giorno libero compreso) solo come regole
          da rispettare sempre, e sconsiglia di rendere morbido il massimo di ore al giorno. La pagina
          non offre scelte che FET poi rifiuterebbe.</p>
      </details>
    </div>`;
}

// ---------------------------------------------------------------------------
// 7 · Esporta

function disegnaEsporta() {
  const { errori, avvisi } = controlla(dati);
  const lista = (voci, classe) => `<ul class="controlli ${classe}">${voci.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>`;
  $("#esporta").innerHTML = `
    <div class="due-colonne larghe">
      <div class="pannello">
        <h2>Controlli</h2>
        ${!errori.length && !avvisi.length ? `<p class="successo">Tutto a posto: nessun problema evidente.</p>` : ""}
        ${errori.length ? `<h3>Da sistemare prima di andare avanti</h3>
          <p class="nota">FET non potrebbe mai trovare un orario così.</p>${lista(errori, "errori")}` : ""}
        ${avvisi.length ? `<h3>Da guardare</h3>${lista(avvisi, "avvisi")}` : ""}
        <p class="nota">I controlli trovano i conti che non tornano. Non garantiscono che l'orario esista:
          quello lo scopre FET, e se non ci riesce dice quale regola non riesce a rispettare.</p>
      </div>
      <div class="pannello">
        <h2>Il file per FET</h2>
        <div class="azioni">
          <button type="button" data-azione="scarica-fet" ${errori.length ? "disabled" : ""}>Scarica ${esc(nomeFileFet(dati))}</button>
        </div>
        ${errori.length ? `<p class="avviso">Sistema prima i problemi segnalati.</p>` : ""}
        <h3>E poi?</h3>
        <ol class="passi">
          <li>Scarica FET, gratuito, dal sito ufficiale (cerca «FET timetabling»). Non serve installarlo.</li>
          <li>In FET: <b>File → Apri</b> e scegli il file scaricato.</li>
          <li><b>Orari → Genera</b>, poi <b>Avvia</b>. Per una scuola media di solito bastano pochi minuti.</li>
          <li>Torna qui, nella scheda <b>8 · Dopo FET</b>: carichi il risultato e scarichi il tabellone
            dei docenti e l'orario delle classi in Excel.</li>
        </ol>
        <p class="nota">Se modifichi qualcosa qui, scarica di nuovo il file: FET non vede le modifiche da solo.</p>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// 8 · Dopo FET: il risultato riletto. Resta solo in memoria: non si salva.

let risultato = null;
let nomeRisultato = "";

function tabelloneHtml(t) {
  const nOre = t.ore.length;
  const inizio = (k) => (k % nOre === 0 ? " inizio-giorno" : "");
  const testa1 = t.giorni.map((g) => `<th colspan="${nOre}" class="inizio-giorno">${esc(g)}</th>`).join("");
  const testa2 = t.giorni.map(() => t.ore.map((o, k) => `<th class="${inizio(k)}">${esc(o)}</th>`).join("")).join("");
  const righe = t.righe.map((r) => `<tr class="${r.daCoprire ? "da-coprire" : ""}"><th scope="row">${esc(r.nome)}</th>
    ${r.caselle.map((c, k) => `<td class="${c.tipo}${inizio(k)}">${esc(c.testo)}</td>`).join("")}
    <td class="totale">${r.daCoprire ? "" : r.ore}</td><td class="totale">${r.daCoprire ? "" : r.buche}</td></tr>`).join("");
  return `<div class="tabella-scorre"><table class="tabellone">
    <thead><tr><th rowspan="2">Docente</th>${testa1}<th rowspan="2">Ore</th><th rowspan="2">Buche</th></tr><tr>${testa2}</tr></thead>
    <tbody>${righe}</tbody></table></div>`;
}

function disegnaDopo() {
  let corpo = "";
  if (risultato) {
    const t = tabelloneDocenti(risultato);
    const legenda = [...t.sigle].map(([nome, sigla]) => `<b>${esc(sigla)}</b> = ${esc(nome)}`);
    if (t.conCompresenza) legenda.push("<b>(c)</b> = con un altro docente nella stessa ora");
    corpo = `
      <div class="pannello">
        <h2>Il tabellone dei docenti</h2>
        <p>Da <b>${esc(nomeRisultato)}</b>: ${t.righe.filter((r) => !r.daCoprire).length} docenti,
          ${risultato.classi.length} classi, ${risultato.attivita.length} attività.</p>
        ${risultato.avvisi.map((a) => `<p class="avviso">${esc(a)}</p>`).join("")}
        <div class="azioni"><button type="button" data-azione="scarica-excel">Scarica ${esc(nomeFileExcel(risultato))}</button></div>
        <p class="nota">Il file Excel ha due fogli: il <b>tabellone</b> (un docente per riga, la classe in ogni ora)
          e l'<b>orario di ogni classe</b>, una per pagina, pronto da stampare.</p>
        ${tabelloneHtml(t)}
        <p class="nota legenda">${legenda.join(" · ")}${legenda.length ? " · " : ""}<span class="campione mensa"></span> mensa
          ${t.righe.some((r) => r.daCoprire) ? `· <span class="campione da-coprire"></span> da coprire (ore senza docente)` : ""}
          · <b>Buche</b> = ore libere tra la prima e l'ultima lezione della giornata, nella settimana.</p>
      </div>`;
  }
  $("#dopo").innerHTML = `
    <div class="pannello">
      <h2>Dopo FET: rileggi l'orario</h2>
      <p>Quando FET ha trovato l'orario, salva i risultati nella cartella <i>Documenti/fet-results</i>,
        in una cartella con il nome del file. Lì dentro scegli il file che finisce con
        <b>_data_and_timetable.fet</b>.</p>
      <div class="azioni">
        <label class="bottone">${risultato ? "Carica un altro risultato" : "Carica il risultato di FET"}
          <input type="file" accept=".fet,.xml" data-cambia="carica-risultato" class="nascosto"></label>
      </div>
      <p class="nota">Il file si legge qui, nel browser, e non si salva: per rivederlo basta caricarlo di nuovo.
        Il tabellone usa i dati che erano nel file mandato a FET.</p>
    </div>${corpo}`;
}

// ---------------------------------------------------------------------------
// Schede

function mostraScheda(nome) {
  schedaAttiva = nome;
  for (const s of document.querySelectorAll(".scheda")) s.hidden = s.id !== nome;
  for (const b of document.querySelectorAll(".schede button")) {
    b.setAttribute("aria-current", b.dataset.scheda === nome ? "page" : "false");
  }
  disegna();
}

const DISEGNA = {
  intro: disegnaIntro, scuola: disegnaScuola, classi: disegnaClassi, docenti: disegnaDocenti, spazi: disegnaSpazi,
  cattedre: disegnaCattedre, regole: disegnaRegole, esporta: disegnaEsporta, dopo: disegnaDopo,
};

function disegna() {
  aggiornaStatoBackup();
  // L'introduzione ha già i suoi pulsanti: il riepilogo lì è di troppo. Così nella
  // scheda «Dopo FET» a pagina vuota: per rileggere un risultato non servono dati.
  $("#riepilogo").hidden = schedaAttiva === "intro" || (schedaAttiva === "dopo" && vuoto());
  disegnaRiepilogo();
  DISEGNA[schedaAttiva]();
}

// ---------------------------------------------------------------------------
// Azioni

function esportaBackup() {
  dati.ultimoBackup = oggi();
  salva();
  scarica(`orario-backup-${oggi()}.json`, JSON.stringify(dati, null, 2), "application/json");
  disegna();
}

function importaBackup(file) {
  const lettore = new FileReader();
  lettore.onload = () => {
    try {
      const nuovi = normalizzaDati(JSON.parse(lettore.result));
      if (!vuoto() && !confirm("Il backup sostituirà i dati attuali. Procedo?")) return;
      dati = nuovi;
      aperte.clear();
      salva();
      mostraScheda("classi");
    } catch (e) {
      alert("Il file non è un backup valido di Eureka! Orario.");
    }
  };
  lettore.readAsText(file);
}

const elencoDi = (b) => dati[b.dataset.tipo][Number(b.dataset.i)];

const azioni = {
  scheda(b) { mostraScheda(b.dataset.scheda); },
  esempio() {
    if (!vuoto() && !confirm("La scuola di esempio sostituisce i dati attuali. Procedo?")) return;
    dati = datiEsempio();
    aperte.clear();
    salva();
    mostraScheda("cattedre");
  },
  svuota() {
    if (!confirm("Cancello classi, docenti, cattedre e regole? Se vuoi conservarli, annulla e scarica prima un backup.")) return;
    dati = datiVuoti();
    aperte.clear();
    salva();
    mostraScheda("scuola");
  },
  "esporta-backup"() { esportaBackup(); },
  casella(b) {
    const x = elencoDi(b);
    const s = b.dataset.slot;
    x.chiuse = x.chiuse.includes(s) ? x.chiuse.filter((c) => c !== s) : [...x.chiuse, s];
    salva(); disegna();
  },
  "giorno-intero"(b) {
    const x = elencoDi(b);
    const caselle = slotDelGiorno(b.dataset.giorno, oreGiorno(imp()));
    const tutte = caselle.every((s) => x.chiuse.includes(s));
    x.chiuse = tutte ? x.chiuse.filter((s) => !caselle.includes(s)) : [...new Set([...x.chiuse, ...caselle])];
    salva(); disegna();
  },
  elimina(b) {
    const x = elencoDi(b);
    const tipo = b.dataset.tipo;
    const lezioni = dati.lezioni.filter((l) => (tipo === "spazi" ? l.spazio === x.nome : l[tipo].includes(x.nome))).length;
    const cosa = {
      classi: `Elimino la classe ${x.nome}${lezioni ? ` e le sue ${lezioni} lezioni` : ""}?`,
      docenti: `Elimino ${x.nome}?${lezioni ? ` Le sue ${lezioni} lezioni restano, senza docente.` : ""}`,
      spazi: `Elimino ${x.nome}?${lezioni ? ` Le ${lezioni} lezioni che lo usano si faranno nell'aula della classe.` : ""}`,
    }[tipo];
    if (!confirm(cosa)) return;
    elimina(dati, b.dataset.tipo, x.nome);
    aperte.clear();
    salva(); disegna();
  },
  "elimina-lezione"(b) {
    dati.lezioni.splice(Number(b.dataset.i), 1);
    salva(); disegna();
  },
  "scarica-fet"() {
    scarica(nomeFileFet(dati), generaFet(dati), "application/xml");
  },
  "scarica-excel"() {
    if (risultato) {
      scarica(nomeFileExcel(risultato), creaExcel(risultato),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    }
  },
};

const modifiche = {
  scuola(el) { imp().scuola = el.value.replace(/\s+/g, " ").trim().slice(0, 80); },
  settimana(el) { imp().giorni = el.value === "lunga" ? [...SETTIMANA_LUNGA] : [...SETTIMANA_CORTA]; },
  ore(el) {
    const n = Math.trunc(Number(el.value));
    if (n >= 1 && n <= MAX_ORE) imp().ore = n;
  },
  importa(el) { if (el.files[0]) importaBackup(el.files[0]); el.value = ""; return false; },
  "carica-risultato"(el) {
    const file = el.files[0];
    el.value = "";
    if (!file) return false;
    const lettore = new FileReader();
    lettore.onload = () => {
      try {
        risultato = leggiRisultato(lettore.result);
        nomeRisultato = file.name;
      } catch (e) {
        alert(e.message);
      }
      disegna();
    };
    lettore.readAsText(file, "utf-8");
    return false;
  },
  nome(el) {
    const x = elencoDi(el);
    try {
      rinomina(dati, el.dataset.tipo, x.nome, el.value);
    } catch (e) {
      alert(e.message);
    }
  },
  "tempo-scuola"(el) { imp().prolungato = el.value === "prolungato"; },
  mensa(el) { imp().mensa = el.checked; },
  "ore-pomeriggio"(el) {
    const n = Math.trunc(Number(el.value));
    if (n >= 1 && n <= MAX_POMERIGGIO) imp().orePomeriggio = n;
  },
  "rientro-scuola"(el) {
    const scelti = new Set(imp().giorniRientro);
    if (el.checked) scelti.add(el.dataset.giorno); else scelti.delete(el.dataset.giorno);
    cambiaRientriScuola(dati, [...scelti]);
  },
  "tempo-classe"(el) { cambiaTempo(dati, dati.classi[Number(el.dataset.i)], el.value === "prolungato"); },
  "rientro-classe"(el) {
    const c = dati.classi[Number(el.dataset.i)];
    const scelti = new Set(c.rientri);
    if (el.checked) scelti.add(el.dataset.giorno); else scelti.delete(el.dataset.giorno);
    c.rientri = GIORNI.filter((g) => scelti.has(g));
  },
  posti(el) {
    const n = Math.trunc(Number(el.value));
    if (n >= 1 && n <= MAX_POSTI) dati.spazi[Number(el.dataset.i)].posti = n;
  },
  "giorno-mensa"(el) {
    const l = dati.lezioni[Number(el.dataset.i)];
    const scelti = new Set(l.giorni);
    if (el.checked) scelti.add(el.dataset.giorno); else scelti.delete(el.dataset.giorno);
    if (scelti.size > l.ore) {
      alert(`Questa cattedra ha ${l.ore === 1 ? "un'ora" : `${l.ore} ore`} di mensa: per un giorno in più aumenta le ore.`);
      el.checked = false;
      return false;
    }
    l.giorni = GIORNI.filter((g) => scelti.has(g));
  },
  "spazio-lezione"(el) { dati.lezioni[Number(el.dataset.i)].spazio = el.value; },
  "ore-servizio"(el) {
    const n = el.value === "" ? 0 : Math.trunc(Number(el.value));
    if (n >= 0 && n <= MAX_SERVIZIO) dati.docenti[Number(el.dataset.i)].oreServizio = n;
  },
  "giorno-libero"(el) { dati.docenti[Number(el.dataset.i)].giornoLibero = el.value; },
  "ore-lezione"(el) {
    const l = dati.lezioni[Number(el.dataset.i)];
    const n = Math.trunc(Number(el.value));
    if (n >= 1 && n <= 40) {
      l.ore = n;
      // Una divisione scritta a mano che non torna più si toglie: vale quella automatica.
      if (l.divisione && divisioneDi(l, dati)?.reduce((a, b) => a + b, 0) !== n) l.divisione = "";
    }
  },
  divisione(el) {
    const l = dati.lezioni[Number(el.dataset.i)];
    l.divisione = el.value.trim();
    const parti = divisioneDi(l, dati);
    if (l.divisione && parti) l.divisione = formattaDivisione(parti);
  },
  "regola-attiva"(el) { dati.regole[el.dataset.regola].attiva = el.checked; },
  "regola-max"(el) {
    const n = Math.trunc(Number(el.value));
    if (n >= 0 && n <= 40) dati.regole[el.dataset.regola].max = n;
  },
  "giorni-diversi"(el) { dati.regole.giorniDiversi.obbligatoria = el.value === "si"; },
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

// Le griglie aperte restano aperte quando la pagina si ridisegna.
document.addEventListener("toggle", (ev) => {
  const chiave = ev.target.dataset?.chiave;
  if (!chiave) return;
  if (ev.target.open) aperte.add(chiave); else aperte.delete(chiave);
}, true);

document.addEventListener("submit", (ev) => {
  const form = ev.target.closest("[data-form]");
  if (!form) return;
  ev.preventDefault();
  const f = new FormData(form);
  if (form.dataset.form === "nomi") {
    const n = aggiungiNomi(dati, form.dataset.tipo, f.get("nomi"), {
      prolungato: f.get("prolungato") === "on",
      oreServizio: f.get("oreServizio") === "" ? 0 : f.get("oreServizio") ?? undefined,
    });
    if (!n) { alert("Nessun nome nuovo da aggiungere."); return; }
  } else if (form.dataset.form === "cattedra") {
    Object.assign(modulo, {
      docente: f.get("docente"), materia: f.get("materia"), classi: f.getAll("classi"), ore: f.get("ore"),
      divisione: f.get("divisione"), compresenza: f.get("compresenza"), insieme: f.get("insieme") === "on",
      spazio: f.get("spazio") || "",
    });
    const docenti = [modulo.docente, modulo.compresenza].filter((d) => d && d !== DA_COPRIRE);
    try {
      aggiungiCattedra(dati, { ...modulo, docenti });
    } catch (e) {
      alert(e.message);
      return;
    }
    // Restano docente e ore, pronti per la cattedra successiva dello stesso docente.
    Object.assign(modulo, { materia: "", classi: [], divisione: "", compresenza: "", insieme: false, spazio: "" });
  }
  salva();
  disegna();
});

// Al primo avvio si parte dall'introduzione; poi dalle cattedre, il lavoro più lungo.
mostraScheda(vuoto() ? "intro" : "cattedre");
