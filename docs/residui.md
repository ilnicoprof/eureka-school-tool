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

1. **Il mio orario**: in ogni ora in cui sei in servizio scrivi la classe, oppure `D`
   se sei a disposizione. Conta ogni casella piena. Nella colonna *min* c'è quanto
   dura ciascuna ora (di partenza 55): se nella tua scuola la 1ª dura 60 e l'ultima
   50, cambiale lì. L'ultima colonna mostra il residuo di ogni ora. Con *+ un'ora*
   si aggiungono le ore del pomeriggio.
2. **Anno scolastico**: come contare l'anno.
   - *Un numero di settimane* (di partenza 33): residuo settimanale × settimane.
   - *Il calendario vero*: primo e ultimo giorno di lezione, più vacanze e chiusure,
     una per riga, per esempio

     ```
     23/12 - 6/1 vacanze di Natale
     7/12 santo patrono
     dal 15/2 al 16/2 Carnevale
     ```

     L'anno si può omettere (da settembre a dicembre è quello di inizio). Le feste
     nazionali, Pasquetta compresa, si tolgono da sole. La pagina conta quanti
     lunedì, martedì, … di lezione ci sono davvero e moltiplica ciascuno per il
     residuo di quel giorno.

   Sotto c'è *Il conto, passo per passo*: ogni giorno, il suo residuo, quante volte
   si ripete e il totale.
3. **Recuperi fatti**: ogni volta che recuperi (una supplenza, un'uscita
   didattica…) registri data e minuti (`55`, `1h`, `1:30`). Il saldo in alto scende,
   e il registro mostra quanto restava dopo ogni recupero. Non scrivere nomi di
   alunni nella descrizione.
4. **Stampa il prospetto**: un foglio con orario, calcolo, recuperi e spazio per la
   firma, da consegnare in segreteria se la scuola lo chiede. Il nome che compare si
   imposta in *Impostazioni e backup*.

In alto ci sono sempre quattro numeri: residuo a settimana, nell'anno, già
recuperato, da recuperare (anche espresso in ore da 55 minuti, cioè quante
supplenze servono).

## Pubblicare la pagina

Come per le sostituzioni (vedi [sostituzioni.md](sostituzioni.md#pubblicare-la-pagina)):
l'indirizzo sarà `https://<utente>.github.io/<repository>/residui/`. In locale:

```bash
python -m http.server --directory web 8000
```

e poi `http://localhost:8000/residui/`.

## In arrivo

- Orari diversi per giorno (per esempio un sabato con ore più corte).
- Passaggio del saldo alla pagina delle sostituzioni, per chi le organizza.
