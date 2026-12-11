"""Aiuta a trovare l'indirizzo del feed delle circolari di una scuola.

Uso:
    python -m eureka.circolari.trova_feed https://www.miascuola.edu.it
    python -m eureka.circolari.trova_feed https://www.miascuola.edu.it/circolare/

Con l'indirizzo della home prova i percorsi più comuni dei siti scolastici
WordPress e i feed dichiarati nella pagina; con l'indirizzo della pagina delle
circolari prova direttamente quella. Per ogni feed funzionante mostra le ultime
voci, così si capisce a colpo d'occhio se è quello giusto.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET

from eureka.comune import feed as feed_rss

# Percorsi usati più spesso dai temi per scuole (es. "Design Scuole Italia").
PERCORSI_COMUNI = [
    "circolare",
    "circolari",
    "category/circolari",
    "comunicazioni",
    "category/comunicazioni",
    "avvisi",
    "category/avvisi",
    "",  # feed generale del sito, come ultima spiaggia
]

_LINK_RSS = re.compile(r"<link\b[^>]*>", re.IGNORECASE)
_ATTR = re.compile(r'(\w+)\s*=\s*["\']([^"\']*)["\']')


def feed_dichiarati(html: str, base: str) -> list[str]:
    """Feed RSS annunciati nell'<head> della pagina (<link rel="alternate" ...>)."""
    trovati = []
    for tag in _LINK_RSS.findall(html):
        attributi = {k.lower(): v for k, v in _ATTR.findall(tag)}
        if attributi.get("type", "").lower() == "application/rss+xml" and attributi.get("href"):
            trovati.append(urllib.parse.urljoin(base, attributi["href"]))
    return trovati


def candidati(indirizzo: str) -> list[str]:
    indirizzo = indirizzo.strip()
    if not indirizzo.startswith(("http://", "https://")):
        indirizzo = "https://" + indirizzo
    parti = urllib.parse.urlsplit(indirizzo)
    if parti.path.strip("/"):
        return [feed_rss.normalizza_url(indirizzo)]
    radice = f"{parti.scheme}://{parti.netloc}"
    elenco = [feed_rss.normalizza_url(f"{radice}/{p}") for p in PERCORSI_COMUNI]
    try:
        html = feed_rss.scarica(radice + "/", tentativi=1).decode("utf-8", "replace")
        # I feed con "circolar" nel nome vanno in testa, gli altri in coda.
        dichiarati = feed_dichiarati(html, radice + "/")
        dichiarati.sort(key=lambda u: "circolar" not in u.lower())
        elenco = dichiarati + elenco
    except Exception:  # noqa: BLE001 - la home può non rispondere: si provano i percorsi
        pass
    unici: dict[str, str] = {}
    for url in elenco:
        unici.setdefault(url.rstrip("/"), url)
    return list(unici.values())


def prova(url: str) -> tuple[list[feed_rss.VoceFeed] | None, str]:
    try:
        voci = feed_rss.leggi(feed_rss.scarica(url, tentativi=1))
    except ET.ParseError:
        return None, "non è un feed RSS"
    except Exception as errore:  # noqa: BLE001
        return None, f"{type(errore).__name__}: {errore}"
    if not voci:
        return None, "feed vuoto"
    return voci, f"{len(voci)} voci"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("sito", help="home del sito o pagina delle circolari")
    args = parser.parse_args(argv)

    righe = ["## Ricerca del feed delle circolari", ""]
    funzionanti = []
    for url in candidati(args.sito):
        voci, esito = prova(url)
        if voci is None:
            righe.append(f"- ✗ `{url}` — {esito}")
            continue
        funzionanti.append(url)
        righe.append(f"- ✓ `{url}` — {esito}. Ultime:")
        righe.extend(f"    - {v.titolo}" for v in voci[:3])

    righe.append("")
    if funzionanti:
        righe.append(
            "Scegli il feed le cui voci sono **circolari** (non notizie generiche) e "
            "copialo nella variabile `CIRCOLARI_FEED_URL`."
        )
    else:
        righe.append(
            "Nessun feed trovato. Apri sul sito la pagina che elenca le circolari, "
            "copiane l'indirizzo e rilancia la ricerca con quello."
        )

    testo = "\n".join(righe)
    print(testo)
    riepilogo = os.environ.get("GITHUB_STEP_SUMMARY")
    if riepilogo:
        with open(riepilogo, "a", encoding="utf-8") as f:
            f.write(testo + "\n")
    return 0 if funzionanti else 1


if __name__ == "__main__":
    sys.exit(main())
