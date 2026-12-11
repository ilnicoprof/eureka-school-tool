"""Stato persistente: l'elenco degli identificativi già gestiti.

Il file vive nel repository e viene ricommittato dal workflow solo quando cambia.
Il repository è pubblico: qui dentro finiscono solo identificativi (URL pubblici),
mai contenuti.
"""

from __future__ import annotations

import json
from pathlib import Path

LIMITE_PREDEFINITO = 200


class Stato:
    def __init__(
        self,
        percorso: Path,
        limite: int = LIMITE_PREDEFINITO,
        sorgente: str | None = None,
    ):
        """`sorgente` identifica da dove vengono gli elementi (es. l'URL del feed).

        Se il file è stato scritto per una sorgente diversa (una copia del repository
        presa da un'altra scuola, o un indirizzo cambiato) viene ignorato e si riparte
        come al primo avvio, invece di scambiare tutto per novità.
        """
        self.percorso = Path(percorso)
        self.limite = limite
        self.sorgente = sorgente
        self.esisteva = self.percorso.exists()
        self.sorgente_cambiata = False
        self._ids: list[str] = []
        self._sorgente_salvata: str | None = None
        if self.esisteva:
            dati = json.loads(self.percorso.read_text(encoding="utf-8"))
            self._sorgente_salvata = dati.get("sorgente")
            if sorgente and self._sorgente_salvata and self._sorgente_salvata != sorgente:
                self.esisteva = False
                self.sorgente_cambiata = True
            else:
                self._ids = list(dati.get("ids", []))
        self._iniziali = list(self._ids)

    def __contains__(self, identificativo: str) -> bool:
        return identificativo in self._ids

    def aggiungi(self, identificativo: str) -> None:
        if identificativo not in self._ids:
            self._ids.insert(0, identificativo)  # più recente in testa
            del self._ids[self.limite :]

    @property
    def modificato(self) -> bool:
        return (
            not self.esisteva
            or self._ids != self._iniziali
            or (self.sorgente is not None and self.sorgente != self._sorgente_salvata)
        )

    def salva(self) -> bool:
        """Scrive il file solo se qualcosa è cambiato. Restituisce True se ha scritto."""
        if not self.modificato:
            return False
        self.percorso.parent.mkdir(parents=True, exist_ok=True)
        dati: dict = {"ids": self._ids}
        if self.sorgente:
            dati = {"sorgente": self.sorgente, **dati}
        testo = json.dumps(dati, ensure_ascii=False, indent=2)
        self.percorso.write_text(testo + "\n", encoding="utf-8")
        self.esisteva = True
        self._sorgente_salvata = self.sorgente
        self._iniziali = list(self._ids)
        return True
