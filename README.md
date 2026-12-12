# LinkVero

**Connect. Control. Collaborate.**

LinkVero is a standalone, privacy-first remote desktop and collaboration application built with Electron, React, TypeScript, Vite, and Node.js.

## Project Structure

```text
LinkVero/
├── apps/
│   ├── desktop/            # Electron + React + TypeScript + Vite desktop app
│   └── signalling-server/  # Node.js + WebSocket signalling & presence server
├── packages/
│   ├── shared/             # Domain types, protocol messages, module contracts
│   └── security/           # Ed25519 device identity & centralized AccessControlEngine
└── docs/
    └── ARCHITECTURE.md     # Architecture decisions, networking, and E2EE design
```

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`
- **Windows** (primary Phase 1 target; architecture kept cross-platform-ready)

## Setup & Installation

```bash
cd LinkVero
npm install
# On npm v11+, if Electron binary download was skipped by allow-scripts:
npm approve-scripts
npm run build
```

## Running Tests & Typechecking

```bash
npm run typecheck
npm test
```

## Running in Development

1. **Start the Signalling Server** (in terminal 1):
   ```bash
   npm run dev:signalling
   ```
   By default, it listens on `ws://127.0.0.1:8443` and exposes `GET /health`.

2. **Start the Desktop App** (in terminal 2):
   ```bash
   npm run dev:desktop
   ```
   And in terminal 3 (once Vite is listening on `http://localhost:5173`):
   ```bash
   $env:VITE_DEV_SERVER_URL="http://localhost:5173"; npm run dev:electron --workspace=@linkvero/desktop
   ```

## Worldwide Deployment ($0 Free Tier)

1. Push the `LinkVero` repo to GitHub.
2. Create a new **Blueprint** or **Web Service** on [Render](https://render.com) using the included [render.yaml](render.yaml) (Free tier) — or deploy [Dockerfile](Dockerfile) to Fly.io / Railway.
3. Copy your public WebSocket URL (e.g. `wss://linkvero-signalling.onrender.com`).

## Building the Windows `.exe` Installer

```powershell
$env:LINKVERO_DEFAULT_SIGNALLING_URL="wss://linkvero-signalling.onrender.com"
npm run package:win
```
The installer (`LinkVero Setup 0.1.0.exe`) and portable `.exe` will be created in `apps/desktop/release/`.

## Security Notes

- **Device IDs are not credentials:** Every device generates an Ed25519 keypair. The signalling server verifies identity via challenge-response signatures.
- **Encrypted key storage:** Private keys are stored using Electron `safeStorage` (OS-backed encryption). If OS encryption is unavailable, LinkVero refuses to write plaintext keys.
- **No fake E2EE claims:** Full WebRTC DTLS-SRTP + E2EE key exchange is scheduled for Phase 6 and is not claimed as active in Phase 1.
