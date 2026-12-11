# Configurazione

Tutto si configura dalle impostazioni del repository su GitHub, senza toccare il codice:
**Settings → Secrets and variables → Actions**.

- **Variables**: informazioni non riservate, come l'indirizzo del sito.
- **Secrets**: chiavi e password. Non vanno mai scritte nel codice né incollate in chat.

## 1. Il sito della scuola

La mini app Circolari legge il feed RSS della sezione circolari del sito
(i siti scolastici WordPress lo hanno quasi sempre).

**Trovare l'indirizzo.** Vai su **Actions → Configura - trova il feed delle circolari →
Run workflow** e inserisci il sito della scuola, per esempio
`https://www.miascuola.edu.it`. Il riepilogo dell'esecuzione elenca i feed trovati
con le ultime tre voci di ciascuno: scegli quello che contiene le circolari.

Se non trova nulla, apri sul sito la pagina che elenca le circolari, copia
l'indirizzo dalla barra del browser (es. `https://www.miascuola.edu.it/circolare/`)
e rilancia la ricerca con quello.

**Salvarlo.** In **Variables → New repository variable** crea:

- nome: `CIRCOLARI_FEED_URL`
- valore: il feed trovato, oppure direttamente la pagina delle circolari
  (`/feed/` viene aggiunto in automatico)

Finché questa variabile manca, le esecuzioni programmate vengono saltate senza errori.

## 2. I canali di notifica

Lo script invia su **tutti** i canali di cui trova i secrets. Basta configurarne uno.
I secrets si creano in **Secrets → New repository secret**.

### WhatsApp (tramite CallMeBot)

WhatsApp non offre un modo gratuito e semplice per far scrivere un bot a sé stessi.
Le strade sono due:

| | CallMeBot | WhatsApp Business Cloud API (Meta) |
|---|---|---|
| Costo | gratuito (uso personale) | conversazioni avviate dall'azienda a pagamento |
| Configurazione | 2 minuti | account Meta Business, numero dedicato, modelli di messaggio approvati |
| Affidabilità | servizio di un privato, a volte lento o fermo | ufficiale |
| Mittente | il numero di CallMeBot | un numero tuo |

Per un uso personale CallMeBot è la scelta sensata, ed è quella già implementata.

1. Salva in rubrica il numero di CallMeBot indicato sulla pagina ufficiale
   (callmebot.com → WhatsApp API: il numero ogni tanto cambia, prendilo da lì).
2. Mandagli su WhatsApp il messaggio `I allow callmebot to send me messages`.
3. Ti risponde con la tua **apikey**.
4. Crea i secrets:
   - `WHATSAPP_PHONE`: il tuo numero con prefisso internazionale, es. `+39333...`
   - `WHATSAPP_APIKEY`: la apikey ricevuta

Limite: CallMeBot invia solo al numero che lo ha attivato. Per avvisare anche dei
colleghi ognuno dovrebbe fare la propria attivazione, oppure meglio usare Telegram.

### Telegram

1. Su Telegram apri **@BotFather**, scrivi `/newbot`, scegli un nome che **non**
   sembri un canale ufficiale della scuola (i nomi dei bot sono pubblici e
   ricercabili). Ottieni il **token**.
2. Scrivi un messaggio qualsiasi al bot appena creato.
3. Apri nel browser `https://api.telegram.org/bot<TOKEN>/getUpdates` e cerca
   `"chat":{"id": ...}`: quel numero è l'id della chat.
4. Crea i secrets `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`.

Telegram ha un vantaggio se un giorno servirà avvisare più persone: basta creare
un canale, aggiungere il bot come amministratore e usare l'id del canale.

## 3. Primo avvio

1. Repository **pubblico** (minuti di Actions illimitati).
2. Se hai fatto un fork, apri la scheda **Actions** e abilita i workflow:
   sui fork GitHub li tiene spenti finché non lo chiedi.
3. In **Settings → Actions → General → Workflow permissions** verifica che sia
   consentita la scrittura (il workflow la chiede comunque esplicitamente).
4. Vai su **Actions → Circolari → Run workflow**.
   - La prima esecuzione registra le circolari già pubblicate senza inviare nulla
     e committa `data/circolari/seen.json`.
   - Da quel momento arrivano solo le nuove.
5. Per provare l'invio: modifica `seen.json` togliendo la prima riga dell'elenco,
   committa e rilancia il workflow. Dovrebbe arrivare l'ultima circolare.

## 4. Se qualcosa non va

- **Errore 404**: l'indirizzo in `CIRCOLARI_FEED_URL` è sbagliato. Rilancia
  *Configura - trova il feed delle circolari*.
- **Avvisi gialli con 403, 415, 429 o 5xx**: il sito ha rifiutato la richiesta per un
  momento; il bot riprova da solo. Se l'avviso compare in **tutte** le esecuzioni per
  ore, probabilmente il firewall del sito blocca i server di GitHub: va chiesto a chi
  gestisce il sito di consentire l'accesso al feed.
- **Workflow sospeso dopo 60 giorni**: succede solo se il repo non riceve
  commit per 60 giorni. Lo stato viene ricommittato a ogni nuova circolare,
  quindi durante l'anno scolastico non accade; d'estate sì. A settembre basta
  riattivarlo da **Actions → Circolari → Enable workflow**.
