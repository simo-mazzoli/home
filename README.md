# Home

Landing page personale (link raggruppati, note con gruppi/filtri, Todoist, Google Calendar).

- Sito statico: `index.html`, `style.css`, `app.js`. Nessuna dipendenza, nessuna build.
- **Tutti i dati** (link, note, token Todoist, calendari) stanno nel `localStorage` del browser, mai nel repo.
  Dopo il primo giro usa Impostazioni → Esporta per fare un backup JSON (il token non è incluso).
- Deploy: GitHub Pages tramite `.github/workflows/pages.yml` a ogni push su `main`.
- Provalo in locale: `python -m http.server 8000` e apri http://localhost:8000
