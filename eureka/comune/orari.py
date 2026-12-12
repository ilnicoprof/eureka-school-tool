"""Calendario settimanale delle ore in cui una mini app può lavorare.

Si scrive in italiano, una regola per gruppo di giorni, separate da ";":

    "lun-ven 7-21; sab-dom 12,20"

- giorni: lun mar mer gio ven sab dom, singoli, a intervallo ("lun-ven") o elenco ("sab,dom");
- ore (ora italiana, 0-23): singole, a intervallo con estremi compresi ("7-21" = dalle 7
  alle 21) o elenco ("12,20"). Un'ora vale per tutti i suoi 60 minuti: "21" copre 21:00-21:59.

I giorni non nominati sono esclusi.
"""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

FUSO = ZoneInfo("Europe/Rome")
GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"]  # indice = datetime.weekday()

Calendario = dict[int, frozenset[int]]  # giorno della settimana -> ore ammesse


def _elenco(testo: str, valori_validi: range | list[str], nome: str) -> list[int]:
    """"1-3,5" -> [1, 2, 3, 5]; per i giorni lavora sugli indici dei nomi."""
    risultato: list[int] = []
    for pezzo in testo.split(","):
        pezzo = pezzo.strip()
        if not pezzo:
            raise ValueError(f"{nome} mancanti")
        estremi = [e.strip() for e in pezzo.split("-")]
        if len(estremi) > 2:
            raise ValueError(f"{nome} non validi: {pezzo!r}")
        if isinstance(valori_validi, list):
            if any(e not in valori_validi for e in estremi):
                raise ValueError(f"giorno sconosciuto in {pezzo!r} (usa lun mar mer gio ven sab dom)")
            numeri = [valori_validi.index(e) for e in estremi]
        else:
            if not all(e.isdigit() for e in estremi):
                raise ValueError(f"ora non valida: {pezzo!r}")
            numeri = [int(e) for e in estremi]
            if any(n not in valori_validi for n in numeri):
                raise ValueError(f"ora fuori da 0-23: {pezzo!r}")
        inizio, fine = numeri[0], numeri[-1]
        if fine < inizio:
            raise ValueError(f"intervallo al contrario: {pezzo!r}")
        risultato.extend(range(inizio, fine + 1))
    return risultato


def leggi_calendario(testo: str) -> Calendario:
    """Solleva ValueError con un messaggio comprensibile se il testo non è valido."""
    calendario: dict[int, set[int]] = {}
    regole = [r.strip() for r in testo.lower().split(";") if r.strip()]
    if not regole:
        raise ValueError("calendario vuoto")
    for regola in regole:
        parti = regola.split()
        if len(parti) != 2:
            raise ValueError(f"regola non valida: {regola!r} (es. 'lun-ven 7-21')")
        giorni = _elenco(parti[0], GIORNI, "giorni")
        ore = _elenco(parti[1], range(24), "ore")
        for giorno in giorni:
            calendario.setdefault(giorno, set()).update(ore)
    return {giorno: frozenset(ore) for giorno, ore in calendario.items()}


def ammesso(adesso: datetime, calendario: Calendario) -> bool:
    locale = adesso.astimezone(FUSO)
    return locale.hour in calendario.get(locale.weekday(), frozenset())


def descrivi(calendario: Calendario) -> str:
    """Testo leggibile, es. "lun-ven 7-21; sab-dom 12,20"."""
    def compatta(numeri: list[int], nomi: list[str] | None = None) -> str:
        nome = (lambda n: nomi[n]) if nomi else str
        gruppi: list[list[int]] = []
        for n in numeri:
            if gruppi and n == gruppi[-1][-1] + 1:
                gruppi[-1].append(n)
            else:
                gruppi.append([n])
        return ",".join(
            nome(g[0]) if len(g) == 1 else f"{nome(g[0])}-{nome(g[-1])}" for g in gruppi
        )

    per_ore: dict[frozenset[int], list[int]] = {}
    for giorno in sorted(calendario):
        per_ore.setdefault(calendario[giorno], []).append(giorno)
    return "; ".join(
        f"{compatta(giorni, GIORNI)} {compatta(sorted(ore))}" for ore, giorni in per_ore.items()
    )
