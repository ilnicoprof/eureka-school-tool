"""Lancia i test JavaScript della pagina dei residui.

La logica sta in web/residui/logica.js perché gira nel browser; i suoi test
usano il test runner di Node. Questo file li aggancia a `python -m unittest`, così
un solo comando prova tutto il progetto. Senza Node il test viene saltato.
"""

import shutil
import subprocess
import unittest
from pathlib import Path

CARTELLA = Path(__file__).parent / "residui"


@unittest.skipUnless(shutil.which("node"), "Node non installato")
class TestResidui(unittest.TestCase):
    def test_logica(self):
        file = sorted(str(p) for p in CARTELLA.glob("*.test.mjs"))
        self.assertTrue(file, "nessun test trovato")
        esito = subprocess.run(
            ["node", "--test", *file],
            capture_output=True, text=True, timeout=120,
        )
        self.assertEqual(esito.returncode, 0, esito.stdout + esito.stderr)


if __name__ == "__main__":
    unittest.main()
