# Eureka! School Tool

Una raccolta di mini app per semplificare la vita di chi lavora a scuola.
Girano gratis su GitHub Actions: nessun server da tenere acceso, niente da installare.

Il progetto non è legato a nessun istituto: ogni scuola (o ogni docente) fa la
propria copia e la configura con l'indirizzo del proprio sito.

## Le mini app

| Mini app | Cosa fa | Stato |
|---|---|---|
| **Circolari** | avvisa su Telegram e/o WhatsApp quando il sito pubblica una nuova circolare (controllo ogni ora, 7-18) | pronta |
| **Sostituzioni** | — | in progettazione |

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
data/<mini app>/     stato di ogni mini app (ricommittato dal workflow)
tests/               test con dati d'esempio
docs/                configurazione e scelte di progetto
.github/workflows/   un workflow per mini app, più configurazione e test
```

## Configurazione in sintesi

| Nome | Tipo | Serve a |
|---|---|---|
| `CIRCOLARI_FEED_URL` | Variable | feed (o pagina) delle circolari del sito |
| `WHATSAPP_PHONE`, `WHATSAPP_APIKEY` | Secret | notifiche WhatsApp via CallMeBot |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Secret | notifiche Telegram |

L'indirizzo del sito è una *Variable* e non sta nel codice: così la stessa base
funziona per qualunque scuola senza modifiche.

## Per chi sviluppa

```bash
python -m unittest -v
CIRCOLARI_FEED_URL=https://www.miascuola.edu.it/circolare/ python -m eureka.circolari --dry-run
python -m eureka.circolari.trova_feed https://www.miascuola.edu.it
```

Serve Python 3.11 o successivo, senza dipendenze esterne.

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
o orari di persone deve tenere quei dati fuori dal repository.

Eureka! School Tool è uno strumento indipendente, non un servizio ufficiale degli
istituti che lo usano.
