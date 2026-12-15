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

1. Scheda **Impostazioni e backup**: giorni di lezione, ore al giorno e ora della
   mensa. Di partenza sono 9 ore con la mensa alla 7ª: le sei del mattino, la mensa
   e le due del pomeriggio del tempo prolungato. Nei giorni senza rientro le ore in
   più restano vuote. Con 0 come ora della mensa non c'è mensa.
   *Durata di ogni ora, in minuti*: per esempio 55 o 65. È quanto scala una
   sostituzione fatta a recupero (vedi sotto). Di partenza tutte 60: vanno messe
   quelle della scuola.
   *Intervallo dopo le ore* (di partenza `2, 4`) aggiunge all'orario di ogni docente
   una riga *intervallo* dove scrivere la classe o il luogo che sorveglia. Per ora è
   solo un promemoria: le proposte di sostituzione non la usano.
2. Scheda **Docenti e orario**, riquadro *Importa da Excel o da file*. Ci sono quattro
   modi, da scegliere con i bottoni in alto. In tre si copia la tabella da Excel
   (o da un foglio Google) e la si incolla, oppure si carica un file CSV o di testo;
   sotto la casella compare un'anteprima di quello che verrà importato. Il quarto,
   *Orario da FET*, legge direttamente il file di FET.
   - **Elenco dei docenti**: un nome per riga. Se si copiano più colonne, l'ordine
     è **nome · disciplina · ore da recuperare**; le ultime due sono facoltative.
     Una riga di intestazione viene saltata, i nomi già presenti pure, e chi ha
     "sostegno" nella disciplina viene segnato come docente di sostegno.
   - **Orario**: una riga per docente e una colonna per ogni ora, con intestazione
     **Docente · Lun 1 · … · Lun 7 (mensa) · Lun 8 · Lun 9 · Mar 1 · … · Ven 9**.
     Nella colonna della mensa va la classe con cui il docente va in mensa (va bene
     anche `Mensa 2A`). Dopo `Lun 2` e dopo `Lun 4` ci sono le colonne `Lun intervallo 1`
     e `Lun intervallo 2`, facoltative, per la sorveglianza. Se il file arriva a un'ora oltre quelle impostate, le ore al
     giorno vengono aumentate da sole. Va bene anche l'intestazione su due
     righe (giorni sopra, ore sotto) che producono molti programmi per l'orario.
     Nelle caselle la classe; `D`, `Disp` o `Pot` per le ore a disposizione; vuota
     se il docente è libero. Testo dopo la classe (es. `1A LET`) viene ignorato.
     I docenti già presenti vengono aggiornati, gli altri aggiunti.
   - **Orario da FET**: si sceglie il file che finisce con
     `_data_and_timetable.fet`, che FET salva nella cartella dei risultati (di
     solito *Documenti › fet-results › timetables › nome dell'orario*). È lo stesso
     file che legge la scheda *Dopo FET* della mini app Orario. Compare l'elenco dei
     docenti con la disciplina, chi è già presente e chi è nuovo; si tolgono o
     aggiungono le spunte e si importa.
     - Di base sono spuntati i **docenti di materia**. Chi in FET non fa mai lezione
       da solo ed è sempre insieme al titolare di quella materia è segnato
       «probabilmente di sostegno» e resta escluso: il suo orario si inserisce a
       mano o con il modello. Religione e Alternativa, sempre in coppia tra loro,
       restano docenti di materia. Se lo si spunta comunque, entra con la spunta
       *sostegno*.
     - Due classi insieme diventano `1A+2A`; le aule non entrano; la mensa con
       la classe conta come la classe; un'attività chiamata *Disposizione* o
       *Potenziamento* diventa `D`.
     - Chi c'è già riceve solo il nuovo orario: ore da recuperare, registro,
       spunte, disciplina e sorveglianza degli intervalli restano. Ai nuovi si
       mette la disciplina con più ore.
     - FET di solito non conosce le ore a disposizione né la sorveglianza: vanno
       aggiunte a mano dopo.
   - **Ore da recuperare**: due colonne, **docente · ore**, in ore e minuti: `1:50`,
     `55 min`, `1 h 50`; un numero da solo sono ore (`2` = due ore). Il valore diventa il
     saldo del docente e la variazione resta nel suo registro. I nomi che non
     corrispondono a nessun docente vengono segnalati.

   *Scarica il modello da compilare* produce un file CSV, apribile con Excel, che
   contiene già i docenti inseriti: lo si compila e lo si ricarica.

   I docenti si possono anche aggiungere uno alla volta, con nome o iniziali, e
   ogni orario si corregge a mano aprendo il docente. In ogni casella va:
   - la classe (es. `2B`);
   - `D` se in quell'ora è a disposizione (potenziamento, completamento);
   - niente se è libero.

   Per i docenti di sostegno si spunta *Docente di sostegno* e nelle caselle si
   scrive la classe in cui lavorano. Chi accetta ore eccedenti a pagamento va
   spuntato come *Disponibile a ore eccedenti*.

   Un docente inserito per errore si toglie con la **✕** sulla sua riga
   dell'elenco. In fondo all'elenco, *Elimina tutti i docenti* toglie docenti, orari,
   ore da recuperare e registro, ma lascia impostazioni e storico; *Ricomincia da
   zero* cancella tutto (si trova anche in **Impostazioni e backup**). Prima
   conviene esportare un backup.
3. Le **ore da recuperare** sono in **ore e minuti** (`1:50` = un'ora e cinquanta
   minuti) e si modificano direttamente nell'elenco dei docenti:
   - **+** registra un permesso breve con la data di oggi: la pagina chiede quanti
     minuti (es. `55` o `65`);
   - scrivere il nuovo saldo nella casella registra una correzione.

   Per un permesso di un altro giorno o con un'altra causale si usa il modulo nel
   **Registro docenti**. In ogni caso la variazione resta nel registro del docente.

Per vedere come funziona prima di inserire i dati veri: *Carica dati di esempio*.

## Ogni mattina

1. Scheda **Giornata**: si controlla la data e si aggiungono i docenti assenti. Per
   un'assenza di poche ore si tolgono dall'evidenza le ore in cui il docente c'è.
2. Se una o più classi escono, nel riquadro **Uscite didattiche** si preme
   "+ Aggiungi un'uscita didattica" e si indicano:
   - le classi (es. "3A, 3B");
   - le ore in cui sono fuori: di base tutto il giorno, oppure si tolgono
     dall'evidenza le ore in cui sono a scuola;
   - gli accompagnatori. Non vanno segnati anche tra gli assenti: lo strumento sa
     già che nelle ore dell'uscita le loro altre classi restano scoperte.

   Le lezioni delle classi in uscita non si coprono. I docenti che in quelle ore
   le avrebbero avute restano a scuola liberi e il riquadro li elenca: sono i
   **primi candidati** a sostituire, anche senza ore da recuperare. Ogni ora da
   coprire per un accompagnatore riporta "in uscita con la 3A".

   In *Alunni con sostegno assenti* si segnano i docenti di sostegno che oggi
   hanno l'alunno assente.
3. Per ogni ora scoperta compare la **classifica dei candidati**: il primo è la
   proposta, gli altri seguono in ordine. Accanto a ciascuno ci sono le
   motivazioni in etichette colorate:
   - verde, perché può sostituire: "1 h 50 min da recuperare", "a disposizione", "ore eccedenti";
   - blu, è già a scuola: "ora buca";
   - giallo, va trattenuto: "deve fermarsi un'ora in più";
   - rosso, va avvisato: "deve entrare un'ora prima: da avvisare";
   - grigio, continuità ed equità: "insegna in 2B", "1 sostituzione nel mese".

   Per scegliere un altro candidato basta un clic sulla sua riga, e le ore
   successive si ricalcolano. Si può anche lasciare un'ora scoperta di proposito.
4. Quando il collega **accetta**, si preme "✓ … ha accettato" sotto quell'ora: la
   sostituzione va nello storico e, se è un recupero, gli viene scalata la durata
   di quell'ora (es. 65 minuti per un'ora da 65). Se gli restano meno minuti di
   quanti dura l'ora, si scala solo quello che deve e il saldo va a zero. Il
   pulsante dice già quanto verrà scalato. Se poi non può più farla, "annulla" gli
   restituisce esattamente i minuti scalati e la proposta riparte.
   Se hanno accettato tutti, c'è un pulsante unico per confermare tutte le ore.
   Se a metà mattina arriva un'altra assenza, la si aggiunge: le ore già
   confermate restano com'erano.
5. **Stampa il foglio** prepara la pagina da affiggere. Di norma non indica il
   docente assente; si può attivare nelle impostazioni.

Se si è confermato per errore, *Annulla le conferme del giorno* toglie le
sostituzioni dallo storico e restituisce le ore di recupero.

## Come sceglie

Le regole si scelgono in **Impostazioni e backup**, con opzioni da spuntare. Ogni
proposta riporta il motivo in una frase, così si vede quale regola l'ha decisa.

**Chi può essere proposto.** Mai chi è assente o in quell'ora è in un'altra classe.
Tra gli altri, chi ha almeno uno dei *titoli* spuntati:

- in quell'ora avrebbe avuto una classe che è in uscita didattica: **attivo di base**.
  Non scala ore da recuperare (è comunque in servizio) e non conta per il massimo
  giornaliero. Di base passa davanti a tutti: vedi l'ordine qui sotto;
- ha ore da recuperare (permessi brevi): **attivo di base**;
- è a disposizione in quell'ora, anche senza ore da recuperare;
- ha dato la disponibilità a ore eccedenti (a pagamento).

**Dove si trova in quell'ora.** Chi è a disposizione è sempre a scuola. Per gli altri:

- in ora buca, cioè con lezione prima e dopo: è già a scuola (attivo di base);
- ha appena finito e si può fermare un'ora in più (attivo di base);
- entrerebbe un'ora prima del suo orario: compare **sempre in fondo alla lista**,
  anche se ha più ore da recuperare, ed è proposto solo se non c'è nessun altro,
  perché va avvisato (di solito il giorno prima). Si può anche escludere del tutto.

Chi in quell'ora non è a scuola (giorno libero, ore lontane dal suo orario) non si
propone mai.

**Docenti di sostegno**: solo se hanno ore da recuperare (di base), mai, oppure con
gli stessi titoli degli altri. Se l'alunno seguito è assente, il docente si segna
come libero nella scheda Giornata.

**Massimo di sostituzioni** per docente nello stesso giorno: 2 di base, 0 = nessun limite.

Le ore di sostegno di un docente assente non si coprono: in classe c'è il docente
curricolare.

**In che ordine.** Tra chi può essere proposto, di base:

1. avrebbe avuto la classe in uscita didattica (è libero e già in servizio);
2. con ore da recuperare, prima chi ne ha di più;
3. già a scuola (ora buca), prima di chi si ferma o deve entrare apposta;
4. a disposizione in quell'ora;
5. insegna in quella classe;
6. insegna la stessa disciplina dell'assente;
7. ha fatto meno sostituzioni nel mese;

per ultimo l'ordine alfabetico. Si guarda il primo criterio, a parità il secondo, e
così via. L'ordine si cambia con le frecce, e un criterio si può disattivare. Così
lo si adegua a quanto deliberato dal Collegio.

Se manca una regola che nella vostra scuola serve, si aggiunge come nuova opzione.

## Registro docenti

Per ogni docente: ore ancora da recuperare, ore aggiunte (permessi), ore
recuperate e sostituzioni fatte in tutto, con la data dell'ultima. Aprendo un
docente si vedono tutti i movimenti in ordine cronologico, dal più recente:

| Data | Voce | Variazione | Saldo |
|---|---|---|---|
| 11/12 | sostituzione 3ª ora in 2A (per M. R.), recupero ore | −1 h 5 min | 1 h 45 min |
| 09/12 | permesso breve | +55 min | 2 h 50 min |
| 20/11 | permesso breve | +1 h 55 min | 1 h 55 min |

Il saldo è quello dopo ciascuna voce. Un movimento inserito per errore si elimina
con ✕ e il saldo si corregge; una sostituzione si annulla dalla scheda Giornata di
quel giorno. Il registro di un docente si può stampare (per esempio da
consegnargli) o scaricare in CSV.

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

- Lettura diretta dei file .xlsx e dei formati dei programmi per l'orario più diffusi.
- Più plessi: non proporre chi nell'ora prima o dopo è in un'altra sede.
