# Residui

Pagina web per il singolo docente. Se nella tua scuola le ore di lezione durano
55 minuti invece di 60, per ogni ora di servizio restano 5 minuti da restituire.
Inserendo il tuo orario la pagina calcola quanti minuti si accumulano in una
settimana e nell'anno, e quanti ne restano dopo i recuperi già fatti.

Il conto è un aiuto: fanno fede le delibere della tua scuola (quante settimane si
contano, quali attività valgono come recupero).

## Dove sono i dati

Orario e recuperi restano **nel browser del computer o del telefono** su cui si usa
la pagina: non vengono inviati a nessun server. Per ritrovarli altrove,
*Impostazioni e backup → Esporta backup* e poi *Importa backup* sull'altro dispositivo.

## Come si usa

1. **Impostazioni e backup** (la prima scheda, da cui si parte): i giorni della
   settimana, le ore al giorno, gli intervalli e, in *Anno scolastico*, i dati
   dell'anno, che cambiano ogni anno e si prendono dal calendario scolastico della regione e dalle delibere del
   Consiglio d'istituto.

   Il **periodo del conteggio** (*Dal… Al…*) dice da quando a quando si contano i
   residui: di solito dal giorno in cui parte l'orario definitivo, che non è il primo
   giorno di scuola, fino all'ultimo giorno di lezione. Ci sono tre modi di contare:
   - *Giorni di scuola dell'anno* (di partenza): i giorni di lezione previsti, poi i
     giorni di sospensione voce per voce (santo patrono, ponti, elezioni…: le voci si
     rinominano, si tolgono, se ne aggiungono). La pagina fa
     *previsti − sospensioni = giorni effettivi* e li divide per i giorni di lezione
     della settimana: 169 giorni con la settimana corta sono 33,8 settimane.
     Se hai indicato il periodo, *Contali dalle date* scrive i giorni di lezione tra
     le due date, tolte domeniche, sabati con la settimana corta e feste nazionali;
     vacanze e chiusure del periodo si tolgono poi tra le sospensioni.
   - *Un numero di settimane*, se la scuola ha deliberato un numero fisso (es. 33).
   - *Calendario giorno per giorno*: le date del periodo, più le vacanze
     una per riga (`23/12 - 6/1 vacanze di Natale`, `7/12 santo patrono`). Le feste
     nazionali, Pasquetta compresa, si tolgono da sole, e si contano i lunedì,
     martedì, … veri.

   A settembre, *Inizia un nuovo anno scolastico*: l'orario resta, recuperi e giorni
   dell'anno si azzerano (prima conviene esportare un backup).
2. **Il mio orario**: in ogni ora in cui sei in servizio scrivi la classe, oppure `D`
   se sei a disposizione. Conta ogni casella piena. Nella colonna *min* c'è quanto
   dura ciascuna ora (di partenza 55): se nella tua scuola la 1ª dura 60 e l'ultima
   50, cambiale lì. L'ultima colonna mostra il residuo di ogni ora.
   Di partenza ci sono 9 ore, come nelle sostituzioni: le sei del mattino, la
   **mensa** (7ª: si scrive la classe con cui ci si va) e la **8ª e 9ª** del
   pomeriggio del tempo prolungato. Nei giorni senza rientro restano vuote e non
   contano. Se la mensa dura 60 minuti basta scriverlo nella sua colonna *min* e non
   lascia residuo.
   Dopo la 2ª e dopo la 4ª ora ci sono le righe del **1° e 2° intervallo**: lì si
   scrive la classe o il luogo che si sorveglia. L'intervallo è fuori dai 55 minuti,
   quindi ogni sorveglianza è servizio in più e **toglie dal residuo** la durata
   dell'intervallo (di partenza 10 minuti, si cambia nella sua colonna *min*). Per
   esempio 18 ore × 5 min − 2 intervalli × 10 min = 1 h 10 min a settimana.
   Ora della mensa (0 = nessuna) e ore al giorno si cambiano nelle
   impostazioni, come le ore dopo cui c'è l'intervallo (`2, 4`); chi aveva già salvato un
   orario da 6 ore o senza intervalli se li ritrova aggiunti, vuoti.
3. **Il conto**: ogni passaggio, dai giorni effettivi alle settimane, fino alla
   tabella con il residuo di ogni giorno, quante volte si ripete e il totale.
4. **Recuperi fatti**: ogni volta che recuperi (una supplenza, un'uscita
   didattica…) registri data e minuti (`55`, `1h`, `1:30`). Il saldo in alto scende,
   e il registro mostra quanto restava dopo ogni recupero. Non scrivere nomi di
   alunni nella descrizione.
5. **Stampa il prospetto**: un foglio con orario, calcolo, recuperi e spazio per la
   firma, da consegnare in segreteria se la scuola lo chiede. Il nome che compare si
   imposta in *Impostazioni e backup*.

In alto ci sono sempre quattro numeri: residuo a settimana, nell'anno, già
recuperato, da recuperare (anche espresso in ore da 55 minuti, cioè quante
supplenze servono).

## Tutta la scuola

Per chi coordina (vicepresidenza, ufficio personale): la scheda **Tutta la scuola**
calcola i residui di tutti i docenti in una volta.

1. Si prepara l'orario con **lo stesso modello delle Sostituzioni**: una riga per
   docente, una colonna per ogni ora (`Docente · Lun 1 · … · Lun 7 (mensa) · Lun 8 ·
   Lun 9 · Mar 1 · … · Ven 9`). Un orario già preparato per le Sostituzioni va bene
   così. Le colonne `Lun intervallo 1`, `Lun intervallo 2`… sono le sorveglianze e
   contano come nell'orario personale.
   *Scarica il modello* dà un file CSV già intestato da aprire in Excel.
2. Si copia la tabella da Excel e la si incolla nella casella, oppure si carica il
   file CSV (i file .xlsx vanno prima salvati come CSV). Sotto compare quanti docenti
   sono stati trovati; *Carica l'orario* li sostituisce a quelli di prima.
3. La tabella mostra per ogni docente ore e residuo a settimana, il totale dell'anno
   e quante ore da 55 minuti sono. Valgono le impostazioni della pagina: durata delle
   ore, mensa, giorni dell'anno.

Da lì si può stampare, scaricare la tabella in CSV, oppure **Scarica per
Sostituzioni**: un file con le ore da recuperare nell'anno di ciascuno, da importare
nella pagina delle sostituzioni (*Docenti e orario → Importa da Excel o da file →
Ore da recuperare*). Con *usa come mio orario* si copia l'orario di un docente nella
scheda Il mio orario.

I nomi e gli orari dei colleghi restano nel browser e nel file di backup, che
quindi non va pubblicato. Nei nomi bastano le iniziali.

## Pubblicare la pagina

Come per le sostituzioni (vedi [sostituzioni.md](sostituzioni.md#pubblicare-la-pagina)):
l'indirizzo sarà `https://<utente>.github.io/<repository>/residui/`. In locale:

```bash
python -m http.server --directory web 8000
```

e poi `http://localhost:8000/residui/`.

## In arrivo

- Orari diversi per giorno (per esempio un sabato con ore più corte).
- Lettura diretta dei file .xlsx.
