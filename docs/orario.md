# Eureka! Orario — *works with FET*

Pagina web per chi prepara l'orario della scuola. Non calcola l'orario da sola:
raccoglie i dati con le parole della scuola (classi, docenti, cattedre,
indisponibilità, compresenze), controlla che i conti tornino e prepara il file per
[FET](https://lalescu.ro/liviu/fet/), il programma libero e gratuito che calcola
l'orario. Perché questa divisione dei compiti: vedi [decisioni](decisioni.md#orario-fet-calcola-la-pagina-traduce).

## Dove sono i dati

Tutto resta **nel browser** su cui si usa la pagina: non viene inviato a nessun
server. Per passare il lavoro a un collega o su un altro computer:
*Scuola → Scarica il backup*, poi *Riprendi un backup* dall'altra parte.

## Come si usa

Al primo avvio la pagina si apre su **Che cos'è**, una presentazione breve: a cosa
serve, come funziona in tre passi (tu scrivi, la pagina controlla, FET calcola),
che cosa sa gestire e che cosa serve. Poi le schede numerate, in ordine.

1. **Scuola**: per prima cosa la settimana, **corta** (da lunedì a venerdì, come
   in quasi tutte le medie) o **lunga** (anche il sabato); con la settimana corta
   non esiste il giorno libero dei docenti, e la pagina non lo propone. Poi le ore
   del mattino e il **tempo scuola**: *solo tempo normale* oppure *anche tempo
   prolungato*. Con il prolungato si indicano le ore del pomeriggio, i giorni di
   rientro abituali e se la prima ora del pomeriggio è la **mensa** (di base sì):
   in quel caso la mensa è un'ora come le altre, compresa nelle ore del pomeriggio
   e nelle 36 della classe, con un docente in sorveglianza.
2. **Classi**: si scrivono o si incollano (una per riga); se la scuola ha il
   prolungato, si può spuntare *a tempo prolungato* prima di aggiungerle. Per ogni
   classe si sceglie **tempo normale** o **tempo prolungato**: le classi a
   prolungato hanno i giorni di rientro della scuola, che si possono cambiare classe
   per classe con i bottoncini dei giorni. I pomeriggi senza rientro li chiude la
   pagina (—): una classe a tempo normale fa 30 ore, una a prolungato 36, senza
   segnare nulla. Nelle *ore di scuola* si segnano con ✕ solo le altre ore senza
   lezione, per esempio un'uscita anticipata. Accanto, il
   conto *ore assegnate / ore di scuola*: verde se tornano, giallo se ne mancano,
   rosso se sono troppe.
3. **Docenti**: come le classi. Per ognuno:
   - **ore di servizio**: 18 per la cattedra intera, meno per uno spezzone (per
     esempio 9). Si possono scrivere già quando si aggiungono i docenti (il campo
     vale per tutti i nomi incollati insieme) e cambiare nella tabella. Accanto,
     le ore già assegnate nelle cattedre: verde se ci arrivano, giallo se ne
     mancano, rosso se sono di più. Lo stesso conto compare nel menu dei docenti
     della scheda *Cattedre* («M. R. · 12/18 ore»). Lasciando il campo vuoto, il
     conto non si fa;
   - **disponibilità**: le ore in cui non può fare lezione (✕), per esempio uno
     spezzone che il giovedì insegna in un'altra scuola, o un part-time che il
     venerdì non c'è. Un clic sul nome del giorno chiude o riapre tutto il giorno;
   - **giorno libero**, solo se la scuola fa lezione anche il sabato: *uno
     qualsiasi* (lo sceglie FET, quello che rende l'orario migliore) oppure un
     giorno preciso (quel giorno il docente non c'è).
4. **Spazi**: solo quelli che più classi si contendono (palestra, laboratori, aula
   di informatica o di musica); le lezioni nell'aula della classe non hanno bisogno
   di nulla. Per ogni spazio:
   - **quante classi insieme**: una palestra con due metà, o con due docenti di
     Scienze motorie in contemporanea, ne ospita 2;
   - **quando è aperto**: le ore in cui non si può usare (✕), per esempio una
     palestra comunale prenotata da un'altra scuola.

   Accanto, il conto *ore che lo usano / ore che può ospitare*.
5. **Cattedre**: docente, materia, ore a settimana, classi e, se ci sono spazi,
   **dove** (di base l'aula della classe). Lo spazio di ogni lezione si può
   cambiare anche nella tabella delle lezioni. Scegliendo più
   classi si creano più lezioni uguali, una per classe («Matematica, 6 ore, 1A 2A
   3A» sono tre lezioni da 6 ore). In *Compresenza o classi insieme*:
   - **insieme a un altro docente**: sostegno in compresenza, oppure Religione con
     Alternativa (i due docenti sono impegnati nella stessa ora, con la stessa
     classe);
   - **classi insieme**: le classi scelte fanno una sola lezione nella stessa ora
     (classi aperte, laboratori, gruppi).

   Con la mensa, per ogni classe a prolungato si aggiunge la materia **Mensa**
   con il docente che sorveglia, un'ora per ogni rientro (due rientri, due ore).
   Se a sorvegliare sono docenti diversi nei vari giorni, si aggiunge una cattedra
   «Mensa» da un'ora per ciascuno. FET la mette sempre alla prima ora del
   pomeriggio di un giorno di rientro; le ore contano tra quelle del docente.
   Se le mense sono già stabilite, nella tabella delle lezioni, al posto della
   divisione, si sceglie il giorno di ciascuna (per esempio A. V. il lunedì, L. B.
   il mercoledì): FET la lascia lì. Senza giorno, lo sceglie FET tra i rientri.
   Una mensa che non rientra nelle 18 ore di nessuno, e che si darà dopo a chi
   ha ore residue da recuperare, si aggiunge con il docente **nessuno: mensa da
   coprire**: nell'orario la classe ha la mensa, ma senza docente (in tabella,
   «da coprire»). Anche questa può avere il suo giorno stabilito.

   La **divisione** dice come spezzare le ore nella settimana: «2+2+1+1» sono due
   lezioni da due ore e due da un'ora; «2» per Arte è un blocco unico di due ore.
   Se resta vuota vale quella proposta in grigio: una lezione al giorno finché
   bastano i giorni in cui il docente c'è, poi lezioni più lunghe (6 ore in 5
   giorni → 2+1+1+1+1; per uno spezzone presente 2 giorni → 3+3).
6. **Regole** per tutto l'orario: massimo di ore buche e di ore al giorno per i
   docenti, lezioni della stessa materia in giorni diversi. Le classi non hanno
   mai ore buche ed entrano sempre alla prima ora.
7. **Esporta per FET**: l'elenco dei problemi da sistemare (il file non si scarica
   finché ce ne sono) e di quelli da guardare, poi il pulsante per scaricare il
   file `.fet`.
8. **Dopo FET**: si carica il risultato di FET e si scarica il tabellone in Excel
   (vedi sotto).

## Con FET

1. Scarica FET dal sito ufficiale: c'è per Windows, Mac e Linux, non serve
   installarlo.
2. *File → Apri* e scegli il file scaricato dalla pagina.
3. *Orari → Genera* e poi *Avvia*.
4. FET salva i risultati nella cartella *Documenti/fet-results*, in una cartella
   con il nome del file. Ci sono anche gli orari in HTML di FET, ma per la scuola
   conviene il passo successivo.

## Dopo FET: il tabellone in Excel

Nella scheda **8 · Dopo FET** si carica il file dei risultati che finisce con
**`_data_and_timetable.fet`**. La pagina mostra il **tabellone dei docenti**: una
riga per docente, una colonna per ogni ora della settimana, la classe in ogni
casella. In fondo a ogni riga le ore di lezione e le ore buche; in giallo la
mensa, in arancione la riga *Da coprire* con le ore senza docente (la mensa da
assegnare). Nelle caselle:

- `3A P`: la sigla dello spazio condiviso (qui P = Palestra), spiegata nella legenda;
- `3A (c)`: con un altro docente nella stessa ora (compresenza, sostegno,
  Religione con Alternativa);
- `1A+2A`: classi insieme.

Il pulsante **Scarica** crea un file Excel (`.xlsx`, si apre anche con LibreOffice
e Fogli Google) con due fogli:

- **Docenti**: il tabellone, con la prima colonna e le intestazioni bloccate e i
  giorni separati da un bordo più marcato; si stampa in orizzontale;
- **Classi**: l'orario di ogni classe (materia, docente, spazio), una classe per
  pagina, pronto da appendere.

Il risultato si legge nel browser e non si salva: per rivederlo basta caricarlo
di nuovo. Il tabellone usa i dati scritti nel file mandato a FET, quindi va bene
anche se nel frattempo la pagina è cambiata.

Se FET non trova un orario, dice quale vincolo non riesce a rispettare: di solito
si allenta una regola (un'ora buca in più) o una disponibilità.

Se si modifica qualcosa nella pagina, si scarica di nuovo il file: FET non vede le
modifiche da solo. Le modifiche fatte direttamente in FET, invece, non tornano
nella pagina.

## Cosa non fa (ancora)

- Non passa ancora l'orario calcolato a Sostituzioni e Residui.
- Non permette di ritoccare l'orario a mano (scambiare due ore): si fa in FET o
  nel file Excel.
- Non importa le cattedre da un foglio di calcolo: si inseriscono dal modulo.
