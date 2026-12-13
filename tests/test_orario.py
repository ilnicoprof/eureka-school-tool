"""Test della pagina dell'orario.

1. La logica (web/orario/logica.js) si prova con il test runner di Node, come
   per le altre pagine. Senza Node il test viene saltato.
2. La prova con FET: si genera il file .fet della scuola d'esempio, lo si fa
   calcolare a fet-cl (la versione di FET da riga di comando) e si controlla,
   vincolo per vincolo, che l'orario prodotto rispetti ciò che il file chiede.
   Così si verifica che FET interpreti il file come intendiamo noi.
   Senza fet-cl (su Ubuntu: `apt install fet`) il test viene saltato.
3. Il ritorno da FET: dal risultato di fet-cl la pagina crea il file Excel del
   tabellone; qui lo si apre come archivio zip e si controlla che ogni lezione
   sia nella casella giusta. Se c'è LibreOffice, si prova anche ad aprirlo lì.
"""

import shutil
import subprocess
import tempfile
import unittest
import re
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path

RADICE = Path(__file__).parent.parent
CARTELLA = Path(__file__).parent / "orario"

# La scuola d'esempio (settimana corta) e una variante con il sabato: 6 giorni
# da 5 ore, un docente con il giorno libero qualsiasi e uno con il mercoledì libero.
GENERA = """
import { datiEsempio, generaFet } from "./web/orario/logica.js";
const dati = datiEsempio();
if (process.argv[1] === "sabato") {
  dati.impostazioni.giorni = ["lun", "mar", "mer", "gio", "ven", "sab"];
  dati.impostazioni.ore = 5;
  dati.docenti.find((d) => d.nome === "M. R.").giornoLibero = "uno";
  dati.docenti.find((d) => d.nome === "G. C.").giornoLibero = "mer";
  dati.docenti.find((d) => d.nome === "C. N.").chiuse.push("sab-1", "sab-2", "sab-3", "sab-4", "sab-5");
  dati.spazi[0].posti = 2;
}
if (process.argv[1] === "prolungato") {
  // 3A a tempo prolungato: rientri lunedì e mercoledì, 3 ore di pomeriggio (la prima
  // è la mensa, con A. V. in sorveglianza), 36 ore.
  Object.assign(dati.impostazioni, { prolungato: true, orePomeriggio: 3, giorniRientro: ["lun", "mer"] });
  const terza = dati.classi.find((c) => c.nome === "3A");
  terza.prolungato = true;
  terza.rientri = ["lun", "mer"];
  dati.lezioni.push(
    { materia: "Laboratorio scientifico", docenti: ["A. V."], classi: ["3A"], ore: 2, divisione: "2", spazio: "" },
    { materia: "Laboratorio di italiano", docenti: ["L. B."], classi: ["3A"], ore: 2, divisione: "2", spazio: "" },
    // La mensa del lunedì è già stabilita (A. V.); quella del mercoledì resta da
    // coprire, senza docente: si assegnerà dopo con le ore residue.
    { materia: "Mensa", docenti: ["A. V."], classi: ["3A"], ore: 1, divisione: "", spazio: "", giorni: ["lun"] },
    { materia: "Mensa", docenti: [], classi: ["3A"], ore: 1, divisione: "", spazio: "" },
  );
}
process.stdout.write(generaFet(dati));
"""


@unittest.skipUnless(shutil.which("node"), "Node non installato")
class TestLogicaOrario(unittest.TestCase):
    def test_logica(self):
        file = sorted(str(p) for p in CARTELLA.glob("*.test.mjs"))
        self.assertTrue(file, "nessun test trovato")
        esito = subprocess.run(
            ["node", "--test", *file],
            capture_output=True, text=True, timeout=120,
        )
        self.assertEqual(esito.returncode, 0, esito.stdout + esito.stderr)

# Dal risultato completo di FET al file Excel, con il modulo della pagina.
EXCEL = """
import { readFileSync, writeFileSync } from "node:fs";
import { leggiRisultato, creaExcel } from "./web/orario/risultato.js";
writeFileSync(process.argv[2], creaExcel(leggiRisultato(readFileSync(process.argv[1], "utf8"))));
"""

NS = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def celle_excel(zip_, parte):
    """Il testo delle celle di un foglio: {"B4": "1A", ...}."""
    radice = ET.fromstring(zip_.read(parte))
    celle = {}
    for c in radice.iter(f"{{{NS['x']}}}c"):
        t = c.find("x:is/x:t", NS)
        v = c.find("x:v", NS)
        celle[c.get("r")] = t.text if t is not None else (v.text if v is not None else "")
    return celle


def lettera(n):
    s = ""
    n += 1
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def controlla_excel(testo_fet, testo_risultato, percorso):
    """Il tabellone deve avere, per ogni docente e ogni ora di lezione, la classe giusta."""
    errori = []
    with zipfile.ZipFile(percorso) as z:
        if z.testzip() is not None:
            return ["l'archivio Excel è rovinato"]
        for nome in z.namelist():
            ET.fromstring(z.read(nome))  # ogni parte è XML ben formato
        celle = celle_excel(z, "xl/worksheets/sheet1.xml")
        classi_foglio = " ".join((celle_excel(z, "xl/worksheets/sheet2.xml") or {}).values())
    giorni, ore, attivita, _ = leggi_fet(testo_fet)
    riga_di = {v: int(re.sub(r"\D", "", k)) for k, v in celle.items() if k.startswith("A") and v}
    posto = {a.findtext("Id"): (a.findtext("Day"), a.findtext("Hour"))
             for a in ET.fromstring(testo_risultato).findall("Activity")}
    for id_, a in attivita.items():
        giorno, ora = posto[id_]
        for k in range(a["durata"]):
            col = lettera(1 + giorni.index(giorno) * len(ore) + ore.index(ora) + k)
            for d in a["docenti"] or ["Da coprire"]:
                testo = celle.get(f"{col}{riga_di.get(d)}", "")
                if not all(c in testo for c in a["classi"]):
                    errori.append(f"Excel: {d} {giorno} {ore[ore.index(ora) + k]} dovrebbe avere {a['classi']}, c'è {testo!r}")
        for c in a["classi"]:
            if f"Classe {c}" not in classi_foglio:
                errori.append(f"Excel: manca l'orario della classe {c}")
    return errori


def leggi_fet(testo):
    """I dati e i vincoli del file .fet che interessano al controllo."""
    radice = ET.fromstring(testo)
    giorni = [d.findtext("Name") for d in radice.find("Days_List").findall("Day")]
    ore = [h.findtext("Name") for h in radice.find("Hours_List").findall("Hour")]
    attivita = {}
    for a in radice.find("Activities_List").findall("Activity"):
        attivita[a.findtext("Id")] = {
            "docenti": [t.text for t in a.findall("Teacher")],
            "classi": [s.text for s in a.findall("Students")],
            "durata": int(a.findtext("Duration")),
        }
    vincoli = list(radice.find("Time_Constraints_List")) + list(radice.find("Space_Constraints_List"))
    return giorni, ore, attivita, vincoli


def caselle_chiuse(vincolo):
    return {(t.findtext("Day"), t.findtext("Hour")) for t in vincolo.findall("Not_Available_Time")}


def controlla_orario(testo_fet, testo_risultato):
    """Restituisce l'elenco delle violazioni dei vincoli obbligatori (vuoto = tutto bene)."""
    giorni, ore, attivita, vincoli = leggi_fet(testo_fet)
    posto = {}
    aula_di = {}
    for a in ET.fromstring(testo_risultato).findall("Activity"):
        posto[a.findtext("Id")] = (a.findtext("Day"), a.findtext("Hour"))
        aula_di[a.findtext("Id")] = a.findtext("Room") or ""
    errori = []
    mancanti = set(attivita) - set(posto)
    if mancanti:
        errori.append(f"attività non collocate: {sorted(mancanti)}")

    # Le caselle occupate da ciascun docente e da ciascuna classe.
    docenti = defaultdict(list)
    classi = defaultdict(list)
    aule = defaultdict(list)
    for id_, a in attivita.items():
        if id_ not in posto:
            continue
        giorno, ora = posto[id_]
        inizio = ore.index(ora)
        if inizio + a["durata"] > len(ore):
            errori.append(f"attività {id_} va oltre l'ultima ora")
        for k in range(a["durata"]):
            casella = (giorno, ore[min(inizio + k, len(ore) - 1)])
            for d in a["docenti"]:
                docenti[d].append(casella)
            for c in a["classi"]:
                classi[c].append(casella)
            if aula_di.get(id_):
                aule[aula_di[id_]].append(casella)

    for chi, tabella in (("docente", docenti), ("classe", classi), ("aula", aule)):
        for nome, caselle in tabella.items():
            doppie = {c for c in caselle if caselle.count(c) > 1}
            if doppie:
                errori.append(f"{chi} {nome} in due posti insieme: {sorted(doppie)}")

    def ore_del_giorno(caselle, giorno):
        return sorted(ore.index(o) for g, o in set(caselle) if g == giorno)

    def buche(posizioni):
        return (posizioni[-1] - posizioni[0] + 1 - len(posizioni)) if posizioni else 0

    for v in vincoli:
        if v.findtext("Weight_Percentage") != "100" or v.findtext("Active") != "true":
            continue
        tipo = v.tag
        if tipo == "ConstraintTeacherNotAvailableTimes":
            nome = v.findtext("Teacher")
            urti = set(docenti[nome]) & caselle_chiuse(v)
            if urti:
                errori.append(f"{nome} ha lezione quando non è disponibile: {sorted(urti)}")
        elif tipo == "ConstraintStudentsSetNotAvailableTimes":
            nome = v.findtext("Students")
            urti = set(classi[nome]) & caselle_chiuse(v)
            if urti:
                errori.append(f"la classe {nome} ha lezione in ore chiuse: {sorted(urti)}")
        elif tipo == "ConstraintStudentsMaxGapsPerWeek":
            massimo = int(v.findtext("Max_Gaps"))
            for nome, caselle in classi.items():
                totale = sum(buche(ore_del_giorno(caselle, g)) for g in giorni)
                if totale > massimo:
                    errori.append(f"la classe {nome} ha {totale} ore buche")
        elif tipo == "ConstraintStudentsEarlyMaxBeginningsAtSecondHour":
            for nome, caselle in classi.items():
                for g in giorni:
                    pos = ore_del_giorno(caselle, g)
                    if pos and pos[0] != 0:
                        errori.append(f"la classe {nome} entra dopo la prima ora di {g}")
        elif tipo == "ConstraintTeacherMaxDaysPerWeek":
            nome = v.findtext("Teacher_Name")
            usati = {g for g, _ in docenti[nome]}
            if len(usati) > int(v.findtext("Max_Days_Per_Week")):
                errori.append(f"{nome} lavora {len(usati)} giorni")
        elif tipo == "ConstraintTeachersMaxGapsPerWeek":
            massimo = int(v.findtext("Max_Gaps"))
            for nome, caselle in docenti.items():
                totale = sum(buche(ore_del_giorno(caselle, g)) for g in giorni)
                if totale > massimo:
                    errori.append(f"{nome} ha {totale} ore buche")
        elif tipo == "ConstraintTeachersMaxHoursDaily":
            massimo = int(v.findtext("Maximum_Hours_Daily"))
            for nome, caselle in docenti.items():
                for g in giorni:
                    if len(ore_del_giorno(caselle, g)) > massimo:
                        errori.append(f"{nome} ha più di {massimo} ore {g}")
        elif tipo == "ConstraintRoomNotAvailableTimes":
            nome = v.findtext("Room")
            urti = set(aule[nome]) & caselle_chiuse(v)
            if urti:
                errori.append(f"l'aula {nome} è usata quando è chiusa: {sorted(urti)}")
        elif tipo == "ConstraintActivityPreferredRooms":
            id_ = v.findtext("Activity_Id")
            ammesse = {x.text for x in v.findall("Preferred_Room")}
            if aula_di.get(id_) not in ammesse:
                errori.append(f"l'attività {id_} è in {aula_di.get(id_)!r}, non in {sorted(ammesse)}")
        elif tipo == "ConstraintActivityPreferredStartingTimes":
            id_ = v.findtext("Activity_Id")
            ammessi = {(t.findtext("Preferred_Starting_Day"), t.findtext("Preferred_Starting_Hour"))
                       for t in v.findall("Preferred_Starting_Time")}
            if posto.get(id_) not in ammessi:
                errori.append(f"l'attività {id_} comincia in {posto.get(id_)}, non in {sorted(ammessi)}")
        elif tipo == "ConstraintMinDaysBetweenActivities":
            ids = [x.text for x in v.findall("Activity_Id")]
            usati = [posto[i][0] for i in ids if i in posto]
            if len(set(usati)) < len(usati):
                errori.append(f"le attività {ids} cadono due volte nello stesso giorno")
    return errori


@unittest.skipUnless(shutil.which("node") and shutil.which("fet-cl"), "Node o fet-cl non installati")
class TestOrarioConFet(unittest.TestCase):
    def test_fet_rispetta_i_vincoli_della_scuola_di_esempio(self):
        errori = self.prova_con_fet("settimana corta")
        self.assertEqual(errori, [], "\n".join(errori))

    def test_fet_rispetta_il_giorno_libero_con_il_sabato(self):
        errori = self.prova_con_fet("sabato")
        self.assertEqual(errori, [], "\n".join(errori))

    def test_fet_rispetta_il_tempo_prolungato(self):
        errori = self.prova_con_fet("prolungato")
        self.assertEqual(errori, [], "\n".join(errori))

    def prova_con_fet(self, variante):
        fet = subprocess.run(
            ["node", "--input-type=module", "-e", GENERA, variante],
            capture_output=True, text=True, timeout=60, cwd=RADICE, check=True,
        ).stdout
        self.assertIn("<ConstraintActivityPreferredRooms>", fet)
        self.assertIn("<ConstraintRoomNotAvailableTimes>", fet)
        if variante == "prolungato":
            self.assertIn("<Number_of_Hours>9</Number_of_Hours>", fet)
            self.assertIn("<ConstraintActivityPreferredStartingTimes>", fet)
        if variante == "sabato":
            self.assertIn("<ConstraintTeacherMaxDaysPerWeek>", fet)
            self.assertIn("<Name>Sabato</Name>", fet)
            self.assertIn("<Name>Palestra (2)</Name>", fet)
        with tempfile.TemporaryDirectory() as cartella:
            cartella = Path(cartella)
            (cartella / "esempio.fet").write_text(fet, encoding="utf-8")
            esito = subprocess.run(
                ["fet-cl", "--inputfile=esempio.fet", "--outputdir=risultato", "--timelimitseconds=60"],
                capture_output=True, text=True, timeout=120, cwd=cartella,
            )
            uscita = esito.stdout + esito.stderr
            self.assertIn("Simulation successful", uscita, uscita)
            log = (cartella / "risultato" / "logs" / "file_open.log").read_text(encoding="utf-8-sig")
            self.assertIn("Added 3 students years", log)
            self.assertNotIn("warning", log.lower(), log)
            risultato = next((cartella / "risultato" / "timetables").rglob("*_activities.xml"))
            errori = controlla_orario(fet, risultato.read_text(encoding="utf-8-sig"))
            completo = next((cartella / "risultato" / "timetables").rglob("*_data_and_timetable.fet"))
            excel = cartella / "tabellone.xlsx"
            subprocess.run(
                ["node", "--input-type=module", "-e", EXCEL, str(completo), str(excel)],
                capture_output=True, text=True, timeout=60, cwd=RADICE, check=True,
            )
            errori += controlla_excel(fet, risultato.read_text(encoding="utf-8-sig"), excel)
            if shutil.which("soffice"):
                # LibreOffice lo apre e lo converte: se il file fosse rovinato, non ci riuscirebbe.
                subprocess.run(
                    ["soffice", "--headless", f"-env:UserInstallation=file://{cartella}/lo",
                     "--convert-to", "csv", "--outdir", str(cartella), str(excel)],
                    capture_output=True, text=True, timeout=180,
                )
                csv = (cartella / "tabellone.csv").read_text(encoding="utf-8")
                self.assertIn("Tabellone dei docenti", csv)
            return errori

    def test_il_controllo_si_accorge_delle_violazioni(self):
        # Un orario sbagliato apposta: il controllo deve trovarlo.
        fet = """<fet><Days_List><Day><Name>Lun</Name></Day></Days_List>
          <Hours_List><Hour><Name>1</Name></Hour><Hour><Name>2</Name></Hour><Hour><Name>3</Name></Hour></Hours_List>
          <Activities_List>
            <Activity><Teacher>A</Teacher><Students>1A</Students><Duration>1</Duration><Id>1</Id></Activity>
            <Activity><Teacher>A</Teacher><Students>2A</Students><Duration>1</Duration><Id>2</Id></Activity>
            <Activity><Teacher>B</Teacher><Students>3A</Students><Duration>1</Duration><Id>3</Id></Activity>
          </Activities_List>
          <Time_Constraints_List>
            <ConstraintStudentsEarlyMaxBeginningsAtSecondHour><Weight_Percentage>100</Weight_Percentage>
              <Max_Beginnings_At_Second_Hour>0</Max_Beginnings_At_Second_Hour><Active>true</Active>
            </ConstraintStudentsEarlyMaxBeginningsAtSecondHour>
          </Time_Constraints_List>
          <Space_Constraints_List>
            <ConstraintActivityPreferredRooms><Weight_Percentage>100</Weight_Percentage><Activity_Id>3</Activity_Id>
              <Preferred_Room>Palestra</Preferred_Room><Active>true</Active></ConstraintActivityPreferredRooms>
          </Space_Constraints_List></fet>"""
        risultato = """<Activities_Timetable>
          <Activity><Id>1</Id><Day>Lun</Day><Hour>2</Hour></Activity>
          <Activity><Id>2</Id><Day>Lun</Day><Hour>2</Hour><Room>Palestra</Room></Activity>
          <Activity><Id>3</Id><Day>Lun</Day><Hour>2</Hour><Room>Aula 1</Room></Activity>
        </Activities_Timetable>"""
        errori = controlla_orario(fet, risultato)
        self.assertTrue(any("in due posti insieme" in e for e in errori), errori)
        self.assertTrue(any("entra dopo la prima ora" in e for e in errori), errori)
        self.assertTrue(any("l'attività 3 è in 'Aula 1'" in e for e in errori), errori)


if __name__ == "__main__":
    unittest.main()
