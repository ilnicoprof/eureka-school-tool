# Note per Claude Code

- Progetto: **Eureka! School Tool**, raccolta di mini app per la vita scolastica,
  pensata perché qualunque scuola possa usarla con la propria configurazione.
- Lingua del progetto: italiano (codice, commenti, messaggi, commit).
- Python solo libreria standard, salvo motivo forte: il workflow non installa nulla.
- Una mini app per bisogno in `eureka/<nome>/`, avviabile con `python -m eureka.<nome>`;
  ciò che serve a più mini app va in `eureka/comune/`.
- Niente riferimenti a una scuola specifica nel codice: ciò che cambia da istituto a
  istituto si legge da variabili d'ambiente (su GitHub: *Variables*; chiavi: *Secrets*).
  Negli esempi usare domini fittizi come `scuola.example.it`.
- Stato persistente in `data/<nome>/`, scritto solo quando cambia (ogni scrittura è un commit).
- Il repository è **pubblico**: mai token, contenuti delle circolari, dati di alunni o
  colleghi. Se servono nomi di alunni in esempi o test, solo iniziali puntate (es. "M. R.").
- Prima di consegnare: `python -m unittest -v`.
- Scelte di progetto e loro motivazioni: `docs/decisioni.md`.
