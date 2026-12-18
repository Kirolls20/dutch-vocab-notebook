# Nederlands — Dutch Vocabulary Notebook

A calm, personal notebook for Dutch words and phrases. Each user logs in to a
private notebook. A share code lets other people look at it, but not change it.
The app works offline and syncs when the internet returns.

## Screens

### Home page

Log in, create an account, or open a shared notebook with a share code.

![Home page](docs/screens/home.png)

### Dashboard

See your totals, today's review goal, settings, and the words you added last.

![Dashboard](docs/screens/dashboard.png)

### Words

Quick add a word, then search, filter, and open the full details.

![Words page](docs/screens/words.png)

### Phrases

Keep useful phrases in their own list, with sound hints and examples.

![Phrases page](docs/screens/phrases.png)

### Review

Flashcards come back at the right time. Rate each card: Again, Hard, Good, or Easy.

![Review page](docs/screens/review.png)

### Shared view (read-only)

A share link opens the notebook in view-only mode. No account is needed.

![Shared notebook](docs/screens/share.png)

## Features

- **Private notebook for each user.** Username and password with a salted
  scrypt hash. Words never mix between users.
- **Words and phrases.** Sound hint, plural, past tense, example sentence and
  translation, notes, category, favorite, and learned status.
- **Automatic look-up.** Type a Dutch word and the English meaning and examples
  fill in from MyMemory and Tatoeba when the internet is on.
- **Dutch pronunciation.** Uses the Dutch system voice first. If the browser has
  no Dutch voice, it uses Azure Speech when `AZURE_SPEECH_KEY` is set.
- **Spaced-repetition review.** Cards become due again by your ratings.
- **Backup.** Export and import your words as a JSON file.
- **Sharing.** A 12-character share code opens a read-only view. Make a new
  code at any time to stop the old link.
- **Offline first.** The app keeps working with no internet. A reload with no
  internet still opens your notebook, and changes sync when the internet returns.
- **Dark and light theme.**

## Run it on this computer

Needs **Node 22.13 or newer** (for the built-in `node:sqlite`).

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

The server saves all notebooks in `data/notebooks.db`. The file is made on the
first start.

### Optional online voice

Copy `.env.example` to `.env` and fill in:

- `AZURE_SPEECH_KEY`
- `AZURE_SPEECH_REGION`
- `AZURE_SPEECH_VOICE` (optional, default `nl-NL-FennaNeural`)

## Build and host

```bash
npm run build
npm start        # node server.mjs
```

`server.mjs` serves `dist/` and the `/api/` routes from one process. Set
`DATA_DIR` to a disk that keeps files. See [DEPLOY.md](DEPLOY.md) for HTTPS and
hosting steps.

## Project layout

| Path | What it is |
| --- | --- |
| `src/` | React app: pages, components, app logic |
| `src/lib/` | Storage, sync, accounts, SRS, speech, backup |
| `server/` | API handlers shared by Vite and the hosted server |
| `server.mjs` | Server for hosting: static files + API |
| `vite-plugin-*.ts` | Vite plugins that use the API handlers in dev |
| `public/sw.js` | Service worker: keeps app files for offline reloads |
| `data/` | Local SQLite database (not in git) |
