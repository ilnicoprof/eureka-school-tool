import contextlib
import io
import json
import os
import tempfile
import urllib.error
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

from eureka.circolari.__main__ import FUSO, componi_messaggio, esegui, in_fascia, leggi_fascia, main
from eureka.circolari.trova_feed import candidati, feed_dichiarati
from eureka.comune.feed import leggi, normalizza_url, scarica
from eureka.comune.notifiche import ErroreInvio, canali_configurati

FIXTURE = Path(__file__).parent / "fixtures" / "feed_circolari.xml"


class CanaleFinto:
    def __init__(self, nome="Finto", fallisce=False):
        self.nome = nome
        self.fallisce = fallisce
        self.inviati: list[str] = []

    def invia(self, testo):
        if self.fallisce:
            raise ErroreInvio("simulato")
        self.inviati.append(testo)


def scrivi_stato(percorso: Path, ids: list[str]) -> None:
    percorso.write_text(json.dumps({"ids": ids}), encoding="utf-8")


def silenzio(*_):
    pass


class TestFeed(unittest.TestCase):
    def test_lettura_feed_wordpress(self):
        voci = leggi(FIXTURE.read_bytes())
        self.assertEqual(len(voci), 3)
        self.assertEqual(voci[0].titolo, "Circolare n. 211 – Docenti")
        self.assertEqual(voci[0].id, "https://scuola.example.it/?post_type=circolare&p=5211")
        self.assertEqual(voci[0].link, "https://scuola.example.it/circolare/circolare-n-211-docenti/")

    def test_messaggio_con_ora_italiana(self):
        voce = leggi(FIXTURE.read_bytes())[0]
        testo = componi_messaggio(voce)
        self.assertIn("Circolare n. 211 – Docenti", testo)
        self.assertIn("10/12/2026 14:05", testo)  # 13:05 UTC = 14:05 a Roma in inverno
        self.assertIn(voce.link, testo)


class TestEsecuzione(unittest.TestCase):
    def setUp(self):
        self.cartella = tempfile.TemporaryDirectory()
        self.stato = Path(self.cartella.name) / "seen.json"
        self.voci = leggi(FIXTURE.read_bytes())

    def tearDown(self):
        self.cartella.cleanup()

    def test_primo_avvio_non_invia_niente(self):
        canale = CanaleFinto()
        esito = esegui(str(FIXTURE), self.stato, [canale], stampa=silenzio)
        self.assertEqual(esito, 0)
        self.assertEqual(canale.inviati, [])
        ids = json.loads(self.stato.read_text())["ids"]
        self.assertEqual(ids, [v.id for v in self.voci])  # più recente in testa

    def test_invia_solo_le_nuove_dalla_piu_vecchia(self):
        scrivi_stato(self.stato, [self.voci[2].id])
        canale = CanaleFinto()
        esito = esegui(str(FIXTURE), self.stato, [canale], stampa=silenzio)
        self.assertEqual(esito, 0)
        self.assertEqual(len(canale.inviati), 2)
        self.assertIn("n. 210", canale.inviati[0])
        self.assertIn("n. 211", canale.inviati[1])
        ids = json.loads(self.stato.read_text())["ids"]
        self.assertEqual(ids[0], self.voci[0].id)

    def test_nessuna_novita_non_riscrive_lo_stato(self):
        scrivi_stato(self.stato, [v.id for v in self.voci])
        prima = self.stato.read_text()
        canale = CanaleFinto()
        esegui(str(FIXTURE), self.stato, [canale], stampa=silenzio)
        self.assertEqual(canale.inviati, [])
        self.assertEqual(self.stato.read_text(), prima)

    def test_invio_fallito_non_segna_come_vista(self):
        scrivi_stato(self.stato, [self.voci[2].id, self.voci[1].id])
        esito = esegui(str(FIXTURE), self.stato, [CanaleFinto(fallisce=True)], stampa=silenzio)
        self.assertEqual(esito, 1)
        self.assertNotIn(self.voci[0].id, json.loads(self.stato.read_text())["ids"])

    def test_un_canale_su_due_basta_per_segnarla(self):
        scrivi_stato(self.stato, [self.voci[2].id, self.voci[1].id])
        buono, rotto = CanaleFinto(), CanaleFinto("Rotto", fallisce=True)
        esito = esegui(str(FIXTURE), self.stato, [buono, rotto], stampa=silenzio)
        self.assertEqual(esito, 1)  # il workflow segnala il problema...
        self.assertEqual(len(buono.inviati), 1)
        self.assertIn(self.voci[0].id, json.loads(self.stato.read_text())["ids"])  # ...ma niente doppioni

    def test_dry_run_non_salva(self):
        canale = CanaleFinto()
        esegui(str(FIXTURE), self.stato, [canale], dry_run=True, stampa=silenzio)
        self.assertFalse(self.stato.exists())

    def test_feed_non_xml_fallisce(self):
        finto = Path(self.cartella.name) / "pagina.html"
        finto.write_text("<html><body>Accesso negato</body>")
        esito = esegui(str(finto), self.stato, [CanaleFinto()], stampa=silenzio)
        self.assertEqual(esito, 1)

    def test_limite_dello_stato(self):
        scrivi_stato(self.stato, [f"vecchia-{i}" for i in range(200)])
        esegui(str(FIXTURE), self.stato, [CanaleFinto()], stampa=silenzio)
        ids = json.loads(self.stato.read_text())["ids"]
        self.assertEqual(len(ids), 200)
        self.assertEqual(ids[0], self.voci[0].id)


class TestCopiaDaAltraScuola(unittest.TestCase):
    """Chi copia il repository eredita lo stato di un'altra scuola: niente valanga."""

    def setUp(self):
        self.cartella = tempfile.TemporaryDirectory()
        self.stato = Path(self.cartella.name) / "seen.json"
        self.scarica = mock.patch(
            "eureka.comune.feed.scarica", return_value=FIXTURE.read_bytes()
        )
        self.scarica.start()

    def tearDown(self):
        self.scarica.stop()
        self.cartella.cleanup()

    def test_stato_di_un_altro_feed_viene_azzerato(self):
        self.stato.write_text(json.dumps({
            "sorgente": "https://altra.example.it/circolare/feed/",
            "ids": ["https://altra.example.it/?p=1"],
        }))
        canale = CanaleFinto()
        esito = esegui("https://scuola.example.it/circolare/", self.stato, [canale], stampa=silenzio)
        self.assertEqual(esito, 0)
        self.assertEqual(canale.inviati, [])
        dati = json.loads(self.stato.read_text())
        self.assertEqual(dati["sorgente"], "https://scuola.example.it/circolare/feed/")
        self.assertNotIn("https://altra.example.it/?p=1", dati["ids"])
        self.assertEqual(len(dati["ids"]), 3)

    def test_stesso_feed_scritto_diversamente_non_azzera(self):
        voci = leggi(FIXTURE.read_bytes())
        self.stato.write_text(json.dumps({
            "sorgente": "https://scuola.example.it/circolare/feed/",
            "ids": [voci[1].id, voci[2].id],
        }))
        canale = CanaleFinto()
        esegui("scuola.example.it/circolare", self.stato, [canale], stampa=silenzio)
        self.assertEqual(len(canale.inviati), 1)
        self.assertIn("n. 211", canale.inviati[0])


def errore_http(codice):
    return urllib.error.HTTPError("https://scuola.example.it/", codice, "simulato", {}, None)


class TestSitoCapriccioso(unittest.TestCase):
    """Filtri anti-bot che rifiutano ogni tanto (il primo avvio reale ha preso un 415)."""

    def setUp(self):
        self.cartella = tempfile.TemporaryDirectory()
        self.stato = Path(self.cartella.name) / "seen.json"
        mock.patch("eureka.comune.feed.time.sleep").start()
        self.addCleanup(mock.patch.stopall)

    def tearDown(self):
        self.cartella.cleanup()

    def _risposta(self, corpo):
        risposta = mock.MagicMock()
        risposta.__enter__.return_value.read.return_value = corpo
        return risposta

    def test_riprova_dopo_un_rifiuto(self):
        with mock.patch(
            "eureka.comune.feed.urllib.request.urlopen",
            side_effect=[errore_http(415), self._risposta(b"ok")],
        ) as urlopen:
            self.assertEqual(scarica("https://scuola.example.it/feed/"), b"ok")
        self.assertEqual(urlopen.call_count, 2)

    def test_404_non_riprova(self):
        with mock.patch(
            "eureka.comune.feed.urllib.request.urlopen", side_effect=errore_http(404)
        ) as urlopen, self.assertRaises(urllib.error.HTTPError):
            scarica("https://scuola.example.it/feed/")
        self.assertEqual(urlopen.call_count, 1)

    def test_rifiuto_persistente_e_solo_un_avviso(self):
        righe = []
        with mock.patch("eureka.comune.feed.urllib.request.urlopen", side_effect=errore_http(415)):
            esito = esegui("https://scuola.example.it/circolare/", self.stato, [CanaleFinto()], stampa=righe.append)
        self.assertEqual(esito, 0)
        self.assertTrue(righe[0].startswith("::warning::"))
        self.assertFalse(self.stato.exists())

    def test_indirizzo_sbagliato_e_un_errore(self):
        righe = []
        with mock.patch("eureka.comune.feed.urllib.request.urlopen", side_effect=errore_http(404)):
            esito = esegui("https://scuola.example.it/circolare/", self.stato, [CanaleFinto()], stampa=righe.append)
        self.assertEqual(esito, 1)
        self.assertIn("CIRCOLARI_FEED_URL", righe[0])


class TestFasciaOraria(unittest.TestCase):
    """GitHub ha fatto partire un controllo programmato alle 3:22 di notte."""

    def ora(self, testo):
        return datetime.fromisoformat(testo)

    def test_leggi_fascia(self):
        self.assertEqual(leggi_fascia("7-20"), (7, 20))
        self.assertEqual(leggi_fascia(" 6 - 22 "), (6, 22))
        for sbagliata in ("20-7", "7", "sette-venti", "7-25"):
            with self.subTest(sbagliata=sbagliata), self.assertRaises(ValueError):
                leggi_fascia(sbagliata)

    def test_ora_italiana_anche_se_github_usa_utc(self):
        fascia = (7, 20)
        self.assertFalse(in_fascia(self.ora("2026-12-12T02:22:00+00:00"), fascia))  # 3:22 in Italia
        self.assertFalse(in_fascia(self.ora("2026-12-12T05:30:00+00:00"), fascia))  # 6:30
        self.assertTrue(in_fascia(self.ora("2026-12-12T06:07:00+00:00"), fascia))   # 7:07
        self.assertTrue(in_fascia(self.ora("2026-12-12T18:59:00+00:00"), fascia))   # 19:59
        self.assertFalse(in_fascia(self.ora("2026-12-12T19:00:00+00:00"), fascia))  # 20:00
        self.assertTrue(in_fascia(self.ora("2026-07-01T17:07:00+00:00"), fascia))   # 19:07 ora legale

    def _main_alle(self, testo_ora, *argomenti, fascia=""):
        adesso = self.ora(testo_ora).astimezone(FUSO)
        finto = mock.MagicMock(wraps=datetime)
        finto.now.return_value = adesso
        ambiente = {"CIRCOLARI_FEED_URL": "https://scuola.example.it/circolare/",
                    "CIRCOLARI_FASCIA_ORARIA": fascia}
        with mock.patch.dict(os.environ, ambiente), \
             mock.patch("eureka.circolari.__main__.datetime", finto), \
             mock.patch("eureka.circolari.__main__.esegui", return_value=0) as esegui_finto, \
             contextlib.redirect_stdout(io.StringIO()) as uscita:
            esito = main(list(argomenti))
        return esito, esegui_finto.called, uscita.getvalue()

    def test_di_notte_non_controlla(self):
        esito, controllato, uscita = self._main_alle("2026-12-12T02:22:00+00:00")
        self.assertEqual(esito, 0)
        self.assertFalse(controllato)
        self.assertIn("fuori dalla fascia", uscita)

    def test_di_giorno_controlla(self):
        self.assertTrue(self._main_alle("2026-12-12T09:07:00+00:00")[1])

    def test_lanciato_a_mano_controlla_sempre(self):
        self.assertTrue(self._main_alle("2026-12-12T02:22:00+00:00", "--ignora-orario")[1])

    def test_fascia_personalizzata(self):
        self.assertTrue(self._main_alle("2026-12-12T20:30:00+00:00", fascia="7-22")[1])  # 21:30

    def test_fascia_scritta_male(self):
        esito, controllato, uscita = self._main_alle("2026-12-12T09:07:00+00:00", fascia="sera")
        self.assertEqual(esito, 2)
        self.assertFalse(controllato)


class TestConfigurazione(unittest.TestCase):
    def test_normalizza_url(self):
        casi = {
            "https://scuola.example.it/circolare/": "https://scuola.example.it/circolare/feed/",
            "https://scuola.example.it/circolare": "https://scuola.example.it/circolare/feed/",
            "scuola.example.it/circolari": "https://scuola.example.it/circolari/feed/",
            "https://scuola.example.it/circolare/feed": "https://scuola.example.it/circolare/feed",
            "https://scuola.example.it/circolare/feed/": "https://scuola.example.it/circolare/feed/",
            "https://scuola.example.it/?feed=rss2": "https://scuola.example.it/?feed=rss2",
            "https://scuola.example.it/": "https://scuola.example.it/feed/",
        }
        for ingresso, atteso in casi.items():
            with self.subTest(ingresso=ingresso):
                self.assertEqual(normalizza_url(ingresso), atteso)

    def test_senza_indirizzo_configurato(self):
        with mock.patch.dict(os.environ, {"CIRCOLARI_FEED_URL": ""}), \
             contextlib.redirect_stdout(io.StringIO()) as uscita:
            self.assertEqual(main([]), 2)
        self.assertIn("CIRCOLARI_FEED_URL", uscita.getvalue())

    def test_feed_dichiarati_nella_home(self):
        html = """<head>
          <link rel="alternate" type="application/rss+xml" title="Feed" href="https://scuola.example.it/feed/" />
          <link rel='alternate' type='application/rss+xml' href='/circolare/feed/'>
          <link rel="stylesheet" href="/stile.css">
        </head>"""
        self.assertEqual(
            feed_dichiarati(html, "https://scuola.example.it/"),
            ["https://scuola.example.it/feed/", "https://scuola.example.it/circolare/feed/"],
        )

    def test_candidati_da_pagina_specifica(self):
        self.assertEqual(
            candidati("https://scuola.example.it/circolare/"),
            ["https://scuola.example.it/circolare/feed/"],
        )

    def test_candidati_dalla_home(self):
        with mock.patch("eureka.comune.feed.scarica", side_effect=OSError("offline")):
            elenco = candidati("scuola.example.it")
        self.assertEqual(elenco[0], "https://scuola.example.it/circolare/feed/")
        self.assertIn("https://scuola.example.it/category/circolari/feed/", elenco)
        self.assertEqual(len(elenco), len(set(elenco)))


class TestCanali(unittest.TestCase):
    def test_canali_attivati_dai_secrets(self):
        self.assertEqual(canali_configurati({}), [])
        nomi = [c.nome for c in canali_configurati({
            "TELEGRAM_BOT_TOKEN": "x", "TELEGRAM_CHAT_ID": "1",
            "WHATSAPP_PHONE": "+39000", "WHATSAPP_APIKEY": "k",
        })]
        self.assertEqual(nomi, ["Telegram", "WhatsApp"])


if __name__ == "__main__":
    unittest.main()
