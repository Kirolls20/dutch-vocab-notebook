# Put the app on a server

`server.mjs` serves the built app and the API (`/api/`) from one Node process.
It uses only Node built-ins and needs **Node 22.13 or newer** (for `node:sqlite`).
All user data is in one file: `DATA_DIR/notebooks.db` (default `data/notebooks.db`).
Put that folder on a disk that keeps files.

## 1. Build

```bash
npm install
npm run build
```

## 2. Settings

| Variable | Default | Use |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on. Most hosts set this for you. |
| `HOST` | `0.0.0.0` | Address to listen on. |
| `DATA_DIR` | `./data` | Folder for `notebooks.db`. Point this to the disk. |
| `DIST_DIR` | `./dist` | Folder with the built app. |
| `TLS_CERT`, `TLS_KEY` | empty | Paths of a certificate and key, for direct HTTPS. Leave empty when the host or a proxy does HTTPS. |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `AZURE_SPEECH_VOICE` | empty | Optional online Dutch voice. |

## 3. Run it

### Option A: A host with a disk and a Dockerfile (Railway, Render, Fly.io)

The `Dockerfile` is ready. The app files are in the image. Attach a disk
(volume) to the service and mount it at `/data`. Set these on the service:

- `DATA_DIR=/data`
- `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` (if you want the online voice)

The host gives you an HTTPS address and sends traffic to port `3000`.
For Fly.io, add a volume with `fly volumes create data --size 1` and mount it at `/data` in `fly.toml`.

### Option B: Your own server with a domain and Caddy

Caddy gets an HTTPS certificate for your domain on its own.

1. Copy the project and run `npm install && npm run build` on the server.
2. Keep the data on a fixed folder, for example `/var/lib/dutch-notebook`.
3. Run the app with a service manager, for example:

```ini
# /etc/systemd/system/dutch-notebook.service
[Service]
WorkingDirectory=/srv/dutch-notebook
Environment=HOST=127.0.0.1
Environment=PORT=3000
Environment=DATA_DIR=/var/lib/dutch-notebook
EnvironmentFile=/srv/dutch-notebook/.env
ExecStart=/usr/bin/node server.mjs
Restart=always

[Install]
WantedBy=multi-user.target
```

4. Put Caddy in front of it:

```
notebook.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

### Check it

- `https://your-address/healthz` answers `ok`.
- Open the app, log in, and add a word.
- Restart the service. The word is still there.

## 4. Move the existing notebook

The notebook on your computer is `data/notebooks.db`. Copy it to
`DATA_DIR/notebooks.db` on the server before the first start, so users keep
their words. Do not put the database in the image: the disk owns it.

## 5. Try it on this computer

```bash
npm run build
HOST=127.0.0.1 PORT=3000 node --env-file=.env server.mjs
```

Open `http://127.0.0.1:3000/`. Stop it with Ctrl+C.

## 6. Back up

Copy `DATA_DIR/notebooks.db` to another place every day. The file holds all
users. Stop the app for a moment, or copy it with `sqlite3 ... ".backup"`, so
the copy is complete.
