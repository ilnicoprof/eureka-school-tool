# Scelte di progetto

Perché Eureka! School Tool è fatto così. Utile a chi vuole modificarlo o aggiungere
una mini app.

## Perché un bot e non un lettore RSS già pronto

I bot gratuiti già pronti controllano i feed ogni diverse ore (uno dei più diffusi,
gratis, ogni 12). Le circolari riguardano spesso il giorno dopo: serve un controllo
ogni pochi minuti, e un bot proprio lo fa gratis.

## Ogni quanto controllare

Nei giorni feriali ogni ora dalle 7 alle 21, nel fine settimana solo alle 12 e alle 20
(ora italiana). Un controllo ogni 5 minuti farebbe 288 esecuzioni al giorno quasi tutte
a vuoto; ogni ora la circolare arriva in media dopo mezz'ora, che per l'uso scolastico
basta. Nel fine settimana si pubblica poco: due controlli bastano.

Gli orari si scrivono nella variabile `CIRCOLARI_ORARI`, in italiano:
`lun-ven 7-21; sab-dom 12,20`. Le ore sono comprese: `7-21` vuol dire dalle 7 alle 21.

**GitHub da solo non basta.** Nelle prime due settimane GitHub ha fatto partire solo
due o tre esecuzioni programmate al giorno, a orari casuali (anche di notte), invece di
quindici: una circolare delle 16:50 è arrivata alle 20:32. Per questo si consiglia un
**orologio esterno** (es. cron-job.org) che lancia il workflow ogni ora con
`rispetta_orari`; le righe `cron` restano come riserva. Istruzioni in
[configurazione.md](configurazione.md#orologio-esterno-consigliato).

**Perché il controllo lo fa lo script e non solo GitHub.** GitHub programma in orario
UTC, senza ora legale, e non garantisce gli orari: nel primo giorno reale ha saltato
tutti i controlli diurni e ne ha fatto partire uno alle 3:22 di notte, che ha recapitato
le circolari della sera prima. Per questo:

- il workflow programma gli orari UTC che coprono gli orari italiani sia d'inverno sia
  d'estate (nel weekend 10, 11, 18 e 19 UTC);
- lo script guarda l'ora italiana e salta ogni esecuzione che cade fuori da
  `CIRCOLARI_ORARI`. Così nel weekend i controlli effettivi restano due, e di notte il
  bot non scrive mai: le circolari restano "nuove" e arrivano al primo controllo utile;
- il lancio a mano da *Run workflow* ignora gli orari.

Se si vogliono orari fuori da quelli programmati nel workflow (es. un controllo alle 6),
oltre alla variabile va aggiunto l'orario UTC corrispondente nelle righe `cron` di
`.github/workflows/circolari.yml`.

## Perché GitHub Actions

Nessun server da tenere acceso, nessun costo. Con un repository **pubblico** i minuti
sono illimitati. In un repository privato un controllo ogni 5 minuti farebbe circa
9.000 esecuzioni al mese contro le ~2.000 gratuite.

Limiti da conoscere:

- **i cron non sono puntuali**: le esecuzioni programmate spesso partono in
  ritardo, anche di parecchi minuti negli orari di punta. È il comportamento
  documentato di GitHub;
- **dopo 60 giorni senza commit** GitHub sospende i workflow programmati. Lo stato
  viene ricommittato a ogni nuova circolare, quindi durante l'anno non succede;
  d'estate può succedere, e a settembre si riattiva con un clic.

## Perché il feed RSS

Quasi tutti i siti scolastici sono su WordPress, e WordPress pubblica un feed RSS per
ogni sezione aggiungendo `/feed/` all'indirizzo. Anche quando il contenuto delle
circolari è riservato, titolo, data e link restano pubblici: bastano per la notifica,
il login si fa all'apertura.

## Perché l'indirizzo è una Variable

Nel codice non c'è nessun riferimento a una scuola. Ognuno lo imposta nella propria
copia, senza toccare file e senza conflitti quando arrivano aggiornamenti.

## Lo stato nel repository

Gli identificativi delle circolari già notificate stanno in `data/circolari/seen.json`,
ricommittato solo quando cambia (al massimo 200 voci). È preferibile alla cache di
Actions, che può essere cancellata, e tiene vivo il repository rispetto al limite
dei 60 giorni.

## Comportamenti scelti

- **Primo avvio**: le circolari già pubblicate vengono registrate senza inviarle,
  altrimenti la chat verrebbe inondata.
- **Sito che rifiuta o non risponde** (403, 415, 429, 5xx, rete): lo script riprova
  3 volte a 5 secondi di distanza; se non basta lascia un avviso e riprova al giro
  dopo, senza far fallire il workflow. Molti siti scolastici hanno filtri anti-bot che
  rifiutano una richiesta ogni tanto (al primo avvio reale è arrivato un 415, sparito
  pochi minuti dopo), e ogni esecuzione fallita vorrebbe dire una mail di errore.
- **Indirizzo sbagliato (401, 404, 410) o feed illeggibile**: il workflow fallisce,
  perché non si risolve da solo.
- **Invio parziale**: una circolare è segnata come vista se almeno un canale l'ha
  ricevuta, per non duplicarla sui canali che funzionano.
- **Indirizzo non configurato**: le esecuzioni programmate si saltano in silenzio.

## Notifiche

Telegram ha un'API ufficiale gratuita. WhatsApp no: per uso personale si usa
CallMeBot, gratuito ma gestito da un privato. I dettagli sono in
[configurazione.md](configurazione.md).

## Nome del bot Telegram

I nomi dei bot sono pubblici e ricercabili. Meglio evitare il nome della scuola:
chi lo trovasse potrebbe scambiarlo per un canale ufficiale dell'istituto.

## Sostituzioni: perché una pagina web e non Python su GitHub Actions

Le sostituzioni lavorano su dati personali dei colleghi: assenze (che possono far
intuire motivi di salute), ore da recuperare, orari. In un repository pubblico non
possono stare, e un workflow di Actions dovrebbe leggerli da qualche parte su GitHub.
Inoltre chi organizza le sostituzioni non deve aprire un terminale.

Per questo la mini app è una pagina HTML e JavaScript in `web/sostituzioni/`,
pubblicata con GitHub Pages: sul sito c'è solo il programma, i dati restano nel
browser di chi la usa (localStorage) e nel file di backup che esporta. Niente server,
niente account, niente costi. È un'eccezione voluta alla regola "solo Python":
le mini app che girano nel browser stanno in `web/<nome>/`, quelle in Python
restano in `eureka/<nome>/`.

Niente CDN: la pagina non scarica codice da terzi, così nessuno può alterarla e
funziona anche con una rete scolastica filtrata. Per ora non usa librerie; quando
servirà leggere l'Excel se ne terrà una copia nel repository.

La logica (`logica.js`) è separata dall'interfaccia (`app.js`) e non tocca la
pagina: si prova con il test runner di Node, agganciato a `python -m unittest`
da `tests/test_sostituzioni.py` (saltato se Node manca; sui runner di GitHub c'è).

## Sostituzioni: criteri in ordine di priorità, non punteggi

Con i punteggi pesati ("+3 se insegna nella classe, +2 se ha ore da recuperare")
una proposta si spiega solo con un numero. Con un ordine di priorità si spiega
con una frase ("a disposizione, insegna in 2B"), che rimanda a un criterio
deliberato: è come si decide davvero a scuola e regge a una contestazione.
L'ordine è modificabile dalla pagina, per seguire il regolamento di ogni istituto.

## Sostituzioni: regole a opzioni, non scritte a mano

Le regole su chi proporre si scelgono con opzioni da spuntare, non scrivendole.
Una regola libera ("ha ore da recuperare, tranne se...") richiederebbe un piccolo
linguaggio da imparare, e una regola scritta male darebbe proposte sbagliate senza
che nessuno se ne accorga. Le opzioni coprono i casi reali e non si possono
sbagliare; se a una scuola ne serve un'altra, si aggiunge.

Le opzioni sono di tre tipi, più l'ordine di priorità:

- **Titoli**: basta averne uno tra quelli attivi. Di base solo le ore da recuperare
  (i permessi brevi si restituiscono prioritariamente con supplenze); si possono
  aggiungere chi è a disposizione e chi accetta ore eccedenti. Chi è libero senza
  titoli non si propone. Se un docente ne ha più di uno conta il primo tra
  disposizione, recupero ed eccedenti: un'ora a disposizione non scala i residui,
  a meno che la disposizione non sia tra i titoli attivi.
- **Presenza**: chi è già a scuola (ora buca) è distinto da chi dovrebbe fermarsi
  un'ora in più o entrare un'ora prima. Chi dovrebbe entrare prima sta sempre in
  fondo alla lista, qualunque sia l'ordine dei criteri, ed è proposto solo se non
  c'è nessun altro: la mattina stessa di solito non si fa in tempo ad avvisarlo,
  ma è utile vedere che esiste.
- **Sostegno**: di base solo con ore da recuperare e se in quell'ora non è in classe.
  Spostare un docente di sostegno dal suo alunno ha implicazioni delicate.
- **Tetto giornaliero** (2 di base): evita di caricare sempre le stesse persone,
  insieme al criterio di equità sul mese.

Nell'ordine di base il primo criterio sono le ore da recuperare, prima chi ne ha
di più: i residui vanno restituiti entro tempi stretti, e chi ne ha accumulati di
più ha la precedenza. "Già a scuola" viene subito dopo e decide a parità di
residui. Chi preferisce non trattenere nessuno se c'è un collega già presente può
spostarlo in cima, o togliere l'opzione "si ferma un'ora in più".

La pagina mostra per ogni ora la classifica completa dei candidati, non solo il
primo, ognuno con le motivazioni in etichette colorate: chi decide vede subito
perché uno precede l'altro e chi andrebbe trattenuto o avvisato.

Le ore sono trattate in ordine: chi copre la 2ª ora ha una sostituzione in più e
un'ora di recupero in meno quando si valuta la 3ª. Una scelta cambiata a mano
ricalcola le ore successive.

I dati salvati con la prima versione (dove valevano tutti e tre i titoli) vengono
convertiti mantenendo quel comportamento.

## Sostituzioni: conferma una per una e registro dei movimenti

Nella realtà i colleghi accettano uno alla volta, non tutti insieme: ogni ora ha
il suo pulsante "ha accettato", che registra la sostituzione e scala l'ora, e il
suo "annulla". Così il saldo delle ore da recuperare si aggiorna nel momento
giusto e non va ricostruito a mano.

Ogni variazione del saldo lascia una traccia: le sostituzioni nello storico, le
ore aggiunte (permessi) e le correzioni nei movimenti, con data e causale. Il
registro di un docente le mette in fila con il saldo dopo ciascuna, ricostruito
all'indietro da quello attuale: torna anche con dati inseriti prima che i
movimenti esistessero. Le correzioni fatte direttamente sul numero diventano
anch'esse movimenti ("correzione manuale"), perché un saldo che cambia senza
motivo è proprio ciò che il registro deve evitare.

## Sostituzioni: elenco dei docenti incollato, non un file Excel

L'elenco si importa incollando il testo o da un file CSV, non leggendo un .xlsx:
quando si copia una colonna (o più) da Excel o da un foglio Google, negli appunti
arriva testo separato da tabulazioni, che la pagina legge senza librerie. Così
funziona con qualunque programma e qualunque formato di partenza. Lo stesso vale
per l'orario e per le ore da recuperare: la pagina riconosce l'intestazione su una
riga (`Lun 1`) o su due (giorni sopra, ore sotto), e offre un modello CSV già
compilato con i docenti inseriti.

## Sostituzioni: inserimento a mano prima dell'Excel

L'inserimento a mano non dipende dal programma degli orari usato dalla scuola, e
serve comunque per le correzioni in corso d'anno. Il caricamento da Excel verrà
aggiunto sopra, sullo stesso formato dei dati: ogni casella dell'orario è una
classe, `D` (a disposizione) o vuota.

## Pagine web: stile Eureka Lab con caratteri copiati nel repository

Le pagine riprendono lo stile di Eureka Lab (quadretti, bordi marcati, colori
pieni). I caratteri (Baloo 2, Nunito, Patrick Hand, licenza OFL) sono in
`web/comune/font/` invece di essere caricati da Google Fonts: la pagina non fa
richieste a siti esterni, né per regola del progetto né per non far sapere a terzi
chi la apre.

## Sostituzioni: ore da recuperare in minuti

Le ore di lezione non durano tutte uguali (55 o 65 minuti), quindi le ore da
recuperare si tengono in minuti e ogni ora dell'orario ha la sua durata nelle
impostazioni. Una sostituzione a recupero scala la durata di quell'ora, ma non più
di quanto il docente deve: il saldo non va sotto zero e lo storico registra i
minuti davvero scalati, così l'annullamento li restituisce esatti. A schermo si
scrive e si legge in ore e minuti (`1:50`); i backup delle versioni precedenti, in
ore intere, vengono convertiti in minuti all'apertura.

## Residui: una pagina per il singolo docente

Il conto dei residui (ore da 55 minuti invece di 60) riguarda il singolo docente e il
suo orario, non l'organizzazione della scuola: per questo è una pagina a parte,
che ognuno usa da sé, e non una scheda delle sostituzioni. Come le sostituzioni
gira nel browser, perché un orario personale non deve finire nel repository.

Ogni casella piena dell'orario conta come ora di servizio, a disposizione compresa:
anche quell'ora dura 55 minuti. Il residuo di un'ora è *durata piena − durata vera*,
con la durata piena impostabile (di partenza 60). Un'ora più lunga (65 minuti) dà
minuti a credito che si sottraggono: alcune scuole alternano ore corte e lunghe.

## Residui: i giorni dell'anno si inseriscono ogni anno

Quanti giorni di lezione ci sono davvero lo decidono, anno per anno, il calendario
regionale e il Consiglio d'istituto (patrono, ponti, chiusure). Per questo il modo di
partenza chiede proprio quei numeri, nelle impostazioni: giorni previsti e giorni di
sospensione, voce per voce. I giorni effettivi divisi per i giorni di lezione della
settimana danno le settimane "equivalenti" (anche con la virgola), e ogni giorno
della settimana conta quelle volte; il totale si arrotonda al minuto solo alla fine.
È un'approssimazione: non sa su quale giorno della settimana cade una sospensione.
Chi vuole la precisione al giorno usa il calendario (sotto). *Inizia un nuovo
anno* tiene l'orario e azzera recuperi e giorni.

## Residui: settimane fisse o calendario vero

*Superata: vedi «Residui: un solo modo di contare l'anno».*

Altre scuole deliberano il conto come *residuo settimanale × numero di settimane*
(spesso 33): resta come seconda possibilità. Come terza la pagina conta quante volte
cade davvero ogni giorno della settimana tra il primo e l'ultimo giorno di lezione,
tolte le feste nazionali (Pasquetta calcolata) e le sospensioni scritte dal
docente: con un orario sbilanciato (tante ore il lunedì) i due conti possono
differire, e la pagina mostra ogni passaggio perché si capisca il perché. Il santo
patrono e le vacanze regionali cambiano da luogo a luogo: si scrivono, una riga per
periodo, nella forma che si usa di solito (`23/12 - 6/1 vacanze di Natale`).

## Stile comune in web/comune/eureka.css

Con la seconda pagina web lo stile di base (colori, caratteri, bottoni, bigliettini,
tabelle, stampa) è passato in `web/comune/eureka.css`; ogni pagina aggiunge il suo
`stile.css`. Le schermate delle sostituzioni sono rimaste identiche al pixel.

## Residui di tutta la scuola con il modello delle sostituzioni

Chi coordina deve poter calcolare i residui di tutti i docenti senza inserirli uno
per uno. Si usa lo stesso modello d'orario delle sostituzioni, così un unico file
Excel serve a entrambe le pagine; per questo la lettura degli orari è passata in
`web/comune/orario.js` (Sostituzioni la riesporta, nulla cambia per lei). Il
risultato si può scaricare nel formato che le sostituzioni importano come ore da
recuperare. I residui dei colleghi sono calcolati senza recuperi: il registro dei
recuperi resta personale.

## Residui: la sorveglianza dell'intervallo si scala

L'intervallo è fuori dalle ore da 55 minuti: chi lo sorveglia fa servizio in più,
e ogni sorveglianza toglie dal residuo la durata dell'intervallo (di partenza 10
minuti). Conta solo la casella dell'intervallo compilata, la stessa che il modello
delle sostituzioni ha già (`Lun intervallo 1`): avere lezione prima o dopo non
basta, perché a sorvegliare è chi è indicato nel piano delle sorveglianze. Gli
intervalli stanno dopo le ore impostate (di partenza 2ª e 4ª), con una durata
ciascuno.

## Pagine web: un indirizzo nuovo a ogni pubblicazione

GitHub Pages lascia i file nella memoria del browser per una decina di minuti:
subito dopo un aggiornamento si vedeva ancora la versione vecchia, e un browser
poteva mescolare file vecchi e nuovi, rompendo la pagina. Nel repository script e
fogli di stile sono richiamati con `?v=__VERSIONE__`; il workflow *Pagine web*,
prima di pubblicare, mette al suo posto il codice del commit. In locale il
segnaposto resta com'è e tutto funziona lo stesso.

Il workflow pubblica in due fasi (*prepara* e *pubblica*), come nel modello di
GitHub: con una sola, la pubblicazione ogni tanto cercava la cartella caricata
prima che GitHub l'avesse registrata, e falliva.

## Residui: un solo modo di contare l'anno

All'inizio c'erano tre modi di contare i giorni (giorni previsti meno sospensioni,
un numero fisso di settimane, un calendario con le vacanze scritte riga per riga).
Erano troppi, e il primo chiedeva un numero di giorni previsti che non coincideva
con il periodo dell'orario definitivo. Ora il modo è uno solo, nell'ordine in cui
si compila: i giorni di sospensione voce per voce, le due date del periodo (la
pagina conta i giorni feriali tra le due, tolte le feste nazionali), e in fondo un
riquadro con i giorni di lezione e le ore da recuperare.

Le feste nazionali si tolgono da sole perché sono uguali in tutta Italia; vacanze,
patrono e ponti cambiano da regione a regione e da scuola a scuola, quindi restano
tra le voci. Dai backup vecchi si tengono le voci e le date; i giorni previsti e il
modo di contare si perdono.

## Residui: le sospensioni sono date, e conta il giorno saltato

Scrivere a mano «8 giorni» per le vacanze di Natale portava a errori (si contavano
anche Natale e Capodanno, già tolti come feste) e trattava tutti i giorni allo
stesso modo. Ora ogni sospensione è un intervallo di date: la pagina conta i giorni
di lezione che fa saltare davvero (nel periodo, nei giorni di lezione della
settimana, senza feste nazionali, una volta sola se due voci si sovrappongono) e li
divide per giorno della settimana. Il residuo dell'anno è la somma, giorno per
giorno, di *residuo di quel giorno × quante volte c'è davvero lezione*: con un
orario sbilanciato un lunedì di vacanza pesa più di un venerdì. Le settimane
equivalenti non servono più. Dai backup vecchi le voci tornano senza date.

## Residui: si parte dalle impostazioni e da un periodo

Il calcolo dipende dal calendario dell'anno e dalla struttura delle ore (intervalli,
mensa), che vanno decisi prima di scrivere l'orario: per questo *Impostazioni e
backup* è la prima scheda, e la pagina si apre lì finché l'orario è vuoto.

I residui di solito si contano dall'orario definitivo, che arriva qualche settimana
dopo l'inizio delle lezioni. Il periodo del conteggio (*Dal… Al…*) dice tra
quali date si contano i giorni feriali.

## Orario: FET calcola, la pagina traduce

Trovare un orario che rispetti tutti i vincoli è un problema di ricerca: non c'è
un metodo diretto, si procede per tentativi guidati, e la qualità viene da anni di
prove su scuole vere. FET, libero e gratuito, lo fa da circa vent'anni ed è
diffuso nelle scuole italiane; un motore scritto da noi sarebbe costato mesi e
avrebbe ceduto proprio nei casi difficili (spezzoni, giorni liberi, compresenze).
Il punto debole di FET è l'interfaccia, lontana dal linguaggio della scuola.

Per questo la pagina raccoglie i dati con le parole della scuola, controlla i
conti che non tornano e scrive il file `.fet`; il calcolo resta a FET, sul
computer di chi fa l'orario. FET non gira nel browser e non viene copiato nel
repository: è un programma separato. La traduzione sta tutta in `logica.js`, così
un cambiamento del formato si ripara in un punto solo.

Gli elementi del file sono quelli di FET 6, provati con `fet-cl` 6.8.5; le
versioni successive aprono i file delle precedenti. Si usano solo vincoli di base,
presenti da molte versioni.

## Orario: come si traduce

- Ogni classe è un *anno* di FET senza gruppi.
- Una cattedra in più classi diventa una lezione per classe; con *classi insieme*
  una lezione sola con più classi.
- Compresenza e Religione/Alternativa sono una lezione con due docenti: entrambi
  sono impegnati in quell'ora, con la stessa classe. È più semplice dei gruppi di
  FET e basta per questi casi.
- Le ore di una lezione si dividono in attività dello stesso gruppo. La divisione
  automatica guarda i giorni in cui i docenti ci sono davvero: con un giorno
  libero, 6 ore diventano 2+2+1+1 e non 2+1+1+1+1, che porterebbe per forza due
  lezioni nello stesso giorno (lo ha mostrato la prima prova con FET).
- Classi senza ore buche e ingresso alla prima ora: sempre, obbligatori.
- Giorno libero preciso: un giorno intero di indisponibilità. Giorno libero
  qualsiasi: «massimo giorni a settimana» = giorni di scuola − 1.

## Orario: il giorno libero solo con il sabato

Nelle medie la settimana è quasi sempre corta (cinque giorni) e i docenti non
hanno un giorno libero: proporlo confondeva. La scelta compare solo se la scuola
fa lezione sei giorni; con cinque la colonna sparisce e la logica ignora un giorno
libero eventualmente salvato prima (resta nei dati, e torna a valere se si
aggiunge il sabato). Chi manca un giorno intero per altri motivi (spezzone,
part-time) lo segna tra le indisponibilità, con un clic sul nome del giorno.
La prova con `fet-cl` gira su entrambe le settimane.

La scelta tra settimana corta e lunga è la prima della scheda *Scuola*, con due
sole possibilità: da lunedì a venerdì o da lunedì a sabato. Le caselle giorno per
giorno permettevano settimane che nessuna scuola fa, e la differenza che conta
(c'è o no il giorno libero) non si vedeva.

## Orario: il tempo prolungato si sceglie, i pomeriggi li chiude la pagina

Nella stessa scuola convivono classi a tempo normale (30 ore) e a tempo
prolungato (36), e il prolungato rientra solo alcuni pomeriggi, non sempre gli
stessi per tutte le classi. Segnare a mano i pomeriggi chiusi di ogni classe era
lungo e facile da sbagliare. Ora la scheda *Scuola* chiede se c'è il prolungato,
quante ore ha il pomeriggio e i giorni di rientro abituali; nella scheda *Classi*
ogni classe è a tempo normale o prolungato, e una classe a prolungato può avere
giorni suoi. Le classi che seguono i giorni della scuola li cambiano insieme a
lei; quelle con giorni propri li tengono.

Per FET la giornata è lunga quanto il mattino più il pomeriggio; i pomeriggi
senza rientro diventano ore in cui la classe non è disponibile, calcolate dalla
pagina e non salvate tra le chiusure a mano: se cambiano i rientri, cambiano da
sole.

La mensa invece è un'ora della griglia: la prima del pomeriggio, compresa nelle
ore del pomeriggio e nelle 36 della classe, perché serve un docente in
sorveglianza con la classe e quell'ora va nel suo orario. Si inserisce come una
cattedra con la materia «Mensa», un'ora per rientro; per FET ogni ora di mensa
può cominciare solo alla prima ora del pomeriggio di un giorno di rientro delle
sue classi (*ConstraintActivityPreferredStartingTimes*). Avere tante ore di mensa
quanti sono i rientri basta a occupare tutte quelle caselle, dato che una classe
non può stare in due lezioni nella stessa ora: per questo la pagina lo controlla
e dà errore se i conti non tornano. Spesso chi fa la mensa e in quale giorno è
già deciso: per questo una cattedra «Mensa» può avere i suoi giorni stabiliti, e
per FET quell'ora ha un solo orario d'inizio possibile; la pagina controlla che
sia un rientro, che il docente ci sia e che nello stesso giorno non ci siano due
mense per la stessa classe.

Non tutte le mense stanno nelle 18 ore di un docente: alcune si coprono dopo con
le ore residue da recuperare, e chi le farà non si sa quando si scrive l'orario.
Toglierle del tutto non funziona: quell'ora resterebbe libera e FET ci metterebbe
un'altra lezione. Per questo la cattedra «Mensa» può non avere docente: l'ora
resta della classe, alla prima ora del pomeriggio, ma non occupa nessun docente
e non è segnalata come dimenticanza. Solo la mensa può restare senza docente.

Chi non conta la mensa tra le ore toglie la
spunta e il pomeriggio comincia dopo, senza ora di mensa.

## Orario: le ore di servizio dei docenti

Prima le ore di un docente erano solo la somma delle sue cattedre: nessuno
diceva se dovevano essere 18 o 9. Ora ogni docente ha le sue ore di servizio
(18 di base, meno per gli spezzoni), e la pagina confronta le ore assegnate con
queste. Se ne mancano o ce ne sono di più è un avviso, non un errore: le ore che
mancano possono essere a disposizione o una mensa da coprire, quelle in più ore
eccedenti. Il conto serve a chi riempie le cattedre, per vedere subito chi è
completo; a FET non si passa, perché FET colloca le lezioni che riceve e il
numero di ore di servizio non gli aggiunge nulla.

## Orario: il ritorno da FET, in Excel

Gli orari che FET stampa sono pensati per chi usa FET: tante pagine HTML, in
parte in inglese, senza il tabellone che la scuola usa per le sostituzioni. Per
questo la scheda *Dopo FET* rilegge il risultato e prepara il tabellone dei
docenti e l'orario delle classi.

- **Quale file.** FET salva `…_data_and_timetable.fet`: contiene i dati e, per
  ogni attività, giorno, ora e aula assegnati (come «ora d'inizio preferita»). Il
  file basta da solo: non serve che i dati nella pagina siano ancora uguali a
  quelli mandati a FET, e non c'è rischio di abbinare un orario a dati cambiati.
- **Excel senza librerie.** Un `.xlsx` è un archivio zip di file XML: la pagina
  lo scrive da sola (`web/comune/xlsx.js`), senza compressione, che non serve per
  file di pochi kB. Così non si carica codice da altri siti e i dati restano nel
  browser. Il CSV sarebbe stato più semplice, ma perde bordi, intestazioni unite e
  righe bloccate, e in Excel in italiano spesso rovina accenti e separatori.
- **Verifica.** Nei test il risultato vero di fet-cl diventa un file Excel, che
  Python apre come zip e controlla casella per casella contro l'orario di FET; se
  c'è LibreOffice, si prova anche ad aprirlo lì.
- **Il risultato non si salva** nella pagina: è un file che si ha già, e tenerlo
  nel browser vorrebbe dire due copie dell'orario che possono divergere.

## Orario: solo gli spazi condivisi

In una media quasi tutte le lezioni si fanno nell'aula della classe: dare un'aula
a ogni lezione sarebbe lavoro inutile e renderebbe il calcolo più difficile. Si
scrivono solo gli spazi che più classi si contendono (palestra, laboratori), e si
sceglie lo spazio solo per le lezioni che li usano; le altre per FET non hanno
aula, e FET non se ne occupa.

Per FET un'aula ospita una lezione alla volta. Una palestra che ospita due classi
insieme diventa quindi due aule («Palestra (1)», «Palestra (2)») e la lezione può
andare in una qualunque delle due (*ConstraintActivityPreferredRooms*). Le ore in
cui uno spazio è chiuso diventano indisponibilità di ciascuna delle sue aule. Il
controllo prima dell'esportazione confronta le ore che usano lo spazio con quelle
che può ospitare; il verificatore dei test controlla che nessuna aula sia usata da
due lezioni insieme o quando è chiusa, e che ogni lezione stia in un'aula ammessa.

## Orario: quali regole possono essere «se possibile»

In FET ogni vincolo ha un peso (100 = obbligatorio). Provando con `fet-cl` è
risultato che indisponibilità dei docenti, massimo di giorni a settimana e
massimo di ore buche dei docenti sono accettati **solo** al 100%: con un peso più
basso FET rifiuta il file. Il massimo di ore al giorno è accettato, ma FET
avverte che con un peso più basso l'algoritmo non è affidabile. La pagina quindi
offre la scelta «se possibile / sempre» solo per le lezioni della stessa materia
in giorni diversi (95% di base, come propone FET); le altre regole si attivano o
si tolgono, ma quando sono attive sono obbligatorie. Meglio non offrire una scelta
che FET poi rifiuterebbe.

## Orario: controlli prima, verifica con FET nei test

I controlli della pagina cercano ciò che FET non potrebbe mai risolvere (più ore
di lezione che ore di scuola, un docente con più ore che disponibilità, una
divisione che non torna) e lo dicono in italiano, con il nome di chi è coinvolto.
Non garantiscono che un orario esista: quello lo scopre FET.

`tests/test_orario.py` genera il file della scuola d'esempio, lo fa calcolare a
`fet-cl` e controlla con un verificatore indipendente, scritto in Python, che
l'orario prodotto rispetti ogni vincolo obbligatorio del file. Così si verifica
che FET interpreti il file come intendiamo noi, e la prova si rifà in un attimo
quando esce una versione nuova di FET. Senza `fet-cl` la prova si salta: il
workflow dei test non installa nulla.

## Sostituzioni: le uscite didattiche

Un'uscita si descrive con classi, ore e accompagnatori, invece di segnare a mano
le classi fuori sede e gli accompagnatori tra gli assenti. Così lo strumento sa:

- quali lezioni non vanno coperte (quelle delle classi fuori);
- quali docenti si liberano: in quelle ore sono in servizio e senza classe, quindi
  sono i primi candidati, prima ancora di chi ha ore da recuperare. Non si scala
  loro niente e non contano per il massimo giornaliero, che serve a non caricare
  troppo chi lavora in più;
- quali ore degli accompagnatori coprire, solo nelle ore dell'uscita.

Il titolo «classe in uscita» si può spegnere nelle impostazioni, come gli altri.
La precedenza a chi ha la classe in uscita è un criterio dell'ordine come gli
altri, primo di base: si può spostare (es. dopo «ha ore da recuperare») o
spegnere, come deciso dal Collegio. Ai dati salvati prima di questa scelta
(versione 3) il criterio si aggiunge in cima una volta sola: se poi lo si toglie,
resta tolto.
I dati delle versioni precedenti, con il solo elenco delle classi fuori sede,
diventano un'uscita di un giorno intero senza accompagnatori.

## Sostituzioni: l'orario direttamente dal file di FET

Il tabellone Excel della scheda *Dopo FET* si potrebbe copiare e incollare
nell'importazione dell'orario, ma porta con sé titolo, legenda, la riga «Da
coprire» e le sigle delle aule, che finirebbero tra i docenti o nelle classi.
Si legge invece il file `…_data_and_timetable.fet`, con la stessa funzione della
mini app Orario (`web/orario/risultato.js`, importata da Sostituzioni): classi e
materie vi sono scritte senza ambiguità.

FET non distingue il sostegno dalla compresenza: per lui è un secondo docente
nella lezione. La regola «mai da solo, e sempre insieme al titolare di quella
materia» riconosce il sostegno senza confonderlo con Religione e Alternativa,
che sono sempre in coppia ma nessuno dei due è titolare dell'altro. È solo una
proposta: le spunte si cambiano prima di importare. Il sostegno resta escluso di
base perché il suo orario di solito si decide dopo FET.
