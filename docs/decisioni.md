# Scelte di progetto

Perché Eureka! School Tool è fatto così. Utile a chi vuole modificarlo o aggiungere
una mini app.

## Perché un bot e non un lettore RSS già pronto

I bot gratuiti già pronti controllano i feed ogni diverse ore (uno dei più diffusi,
gratis, ogni 12). Le circolari riguardano spesso il giorno dopo: serve un controllo
ogni pochi minuti, e un bot proprio lo fa gratis.

## Ogni quanto controllare

Ogni ora, dalle 7 alle 18 (ora solare; con l'ora legale 8-19, perché GitHub usa
sempre l'orario UTC). Un controllo ogni 5 minuti farebbe 288 esecuzioni al giorno
quasi tutte a vuoto; ogni ora la circolare arriva in media dopo mezz'ora, che per
l'uso scolastico basta. Le circolari pubblicate la sera arrivano con il primo
controllo del mattino, comunque prima dell'ingresso.
Per cambiare orari basta modificare la riga `cron` in `.github/workflows/circolari.yml`.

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
