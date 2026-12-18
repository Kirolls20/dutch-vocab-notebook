# Put the app on a server

`server.mjs` serves the built app and the API (`/api/`) from one Node process.
It uses only Node built-ins and needs **Node 22.13 or newer** (for `node:sqlite`).
All user data is in one file: `DATA_DIR/notebooks.db` (default `data/notebooks.db`).
Put that folder on a disk that keeps files.

The quickest way is Render, with the `render.yaml` file in this repo. HTTPS,
build, start, health check, and the disk are all set there.

## Option A: Render (from GitHub)

1. Sign in at https://render.com with your GitHub account (`Kirolls20`).
2. Choose **New → Blueprint** and pick the repo `dutch-vocab-notebook`.
   Render reads `render.yaml`.
3. Check the plan. A persistent disk needs the Starter plan (about $7 a month
   plus a small disk fee). Click **Apply**.
4. Wait for the deploy. Render gives you an HTTPS address like
   `https://dutch-vocab-notebook.onrender.com`.
5. Open the address. Check that `https://.../healthz` answers `ok`.
6. Optional: in the service settings, add `AZURE_SPEECH_KEY` and
   `AZURE_SPEECH_REGION` for the online Dutch voice.

Share links use the site address. Sync works from any device that logs in.

The disk starts empty. To move the notebook from your computer, copy
`data/notebooks.db` to `/data/notebooks.db` on the disk (for example through
the Render Shell) before users log in.

Every push to `main` deploys again. The disk keeps the data.

## Option B: A host with a Dockerfile (Fly.io, Railway, and others)

The `Dockerfile` builds the app from the repo and runs `server.mjs`.
Attach a volume and mount it at `/data`. Set:

- `DATA_DIR=/data`
- `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` (optional)

For Fly.io: run `fly launch --no-deploy` once, create the volume with
`fly volumes create data --size 1`, add this to `fly.toml`, then run
`fly deploy`:

```toml
[mounts]
  source = "data"
  destination = "/data"

[env]
  DATA_DIR = "/data"
```

## Option C: Your own server with a domain and Caddy

Caddy gets an HTTPS certificate for your domain on its own.

1. Copy the project and run `npm ci && npm run build` on the server.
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

## Settings

| Variable | Default | Use |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on. Most hosts set this for you. |
| `HOST` | `0.0.0.0` | Address to listen on. |
| `DATA_DIR` | `./data` | Folder for `notebooks.db`. Point this to the disk. |
| `DIST_DIR` | `./dist` | Folder with the built app. |
| `TLS_CERT`, `TLS_KEY` | empty | Paths of a certificate and key, for direct HTTPS. Leave empty when the host or a proxy does HTTPS. |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `AZURE_SPEECH_VOICE` | empty | Optional online Dutch voice. |

## Try it on this computer

```bash
npm ci
npm run build
HOST=127.0.0.1 PORT=3000 node --env-file=.env server.mjs
```

Open `http://127.0.0.1:3000/`. Stop it with Ctrl+C.

To try HTTPS directly, make a test certificate and set `TLS_CERT` and `TLS_KEY`:

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 1 -subj "/CN=localhost"
TLS_CERT=cert.pem TLS_KEY=key.pem HOST=127.0.0.1 PORT=3443 node server.mjs
```

## Back up

Copy `DATA_DIR/notebooks.db` to another place every day. The file holds all
users. Stop the app for a moment, or copy it with `sqlite3 ... ".backup"`, so
the copy is complete.
