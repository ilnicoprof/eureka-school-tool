# Prossime mini app (in progettazione, non ancora iniziate)

Due bot Telegram decisi ma **da non costruire finché non si dà il via**. Qui ci sono le
scelte già discusse e le domande aperte, per ripartire senza rifare il ragionamento.

Ordine previsto: **prima il calendario** (usa l'impianto già esistente: GitHub Actions +
Telegram), **poi le prenotazioni** (serve un pezzo nuovo sempre acceso).

---

## 1. Bot del calendario degli impegni

**Cosa fa.** Legge un Google Calendar con gli impegni dei docenti (collegi, consigli di
classe, scadenze, sospensioni) e li ricorda su Telegram.

- **Riepilogo della settimana** la domenica sera, con tutti gli eventi.
- **Promemoria del giorno prima** verso le 18, solo per gli eventi segnati con
  `#promemoria` nella descrizione (da decidere se tutti o solo quelli marcati).
- **Nessun messaggio** nei giorni senza eventi.
- **Modifiche**: a ogni controllo confronta il calendario con quanto già annunciato e,
  per gli eventi dei prossimi giorni, se cambiano giorno, ora, luogo o titolo:
  - manda un avviso (`⚠️ Modifica…`, `❌ Annullato…`), anche se il promemoria è già partito;
  - corregge il riepilogo già pubblicato (il bot può modificare i propri messaggi),
    segnandolo come *(aggiornato)*.
  - ignora ritocchi irrilevanti (es. descrizione).
- Controlli con gli stessi orari delle circolari (feriali ogni ora 7-21), così una
  modifica viene annunciata entro circa un'ora.

**Come legge il calendario.** Tramite l'**indirizzo segreto in formato iCal** di Google
Calendar, salvato nei *Secrets* di GitHub (mai nel repository: chi ha il link legge il
calendario). Nessun accesso all'account Google. Se compromesso, si rigenera da Google.

**Scelte tecniche già discusse**
- Eccezione alla regola "solo libreria standard": servono librerie collaudate per gli
  **eventi ripetuti** (es. `icalendar` + `recurring-ical-events`) e per la **cifratura**.
- La memoria di cosa è stato annunciato (titoli, date, ore, id dei messaggi Telegram)
  va salvata **cifrata** in `data/calendario/`, con la chiave nei *Secrets*: nel
  repository pubblico resta un file illeggibile.
- Piano B se il calendario è su Google Workspace della scuola e l'amministratore ha
  disattivato l'indirizzo segreto: **Google Apps Script** che legge il calendario
  direttamente e scrive su Telegram.
- Negli eventi **niente nomi né iniziali di alunni** (es. "GLO 2B", non le iniziali).

**Domande aperte**
1. Calendario su **account personale o della scuola**?
2. Messaggi nello **stesso canale delle circolari** o in un **canale separato** "Impegni"?
3. Chi lo compila e aggiorna (tu o la vicepresidenza)?
4. Promemoria del giorno prima per tutti gli eventi o solo per quelli marcati?

---

## 2. Bot delle prenotazioni (aule, laboratori, carrelli)

**Cosa fa.** I docenti prenotano risorse condivise dalla chat con il bot, **con pulsanti**
(niente comandi da ricordare): risorsa → giorno → ora (libera/occupata) → classe → conferma.

- `/prenota`, `/mie` (con pulsante Annulla), `/tabellone` (settimana di una risorsa).
- Promemoria privato la mattina stessa.
- Se due docenti prenotano la stessa ora insieme vince il primo; all'altro un messaggio
  chiaro.
- **Accesso solo su approvazione**: il docente scrive il suo nome, l'amministratore riceve
  [Approva] [Rifiuta].
- **Comandi dell'amministratore**: bloccare una risorsa (manutenzione), annullare una
  prenotazione altrui con avviso all'interessato, prenotazioni fisse ricorrenti,
  esportare l'elenco.

**Dove gira.** Deve rispondere subito e ricordare le prenotazioni, quindi non può stare
su GitHub Actions:
- **Cloudflare Workers** (riceve i tocchi da Telegram) + **database Cloudflare** (D1),
  gratuiti per i volumi di una scuola;
- GitHub resta il posto del **codice**; le prenotazioni stanno solo nel database.
- Scartato Google Apps Script + Fogli: con i webhook di Telegram risponde con un
  rimando che Telegram tratta come errore e rimanda gli stessi aggiornamenti (rischio di
  doppie prenotazioni).

**Prima di costruirlo**
- È uno strumento **organizzativo della scuola**: va concordato con il Dirigente
  (autorizzazione, dati minimi, cancellazione a fine anno, un referente).
- Costruzione **a tappe**: prima una sola risorsa con prenota/annulla/tabellone; poi
  altre risorse, regole, promemoria.

**Domande aperte**
1. Quali **risorse** (laboratori, aule speciali, carrelli…)?
2. Com'è fatta la **giornata**: quante ore, pomeriggi, più plessi? (si può riusare
   l'orario di `web/comune/orario.js`)
3. **Regole** già esistenti: anticipo massimo, ore massime a settimana, precedenze,
   prenotazioni fisse?
4. Chi fa da **amministratore**?

---

## Altre idee emerse (non decise)

- Stesso schema delle circolari su altre fonti pubbliche: **scioperi** (pagina del
  Ministero), **USR / Ambito territoriale** (graduatorie, nomine, mobilità), **albo
  online**, **ordinanze del Comune** (chiusure scuole, allerte).
- Comandi con lo slash per il bot delle circolari (`/ultime`, `/oggi`, `/cerca`, `/stato`),
  da valutare solo se c'è richiesta: richiedono anch'essi un pezzo sempre acceso.
- Da evitare: bot rivolti agli studenti (minorenni) e troppi canali separati.
