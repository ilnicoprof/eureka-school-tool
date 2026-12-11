"""Canali di notifica. Ogni canale si attiva da solo se trova i suoi secrets.

- Telegram: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID
- WhatsApp (tramite CallMeBot, gratuito, uso personale): WHATSAPP_PHONE + WHATSAPP_APIKEY

Si possono attivare entrambi: il messaggio parte su tutti i canali configurati.
"""

from __future__ import annotations

import json
import os
import urllib.parse
import urllib.request
from typing import Protocol


class ErroreInvio(RuntimeError):
    pass


class Canale(Protocol):
    nome: str

    def invia(self, testo: str) -> None: ...


class Telegram:
    nome = "Telegram"

    def __init__(self, token: str, chat_id: str):
        self._url = f"https://api.telegram.org/bot{token}/sendMessage"
        self._chat_id = chat_id

    def invia(self, testo: str) -> None:
        corpo = json.dumps(
            {
                "chat_id": self._chat_id,
                "text": testo,
                "disable_web_page_preview": True,
            }
        ).encode("utf-8")
        richiesta = urllib.request.Request(
            self._url, data=corpo, headers={"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(richiesta, timeout=30) as risposta:
                esito = json.load(risposta)
        except Exception as errore:  # noqa: BLE001
            # Non riportare l'URL: contiene il token.
            raise ErroreInvio(f"Telegram non raggiungibile: {type(errore).__name__}") from None
        if not esito.get("ok"):
            raise ErroreInvio(f"Telegram ha rifiutato il messaggio: {esito.get('description')}")


class WhatsAppCallMeBot:
    nome = "WhatsApp"

    def __init__(self, telefono: str, apikey: str):
        self._telefono = telefono
        self._apikey = apikey

    def invia(self, testo: str) -> None:
        query = urllib.parse.urlencode(
            {"phone": self._telefono, "text": testo, "apikey": self._apikey}
        )
        url = f"https://api.callmebot.com/whatsapp.php?{query}"
        try:
            with urllib.request.urlopen(url, timeout=60) as risposta:
                corpo = risposta.read().decode("utf-8", "replace")
        except Exception as errore:  # noqa: BLE001
            raise ErroreInvio(f"CallMeBot non raggiungibile: {type(errore).__name__}") from None
        # CallMeBot risponde 200 anche quando l'apikey è sbagliata: controllo il testo.
        if "APIKey is invalid" in corpo:
            raise ErroreInvio("CallMeBot ha rifiutato il messaggio (apikey o numero errati?)")


def canali_configurati(env: dict[str, str] | None = None) -> list[Canale]:
    env = dict(os.environ if env is None else env)
    canali: list[Canale] = []
    if env.get("TELEGRAM_BOT_TOKEN") and env.get("TELEGRAM_CHAT_ID"):
        canali.append(Telegram(env["TELEGRAM_BOT_TOKEN"], env["TELEGRAM_CHAT_ID"]))
    if env.get("WHATSAPP_PHONE") and env.get("WHATSAPP_APIKEY"):
        canali.append(WhatsAppCallMeBot(env["WHATSAPP_PHONE"], env["WHATSAPP_APIKEY"]))
    return canali
