# FinTrack — Local-First Personal Finance & Credit Intelligence

<p align="center">
  <strong>Zero-Cloud · Offline-First PWA &amp; Android APK · Bidirectional LAN Wi-Fi Sync · Obsidian UI</strong>
</p>

FinTrack is a self-hosted, local-first personal finance ledger, credit card intelligence vault, cashback/voucher optimizer, and financial planning suite. Your phone keeps an offline copy in **IndexedDB (Dexie)** while your laptop runs **FastAPI + SQLite (WAL)** inside Docker—syncing directly over your home Wi-Fi with zero cloud servers or third-party telemetry.

---

## Architecture Overview

```mermaid
flowchart LR
    subgraph Mobile["Mobile Client (Offline-First)"]
        PWA["PWA / Mobile Browser<br/>Next.js + Service Worker (sw.js)"]
        APK["Capacitor Android APK<br/>com.fintrack.app<br/>network_security_config.xml"]
        IDB[("IndexedDB (Dexie)<br/>fintrack_local_db")]
        PWA <--> IDB
        APK <--> IDB
    end

    subgraph LAN["Home Wi-Fi / LAN"]
        SYNC["POST /api/sync<br/>Timestamp Merge (updated_at)"]
        QR["GET /api/sync/qr<br/>LAN Pairing QR"]
        OTA["GET /api/app/version &amp; /api/app/apk<br/>Wi-Fi OTA APK Installer"]
    end

    subgraph Docker["Laptop / Host (Docker Compose)"]
        CADDY["Caddy HTTPS Proxy (:3443)<br/>Optional --profile https"]
        NEXT["Next.js Frontend (:3000)<br/>/api/[...path] Proxy"]
        API["FastAPI Backend (:8000)<br/>CSV Export · Card Intel · Sync"]
        DB[("SQLite WAL<br/>./data/finance.db")]
        SEED[("CSV Seed Data<br/>./seed-data/*.csv")]
        APKS[("APK Releases<br/>app-debug.apk")]

        CADDY -->|TLS Internal| NEXT
        NEXT -->|BACKEND_INTERNAL_URL| API
        API <--> DB
        SEED -.->|First-boot seed| API
        APKS -.->|Read-only mount| API
    end

    PWA <-->|HTTP :3000 / HTTPS :3443| NEXT
    APK <-->|LAN Cleartext / HTTPS| NEXT
    Mobile <--> SYNC
    Mobile <--> QR
    APK <--|DownloadManager + FileProvider| OTA
```

---

## Key Features

- **Expense & Monthly Matrix Dashboard (`/`)**:
  - Track recurring expenses across **Core Active**, **Periodic / Investment**, and **Paused** tiers with a Duolingo-style **Budget Streak** indicator.
  - Month-by-month payment toggles, inline amount edits, category breakdown donut/bar charts, custom tag colors, and **Settle & Rollover Month** workflows.
- **Credit Cards Vault & Card Intel (`/cards`)**:
  - Card carousel & detail view with billing statement generation/due dates, credit utilization, inline amount-due edits, payment history logs, and issuer perk/fine-print decoding.
- **Rewards, Payment Modes & Vouchers (`/modes`)**:
  - Live monthly spend caps per payment channel (credit cards, UPI, cash) computed dynamically from paid expenses, plus cashback rules and voucher balance tracking.
- **Finance Tools (`/tools`)**:
  - **EMI Calculator**: Principal (`₹`), interest rate (`%`), `Years`/`Months` toggle, optional monthly prepayment (`₹`), months & interest saved, principal vs. interest split bar, and collapsible year-by-year amortization schedule.
  - **SIP / Step-Up SIP / Lumpsum Calculator**: Mode tabs, annual step-up (`%`), expected return (`%`), time horizon, optional **Inflation-Adjusted (Real Value)** toggle, Indian `₹` Lakh/Crore formatting, and year-by-year compounding projection.
  - **SWP (Systematic Withdrawal Plan)**: Initial corpus (`₹`), monthly withdrawal (`₹`), expected return (`%`), horizon (years), months sustainable, total withdrawn, final remaining corpus, and year-by-year withdrawal table.
  - **Prepayment vs. Investing Comparison**: Side-by-side comparison of debt interest saved vs. projected investment maturity and net gain for extra monthly cash over a chosen horizon.
  - **Goal Target Planner**: Reverse-calculates required Monthly SIP and required One-Time Lumpsum today to reach any `₹` target corpus.
- **Wi-Fi Sync, QR Pairing & Safe CSV Backup (`/sync`)**:
  - Bidirectional `updated_at` timestamp conflict resolution between mobile IndexedDB and host SQLite.
  - Persistent LAN IP override & QR code pairing, formula-injection-safe CSV exports (`all`, `expenses`, `cards`, `modes`, `notes`), and over-the-air Wi-Fi APK updates.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS 3 | App Router UI, Obsidian dark theme, `/api` proxy |
| **Animations & Icons** | Framer Motion 14, Lucide React 1 | Motion transitions and crisp SVG iconography |
| **Offline Storage** | Dexie 4 (IndexedDB) + `public/sw.js` | Offline-first client ledger & PWA route/chunk cache |
| **Mobile Wrapper** | Capacitor 8 (`@capacitor/android`) | Native Android shell + `DownloadManager` OTA APK installer |
| **Backend API** | Python 3.12, FastAPI, Uvicorn, Pydantic v2 | Bidirectional sync, card intel, QR generation, CSV export |
| **Database** | SQLite (`PRAGMA journal_mode=WAL`) | Single-file local persistence in `./data/finance.db` |
| **QR & Imaging** | `qrcode[pil]`, Pillow | Server-side LAN pairing QR PNG data URLs |
| **Containers & TLS** | Docker Compose, Caddy 2 (`--profile https`) | Reproducible stack & optional on-demand local HTTPS |

---

## Quick Start (Windows & macOS)

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (with Docker Compose v2)
- *(Optional for local dev or APK builds)* Node.js 22+, Python 3.12+, and Android Studio / JDK 17+

### 1. Configure Environment & Seed Data
Clone the repository and optionally create a `.env` file from `.env.example` so QR pairing points directly to your laptop's Wi-Fi IPv4 address (recommended when running inside Docker):

```bash
cp .env.example .env
```

Find your host Wi-Fi IPv4 address:
- **Windows (PowerShell)**:
  ```powershell
  (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -match "Wi-Fi" -and $_.PrefixOrigin -eq "Dhcp" }).IPAddress
  ```
- **macOS (Terminal)**:
  ```bash
  ipconfig getifaddr en0
  ```

Set `HOST_LAN_IP=<your-wifi-ipv4>` in `.env` (for example `HOST_LAN_IP=192.168.1.42`).

Place or customize your CSV seed files inside `./seed-data/` before first startup:
- `Monthly Expenses - Expenses.csv`
- `Monthly Expenses - Credit Card.csv`
- `Monthly Expenses - Modes.csv`
- `Monthly Expenses - Notes.csv`

On startup, `backend/app/seed.py` automatically populates `./data/finance.db` if the tables are empty (never overwriting existing data on subsequent restarts).

### 2. Launch with Docker Compose

**Standard HTTP (LAN):**
```bash
docker compose up --build -d
```
- Web UI / PWA: `http://localhost:3000` (or `http://<HOST_LAN_IP>:3000` from your phone)
- FastAPI Health: `http://localhost:8000/api/health`

**Optional HTTPS Profile (Caddy on `:3443` or `${HTTPS_PORT}`):**
```bash
docker compose --profile https up --build -d
```
- HTTPS UI: `https://<HOST_LAN_IP>:3443` (uses Caddy `tls internal`)

**Custom Host Ports (`.env` or inline):**

To run FinTrack on custom host ports (internal container ports stay `3000`/`8000`/`3443`, so Docker networking and `/api` proxying work automatically):
- Via `.env`: set `FRONTEND_PORT=3100`, `BACKEND_PORT=8100` (and optionally `HTTPS_PORT=3443`), then run `docker compose up --build -d`.
- **Windows (PowerShell):**
  ```powershell
  $env:FRONTEND_PORT="3100"; $env:BACKEND_PORT="8100"; docker compose up --build -d
  ```
- **macOS / Linux (bash/zsh):**
  ```bash
  FRONTEND_PORT=3100 BACKEND_PORT=8100 docker compose up --build -d
  ```
- On Android, point **Mobile Server URL** in `/sync` to `http://<LAN_IP>:<BACKEND_PORT>` (or tap **Use Detected LAN URL**) to sync with the custom backend port with zero APK rebuild required.

### 3. Local Development (Without Docker)

**Backend:**
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux:        source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Frontend (in a second terminal):**
```bash
cd frontend
npm ci
npm run dev
```

---

## Mobile APK Build & Wi-Fi OTA Update Workflow

FinTrack includes an **offline-bundled Capacitor 8 Android APK** (`frontend/android/`) that loads its static UI directly from `assets/public` (no laptop server required to boot) and syncs directly with the FastAPI backend (`:8000`) over Wi-Fi, with **one-tap Wi-Fi OTA APK updates** from `/sync`.

### 1. Build the Static Bundle & Compile the Debug APK
1. Note on Android cleartext security: `frontend/android/app/src/main/res/xml/network_security_config.xml` blocks cleartext HTTP globally (`base-config cleartextTrafficPermitted="false"`) and permits HTTP only for local/private hosts. Because Android evaluates `<domain>` entries as exact hostnames/IPs rather than CIDR masks, add your laptop's LAN IPv4 to `network_security_config.xml` (or use Caddy HTTPS on `:3443`) if your IP differs from `192.168.0.105`.
2. Build the Next.js static export (`CAPACITOR_BUILD=1`), sync Capacitor (`webDir: "out"`), and compile the APK:

   **Windows (PowerShell):**
   ```powershell
   cd frontend
   $env:CAPACITOR_BUILD = "1"
   npm run build
   npx cap sync android
   cd android
   .\gradlew.bat assembleDebug
   ```

   **macOS / Linux:**
   ```bash
   cd frontend
   CAPACITOR_BUILD=1 npm run build
   npx cap sync android
   cd android
   ./gradlew assembleDebug
   ```

The APK is generated at:
`frontend/android/app/build/outputs/apk/debug/app-debug.apk`

### 2. Wi-Fi Over-the-Air (OTA) Distribution
`docker-compose.yml` mounts `./frontend/android/app/build/outputs/apk/debug` read-only into the backend container at `/app/apk_releases`.

To release an update over Wi-Fi:
1. Bump the version in:
   - `frontend/src/lib/version.ts` (`FINTRACK_CLIENT_VERSION`)
   - `docker-compose.yml` (`FINTRACK_LATEST_APK_VERSION`)
   - `frontend/android/app/build.gradle` (`versionCode` and `versionName`)
2. Rebuild the static export, run `npx cap sync android`, run `assembleDebug`, and restart Docker (`docker compose up --build -d`).
3. On your Android device, open **Sync & Export (`/sync`)** and tap **Update App APK**. `MainActivity.java` intercepts `/api/app/apk`, downloads it via Android `DownloadManager`, and launches the package installer via `FileProvider`.
4. If your laptop's LAN IP or backend port changes later, update **Mobile Server URL** (`http://<LAN_IP>:<BACKEND_PORT>`) right inside `/sync` (or tap **Use Detected LAN URL**) with zero APK rebuild required.

---

## Security & Dependency Checks

FinTrack is hardened for local-first operation:
- **Strict SQLite Parameterization**: All queries in `backend/app/main.py`, `backend/app/database.py`, and `backend/app/seed.py` use parameterized `?` / `:name` bindings and allowlisted table names.
- **CSV Formula Injection Neutralization**: `sanitize_csv_cell()` prefixes text cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` before writing CSV backups.
- **LAN Host & URL Validation**: `validate_lan_host()` (backend) and `normalizeServerUrl()` / `isValidLanHostInput()` (frontend) reject public IPs, URLs/paths, and unsafe schemes (`javascript:`, `data:`). The Next.js `/api/[...path]` proxy blocks path-traversal segments (`..`, `\`).
- **Android Network Security Config**: `network_security_config.xml` sets `cleartextTrafficPermitted="false"` globally with explicit local/private host allowances.

### Audit & Verification Commands

**Frontend (Dependencies, TypeScript, Production Build):**
```bash
cd frontend
npm audit --omit=dev
npx tsc --noEmit
npm run build
```

**Backend (Dependencies & Unit/Sanity Checks):**
```bash
cd backend
pip list --outdated
# Optional if pip-audit is installed:
pip-audit -r requirements.txt
```
