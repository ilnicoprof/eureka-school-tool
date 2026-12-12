"""Controlla il feed delle circolari e notifica quelle nuove.

L'indirizzo si configura con la variabile CIRCOLARI_FEED_URL (su GitHub:
Settings → Secrets and variables → Actions → Variables). Si può indicare il feed
oppure la pagina delle circolari del sito: "/feed/" viene aggiunto da solo.
Per trovare l'indirizzo giusto: python -m eureka.circolari.trova_feed <sito>

Fuori dalla fascia oraria CIRCOLARI_FASCIA_ORARIA (ora italiana, predefinita
"7-20": dalle 7:00 alle 19:59) lo script non controlla e non invia: le esecuzioni
programmate di GitHub a volte partono con ore di ritardo, anche di notte.

Uso:
    python -m eureka.circolari                 # esecuzione normale (workflow)
    python -m eureka.circolari --ignora-orario # anche fuori fascia (lancio a mano)
    python -m eureka.circolari --dry-run       # mostra cosa invierebbe, non invia e non salva
    python -m eureka.circolari --feed file.xml # legge un feed da file locale (test)

Codici di uscita:
    0  tutto bene, oppure sito momentaneamente irraggiungibile (si riprova al giro dopo)
    1  feed illeggibile, nessun canale configurato o invio fallito
    2  indirizzo del feed non configurato
"""

from __future__ import annotations

import argparse
import os
import sys
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from eureka.comune import feed as feed_rss
from eureka.comune.notifiche import Canale, ErroreInvio, canali_configurati
from eureka.comune.stato import Stato

VARIABILE_FEED = "CIRCOLARI_FEED_URL"
VARIABILE_FASCIA = "CIRCOLARI_FASCIA_ORARIA"
FASCIA_PREDEFINITA = "7-20"
RADICE = Path(__file__).resolve().parents[2]
STATO = RADICE / "data" / "circolari" / "seen.json"
FUSO = ZoneInfo("Europe/Rome")


def leggi_fascia(testo: str) -> tuple[int, int]:
    """"7-20" -> (7, 20): dalle 7:00 alle 19:59. Solleva ValueError se non valida."""
    inizio, fine = (int(parte) for parte in testo.replace(" ", "").split("-"))
    if not (0 <= inizio < fine <= 24):
        raise ValueError(testo)
    return inizio, fine


def in_fascia(adesso: datetime, fascia: tuple[int, int]) -> bool:
    inizio, fine = fascia
    return inizio <= adesso.astimezone(FUSO).hour < fine


def componi_messaggio(voce: feed_rss.VoceFeed) -> str:
    righe = [f"📄 {voce.titolo}"]
    if voce.data is not None:
        righe.append(f"🗓 {voce.data.astimezone(FUSO):%d/%m/%Y %H:%M}")
    righe.append(f"🔗 {voce.link}")
    return "\n".join(righe)


def _e_url(sorgente: str) -> bool:
    return not Path(sorgente).exists()


def carica_feed(sorgente: str) -> bytes:
    if _e_url(sorgente):
        return feed_rss.scarica(feed_rss.normalizza_url(sorgente))
    return Path(sorgente).read_bytes()


def esegui(
    sorgente: str,
    percorso_stato: Path,
    canali: list[Canale],
    dry_run: bool = False,
    stampa=print,
) -> int:
    try:
        contenuto = carica_feed(sorgente)
    except urllib.error.HTTPError as errore:
        if errore.code in feed_rss.CODICI_DEFINITIVI:
            # Indirizzo sbagliato o pagina rimossa: non si risolve da solo.
            stampa(
                f"::error::Il sito ha risposto {errore.code} {errore.reason}: "
                f"controlla la variabile {VARIABILE_FEED}."
            )
            return 1
        # 403, 415, 429, 5xx...: spesso è un filtro anti-bot o un sito sovraccarico
        # che rifiuta per qualche minuto. Si riprova al prossimo giro senza allarmi.
        stampa(f"::warning::Il sito ha risposto {errore.code} {errore.reason}; riprovo al prossimo giro.")
        return 0
    except (urllib.error.URLError, TimeoutError, ConnectionError) as errore:
        # Sito giù o lento: capita. Non far fallire il workflow, si riprova tra pochi minuti.
        stampa(f"::warning::Feed non raggiungibile ({errore}); riprovo al prossimo giro.")
        return 0

    try:
        voci = feed_rss.leggi(contenuto)
    except ET.ParseError as errore:
        stampa(f"::error::Il feed non è XML valido ({errore}). Il sito ha cambiato qualcosa?")
        return 1

    if not voci:
        stampa("::warning::Il feed non contiene circolari; non tocco lo stato.")
        return 0

    chiave = feed_rss.normalizza_url(sorgente) if _e_url(sorgente) else None
    stato = Stato(percorso_stato, sorgente=chiave)
    if stato.sorgente_cambiata:
        stampa("Il feed configurato è cambiato: riparto da zero senza inviare l'arretrato.")

    if not stato.esisteva:
        for voce in reversed(voci):
            stato.aggiungi(voce.id)
        stampa(f"Primo avvio: {len(voci)} circolari registrate come già viste, nessun invio.")
        if not dry_run:
            stato.salva()
        return 0

    nuove = [v for v in reversed(voci) if v.id not in stato]  # dalla più vecchia
    if not nuove:
        stampa("Nessuna circolare nuova.")
        return 0

    stampa(f"Circolari nuove: {len(nuove)}")
    if dry_run:
        for voce in nuove:
            stampa("---\n" + componi_messaggio(voce))
        return 0

    if not canali:
        stampa("::error::Nessun canale configurato: imposta i secrets di Telegram o WhatsApp.")
        return 1

    esito = 0
    for voce in nuove:
        messaggio = componi_messaggio(voce)
        riusciti = 0
        for canale in canali:
            try:
                canale.invia(messaggio)
                riusciti += 1
            except ErroreInvio as errore:
                stampa(f"::error::{canale.nome}: {errore}")
                esito = 1
        if riusciti == 0:
            # Nessun canale ha funzionato: non la segno, verrà ritentata al prossimo giro.
            # Mi fermo qui per non inviare le successive fuori ordine.
            break
        # Se almeno un canale ha ricevuto la notifica la segno come vista,
        # per non duplicarla sui canali che funzionano.
        stato.aggiungi(voce.id)
        stampa(f"Inviata: {voce.titolo}")

    stato.salva()
    return esito


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--feed",
        default=os.environ.get(VARIABILE_FEED, "").strip(),
        help=f"URL o file del feed RSS (predefinito: variabile {VARIABILE_FEED})",
    )
    parser.add_argument("--stato", type=Path, default=STATO, help="file di stato")
    parser.add_argument("--dry-run", action="store_true", help="non invia e non salva")
    parser.add_argument(
        "--ignora-orario", action="store_true", help="controlla anche fuori fascia oraria"
    )
    args = parser.parse_args(argv)
    if not args.feed:
        print(
            f"::error::Indirizzo delle circolari non configurato. Imposta la variabile "
            f"{VARIABILE_FEED} (vedi docs/configurazione.md)."
        )
        return 2
    testo_fascia = os.environ.get(VARIABILE_FASCIA, "").strip() or FASCIA_PREDEFINITA
    try:
        fascia = leggi_fascia(testo_fascia)
    except ValueError:
        print(
            f"::error::{VARIABILE_FASCIA}={testo_fascia!r} non è valida: "
            f"scrivi due ore separate da un trattino, es. {FASCIA_PREDEFINITA}."
        )
        return 2
    adesso = datetime.now(FUSO)
    if not args.ignora_orario and not in_fascia(adesso, fascia):
        print(
            f"Sono le {adesso:%H:%M} in Italia, fuori dalla fascia {fascia[0]}-{fascia[1]}: "
            "nessun controllo. Le circolari arriveranno col primo controllo in fascia."
        )
        return 0
    return esegui(args.feed, args.stato, canali_configurati(), dry_run=args.dry_run)


if __name__ == "__main__":
    sys.exit(main())
