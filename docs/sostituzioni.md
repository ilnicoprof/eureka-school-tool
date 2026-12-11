# Sostituzioni

Pagina web che propone i docenti sostituti per le ore scoperte del giorno, a partire
dall'orario di tutti i docenti, dalle ore che ciascuno deve recuperare e dagli assenti.

La proposta è un aiuto. La decisione finale, e la responsabilità, restano di chi
organizza le sostituzioni.

## Dove sono i dati

La pagina è pubblica, i dati no. Orari, residui, assenze e storico restano **nel
browser del computer su cui si lavora** e non vengono inviati a nessun server.
Ne derivano tre conseguenze pratiche:

- **Backup**: in *Impostazioni e backup → Esporta backup* si scarica un file con
  tutti i dati. Conviene farlo almeno una volta a settimana (la pagina lo ricorda)
  e conservarlo sul Drive della scuola, non in luoghi pubblici.
- **Un altro computer**: si apre la pagina e si fa *Importa backup*.
- **Più persone**: funziona se si passano il file di backup e non lavorano in
  contemporanea. Chi riceve il file importa, lavora ed esporta di nuovo.

Pulire i dati di navigazione del browser cancella anche i dati della pagina: per
questo serve il backup.

## Preparazione, una volta all'anno

1. Scheda **Impostazioni e backup**: giorni di lezione e ore al giorno.
2. Scheda **Docenti e orario**: si aggiunge ogni docente (nome o iniziali) e si
   compila la griglia settimanale. In ogni casella va:
   - la classe (es. `2B`);
   - `D` se in quell'ora è a disposizione (potenziamento, completamento);
   - niente se è libero.

   Per i docenti di sostegno si spunta *Docente di sostegno* e nelle caselle si
   scrive la classe in cui lavorano. Chi accetta ore eccedenti a pagamento va
   spuntato come *Disponibile a ore eccedenti*.
3. Le **ore da recuperare** si inseriscono per ciascun docente e si aggiornano con
   i pulsanti − e + quando arriva un nuovo permesso.

Per vedere come funziona prima di inserire i dati veri: *Carica dati di esempio*.

## Ogni mattina

1. Scheda **Giornata**: si controlla la data e si aggiungono i docenti assenti. Per
   un'assenza di poche ore si tolgono dall'evidenza le ore in cui il docente c'è.
2. Se una classe è fuori sede, la si scrive in *Uscite didattiche e alunni assenti*.
   Chi accompagna va segnato tra gli assenti. Lì si segnano anche i docenti di
   sostegno che oggi hanno l'alunno assente.
3. Per ogni ora scoperta compare il sostituto proposto, con il motivo e le
   alternative. Si può cambiare dal menu a tendina, e il resto della proposta si
   adegua. Si può anche lasciare un'ora scoperta di proposito.
4. **Conferma**: le sostituzioni vanno nello storico e a chi ha recuperato viene
   scalata un'ora. Se a metà mattina arriva un'altra assenza, la si aggiunge e si
   conferma di nuovo: le ore già confermate restano com'erano.
5. **Stampa il foglio** prepara la pagina da affiggere. Di norma non indica il
   docente assente; si può attivare nelle impostazioni.

Se si è confermato per errore, *Annulla le conferme del giorno* toglie le
sostituzioni dallo storico e restituisce le ore di recupero.

## Come sceglie

**Chi può sostituire** in una data ora:

- non è assente e in quell'ora non ha lezione;
- è a scuola: è a disposizione, oppure è in un'ora buca (ha ore prima e dopo),
  oppure ha appena finito e può fermarsi un'ora in più (disattivabile). Non si
  propone di entrare prima, perché andrebbe chiesto il giorno precedente;
- è tenuto o disponibile a farlo: è a disposizione, oppure ha ore da recuperare,
  oppure ha dato la disponibilità per le ore eccedenti;
- non ha già raggiunto il massimo di sostituzioni del giorno (2 se non si cambia);
- **se è di sostegno**, solo se ha ore da recuperare e in quell'ora non è in
  classe. Se l'alunno seguito è assente, il docente di sostegno conta come libero.

Il docente di una classe fuori sede che resta a scuola conta come a disposizione.
Le ore di sostegno di un docente assente non si coprono: in classe c'è il docente
curricolare.

**In che ordine**, se non si cambia nelle impostazioni:

1. a disposizione in quell'ora;
2. con ore da recuperare, prima chi ne ha di più;
3. insegna in quella classe;
4. insegna la stessa disciplina dell'assente;
5. ha fatto meno sostituzioni nel mese;

per ultimo l'ordine alfabetico. Si guarda il primo criterio, a parità il secondo, e
così via. L'ordine si cambia con le frecce, e un criterio si può disattivare. Così
lo si adegua a quanto deliberato dal Collegio.

## Storico

La scheda **Storico** mostra per ogni mese il riepilogo per docente (a disposizione,
recupero, ore eccedenti) e il registro completo, scaricabile in CSV per Excel. Il
conteggio delle ore eccedenti serve anche per la liquidazione.

## Pubblicare la pagina

La pagina si pubblica con GitHub Pages dalla propria copia del repository:
*Settings → Pages → Source: GitHub Actions*. Il workflow *Pagine web* la pubblica
a ogni modifica della cartella `web/`, oppure a mano da *Actions → Pagine web →
Run workflow*. L'indirizzo sarà `https://<utente>.github.io/<repository>/sostituzioni/`.

Per provarla sul proprio computer serve un piccolo server locale (aprendo il file
direttamente il browser blocca gli script):

```bash
python -m http.server --directory web 8000
```

e poi `http://localhost:8000/sostituzioni/`.

## In arrivo

- Caricamento dell'orario da Excel, sul formato esportato dal programma degli orari.
- Più plessi: non proporre chi nell'ora prima o dopo è in un'altra sede.
