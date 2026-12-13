# Eureka! School Tool

Una raccolta di mini app per semplificare la vita di chi lavora a scuola.
Girano gratis su GitHub Actions o come pagine web su GitHub Pages: nessun server da
tenere acceso, niente da installare.

Il progetto non è legato a nessun istituto: ogni scuola (o ogni docente) fa la
propria copia e la configura con l'indirizzo del proprio sito.

## Le mini app

| Mini app | Cosa fa | Stato |
|---|---|---|
| **Circolari** | avvisa su Telegram e/o WhatsApp quando il sito pubblica una nuova circolare (feriali ogni ora 7-21, weekend alle 12 e alle 20) | pronta |
| **Sostituzioni** | pagina web che propone i sostituti a partire da orario, ore da recuperare e assenti; i dati restano nel browser ([guida](docs/sostituzioni.md)) | pronta (inserimento a mano; import da Excel in arrivo) |
| **Residui** | pagina web per il singolo docente: dall'orario e dalla durata delle ore (es. 55 minuti) calcola i minuti da recuperare nella settimana e nell'anno, e tiene il conto dei recuperi; dall'orario di tutta la scuola, i residui di ogni docente ([guida](docs/residui.md)) | pronta |
| **Eureka! Orario** *(works with FET)* | pagina web per chi fa l'orario: classi, docenti, cattedre, indisponibilità, compresenze, palestre e laboratori condivisi e regole scritte con le parole della scuola; controlla i conti e prepara il file per [FET](https://lalescu.ro/liviu/fet/), che calcola l'orario; poi rilegge il risultato e crea il tabellone dei docenti e l'orario delle classi in Excel ([guida](docs/orario.md)) | pronta (andata e ritorno con FET) |
| **Calendario** | bot Telegram che ricorda gli impegni da Google Calendar e avvisa delle modifiche ([progetto](docs/prossime-mini-app.md)) | in progettazione |
| **Prenotazioni** | bot Telegram per prenotare laboratori, aule e carrelli ([progetto](docs/prossime-mini-app.md)) | in progettazione |

## Iniziare in 5 passi

1. **Fai la tua copia**: pulsante *Use this template* (o *Fork*) in alto. Tienila **pubblica**:
   così i minuti di GitHub Actions sono illimitati.
2. **Trova il feed delle circolari**: *Actions → Configura - trova il feed delle circolari →
   Run workflow*, inserisci l'indirizzo del sito della scuola. Nel riepilogo compaiono
   i feed trovati con le ultime voci.
3. **Salva l'indirizzo**: *Settings → Secrets and variables → Actions → Variables →
   New repository variable*, nome `CIRCOLARI_FEED_URL`, valore il feed scelto.
4. **Collega WhatsApp e/o Telegram**: chiavi nei *Secrets*, istruzioni in
   [docs/configurazione.md](docs/configurazione.md).
5. **Primo avvio**: *Actions → Circolari → Run workflow*. Registra le circolari già
   pubblicate senza inviarle; da lì in poi arrivano solo le nuove.

## Struttura

```
eureka/
  comune/            pezzi condivisi da tutte le mini app
    feed.py          scarica e legge un feed RSS (solo libreria standard)
    stato.py         memoria tra un'esecuzione e l'altra, salvata in data/
    notifiche.py     canali Telegram e WhatsApp, attivati dai secrets
  circolari/
    __main__.py      python -m eureka.circolari
    trova_feed.py    python -m eureka.circolari.trova_feed <sito>
web/                 mini app che girano nel browser (pubblicate con GitHub Pages)
  sostituzioni/
    index.html       la pagina
    logica.js        algoritmo di scelta, senza interfaccia (testato con Node)
    app.js           interfaccia, salvataggio nel browser, backup
  residui/           stessa struttura: index.html, logica.js, app.js, stile.css
  orario/            stessa struttura; logica.js scrive il file .fet per FET,
                     risultato.js rilegge l'orario calcolato e prepara il tabellone
  comune/eureka.css  stile comune delle pagine (sulla falsariga di Eureka! Lab)
  comune/orario.js   lettura degli orari incollati da Excel, comune a Sostituzioni e Residui
  comune/xlsx.js     scrittura di file Excel (.xlsx) nel browser, senza librerie
  comune/font/       caratteri usati dalle pagine (licenza OFL)
data/<mini app>/     stato di ogni mini app (ricommittato dal workflow)
tests/               test con dati d'esempio
docs/                configurazione e scelte di progetto
.github/workflows/   un workflow per mini app, più configurazione e test
```

## Configurazione in sintesi

| Nome | Tipo | Serve a |
|---|---|---|
| `CIRCOLARI_FEED_URL` | Variable | feed (o pagina) delle circolari del sito |
| `CIRCOLARI_ORARI` | Variable (facoltativa) | giorni e ore dei controlli, ora italiana; predefinita `lun-ven 7-21; sab-dom 12,20` |
| `WHATSAPP_PHONE`, `WHATSAPP_APIKEY` | Secret | notifiche WhatsApp via CallMeBot |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Secret | notifiche Telegram |

L'indirizzo del sito è una *Variable* e non sta nel codice: così la stessa base
funziona per qualunque scuola senza modifiche.

## Per chi sviluppa

```bash
python -m unittest -v
CIRCOLARI_FEED_URL=https://www.miascuola.edu.it/circolare/ python -m eureka.circolari --dry-run
python -m eureka.circolari.trova_feed https://www.miascuola.edu.it
python -m http.server --directory web 8000   # poi http://localhost:8000/sostituzioni/
```

Serve Python 3.11 o successivo, senza dipendenze esterne. Per i test delle pagine
web (sostituzioni, residui, orario) serve anche Node (18 o successivo); senza, vengono saltati.
La prova dell'orario con FET vero richiede `fet-cl` (su Ubuntu: `sudo apt install fet`); senza, viene saltata.

Per aggiungere una mini app:

1. crea `eureka/<nome>/__main__.py`, riusando `eureka.comune`;
2. se deve ricordare qualcosa tra un'esecuzione e l'altra, usa `data/<nome>/`;
3. tutto ciò che cambia da scuola a scuola va in una *Variable*, non nel codice;
4. aggiungi i test in `tests/test_<nome>.py` e, se gira in automatico,
   `.github/workflows/<nome>.yml` sul modello di `circolari.yml`.

Le ragioni delle scelte tecniche sono in [docs/decisioni.md](docs/decisioni.md).

## Riservatezza

Il repository è pubblico. Qui **non** finiscono token o password (vanno nei Secrets),
contenuti delle circolari, dati di alunni o colleghi. Una mini app che tratti nomi
o orari di persone deve tenere quei dati fuori dal repository: le sostituzioni, per
esempio, li salvano solo nel browser di chi le usa e nel suo file di backup.

Eureka! School Tool è uno strumento indipendente, non un servizio ufficiale degli
istituti che lo usano.
