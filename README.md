# MAYHEM

Party mini-game mayhem for 2–4 players. Guest profiles only (no login). Online via Colyseus or offline same-keyboard splits.

**Stack:** React + Vite + Phaser 3 + Tailwind (client) · Node + Colyseus + Matter.js + Postgres (server) · shared TypeScript types

## Games

1. **HEX FALL** — 4 stacked sky-kingdom hex rungs; tiles warn then drop; last standing wins  
2. **BUMPER BRAWL** — slippery Matter.js bumper cars; knock rivals off  
3. **PRISON ESCAPE** — prisoners collect 3 keys, unlock the vault, escape; guards scan-capture  

4. **BODY SWAP** — articulated lanky sword fighters, HP tick clashes, position swaps; outer paint shuffles 3× (true ID stays fixed; last standing / highest HP wins)  

Modes: **Quick Match** (one game) · **Tournament** (3 or 5 rounds) · **Shop** cosmetics · **Daily Challenge**

## Local setup

```bash
npm install
cp .env.example .env
# optional: create Postgres DB and set DATABASE_URL (falls back to in-memory without it)

npm run build -w shared
npm run dev
```

- Client: http://localhost:5173  
- Server: http://localhost:2567 (`/health`)

### Scripts

| Command | Description |
|--------|-------------|
| `npm run dev` | Client + server together |
| `npm run build` | Build shared → server → client |
| `npm run start` | Start production server |

## Deploy

**Frontend (Vercel)**  
- Root directory: `client`  
- Build: `npm install && npm run build` (from repo root, or install client deps and `vite build`)  
- Env: `VITE_API_URL`, `VITE_COLYSEUS_URL` pointing at your Render service (`https://…` / `wss://…`)

Suggested Vercel install/build from monorepo root:

```
npm install
npm run build -w shared
npm run build -w client
```

Output: `client/dist`

**Backend (Render)**  
- Use `render.yaml` (web service + Postgres)  
- Set `CLIENT_ORIGIN` to your Vercel URL  
- Health check: `/health`  
- Listens on `0.0.0.0` and `PORT`

## Offline controls

| Player | Move | Action |
|--------|------|--------|
| P1 | WASD | Space / F |
| P2 | Arrows | Enter / RShift |
| P3 | IJKL | U / O |
| P4 | Numpad 8/4/5/6 | 0 / 1 |
