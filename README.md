# Home

Landing page personale (link raggruppati, note con gruppi/filtri, Todoist, Google Calendar).

- Sito statico: `index.html`, `style.css`, `app.js`. Nessuna dipendenza, nessuna build.
- **Tutti i dati** (link, note, token Todoist, calendari) stanno nel `localStorage` del browser, mai nel repo.
  Dopo il primo giro usa Impostazioni → Esporta per fare un backup JSON (il token non è incluso).
- Deploy: GitHub Pages tramite `.github/workflows/pages.yml` a ogni push su `main`.
- Provalo in locale: `python -m http.server 8000` e apri http://localhost:8000

## Google Calendar (lista oggi/domani)
1. console.cloud.google.com → nuovo progetto → abilita **Google Calendar API**.
2. Schermata consenso OAuth: tipo **Esterno**, stato *Testing*, aggiungi te stesso come **utente di test**.
3. Credenziali → **ID client OAuth** → tipo *Applicazione web* → origini JavaScript autorizzate:
   `https://simo-mazzoli.github.io` (senza percorso) e, per le prove, `http://localhost:8000`.
4. Incolla il Client ID in ⚙ Impostazioni. Lo scope richiesto è solo `calendar.readonly`.
Il token dura circa 1 ora: poi basta cliccare "Collega Google Calendar".

## Sync (Gist segreto)
Token GitHub classico con il solo scope `gist` in ⚙ Impostazioni. Primo dispositivo: ID vuoto → viene creato un gist.
Altri dispositivi: incolla lo stesso ID (i dati remoti vengono scaricati, mai sovrascritti). Un gist segreto è leggibile da chiunque conosca l'ID.

## Sync: cifratura e merge

- **Passphrase** (Impostazioni): il Gist contiene solo dati cifrati (AES‑256‑GCM, chiave PBKDF2‑SHA256 600k iterazioni). Usa la stessa su ogni dispositivo; se la perdi i dati non sono recuperabili.
- Attivarla su un Gist già esistente crea un **nuovo Gist cifrato**: la cronologia del vecchio resta in chiaro, quindi va eliminato (te lo propone l'app). Sugli altri dispositivi inserisci il nuovo ID (se il vecchio resta, vi lascia l'indicazione del nuovo).
- **Merge a tre vie** con snapshot base: modifiche a elementi o campi diversi si uniscono; se si modifica lo stesso campo vince la modifica più recente; una cancellazione prevale su un elemento non toccato. I riferimenti orfani (note→paper, paper→studi, link→gruppi) vengono ripuliti.
- **Versioni…** (Impostazioni): ripristina una revisione del Gist o lo stato locale precedente all'ultimo sync.
- Più schede aperte restano allineate (evento `storage`).
