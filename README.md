# Geeus AI — Full Stack

Full-stack AI application combining **Clone** (React frontend) and **CreatorApp24** (Python backend) into a unified production repository.

**Repository:** https://github.com/ashleygeeeeg/Geeus-AI

---

## Architecture

```
Geeus-AI/
├── frontend/          # React 19 + Tailwind (from Clone)
│   ├── package.json
│   ├── src/
│   └── public/
├── backend/           # FastAPI + MongoDB (from CreatorApp24)
│   ├── server.py
│   ├── requirements.txt
│   └── routes/
├── docker-compose.yml # API + MongoDB orchestration
├── scripts/start.sh   # One command to start MongoDB, API, and frontend
└── docs/              # Architecture & integration guides
```

### Tech Stack

| Layer | Tech | Source |
|-------|------|--------|
| Frontend | React 19, CRA + Craco, Tailwind, shadcn/Radix, React Router | Clone |
| Backend | FastAPI, Python, MongoDB | CreatorApp24 |
| Infra | Docker Compose | Both |
| Mobile | AppCreator24 (WebView shell) | CreatorApp24 |

---

## Features

### Frontend (Clone)
- Landing page with showcase, features, stats
- Waitlist signup (`POST /api/waitlist`)
- Authentication (signup, login, `/api/auth/me`)
- Dashboard with builds & mock billing
- AI Chat integration (`/api/chat`)
- Routes: `/`, `/auth`, `/dashboard`, `/chat`

### Backend (CreatorApp24)
- FastAPI REST API
- JWT authentication
- MongoDB integration
- AI chat endpoints
- AppMaker24 Android shell integration
- Production-ready architecture

---

## Hosted app

The published Grok Build app serves the website and API together. It stores accounts, builds, waitlist entries, and chat history in the hosted Postgres database. Chat shows a setup message until an AI key is added.

Local preview of the hosted shape:

```bash
yarn install
yarn build
yarn start
```

Then open http://localhost:43123

## Quick Start (Local)

### Prerequisites
- Python 3.9+
- Node.js 18–22 (Create React App is unreliable on Node 23+)
- Yarn 1.x
- MongoDB running locally, **or** Docker with Docker Compose

The app starts without AI keys. Chat stays available and returns a setup message until you add a key.

### One command

```bash
chmod +x scripts/start.sh
./scripts/start.sh
```

That script copies the example env files if needed, installs backend and frontend packages, starts MongoDB when it can, then starts the API and the website.

- Frontend: http://localhost:3000
- API: http://localhost:8000
- API docs: http://localhost:8000/docs

Press Ctrl+C to stop the API and frontend.

### Manual steps

```bash
# 1. Environment files (safe local defaults; no secrets required)
cp .env.example .env
cp frontend/.env.example frontend/.env.local

# 2. Start MongoDB (pick one)
#    Docker:
docker compose up -d mongo
#    Or a local MongoDB install listening on mongodb://localhost:27017

# 3. Backend
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
cd backend
uvicorn server:app --host 0.0.0.0 --port 8000 --reload

# 4. Frontend (another terminal)
cd frontend
yarn install
yarn start
```

### Using Docker Compose for the API

```bash
cp .env.example .env
cp frontend/.env.example frontend/.env.local

docker compose up --build

# In another terminal
cd frontend
yarn install
yarn start
```

---

## Environment Variables

### Root `.env` (Backend)
See `.env.example`. Local defaults:

```
MONGO_URL=mongodb://localhost:27017
DB_NAME=geeus
JWT_SECRET=replace-with-a-long-random-secret
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
EMERGENT_LLM_KEY=
```

`EMERGENT_LLM_KEY` is optional. Leave it empty to run the rest of the app. Live AI replies also need the optional `emergentintegrations` package, which is not published on PyPI.

Change `JWT_SECRET` before any real deployment.

### Frontend `frontend/.env.local`
See `frontend/.env.example`:

```
REACT_APP_BACKEND_URL=http://localhost:8000
REACT_APP_PUBLIC_WEB_URL=http://localhost:3000
```

The frontend talks to the API at `REACT_APP_BACKEND_URL`. If that variable is missing, it falls back to `http://localhost:8000`.

---

## API Overview

See [`contracts.md`](./contracts.md) for the original API specification.

### Key Endpoints
- `POST /api/auth/signup` — Register account
- `POST /api/auth/login` — Login
- `GET /api/auth/me` — Current user
- `POST /api/waitlist` — Add to waitlist
- `POST /api/chat` — Send chat message
- `GET /api/integrations/appmaker24` — AppMaker24 URLs
- `GET /api/system/health` — Health check

---

## Deployment

### Frontend (Vercel)
```bash
cd frontend
vercel deploy
```
Configure root directory: `frontend`

### Backend (Docker / Railway / Render)
```bash
docker build -t geeus-api ./backend
docker run -p 8000:8000 geeus-api
```

### AppCreator24 Integration
1. Deploy frontend to Vercel
2. Set environment variables in backend:
   - `PUBLIC_WEB_URL` → Vercel URL
   - `PUBLIC_API_URL` → API URL
   - `APPCREATOR24_APP_URL` → AppCreator24 instance
3. Add WebView menus in AppCreator24 UI
4. Query `GET /api/integrations/appmaker24` for menu URLs

Full guide: [`docs/APPMAKER24.md`](./docs/APPMAKER24.md)

---

## Documentation

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — Production layout
- [`docs/APPMAKER24.md`](./docs/APPMAKER24.md) — AppCreator24 WebView integration
- [`docs/DEVELOPMENT.md`](./docs/DEVELOPMENT.md) — Local development notes
- [`contracts.md`](./contracts.md) — API contracts & endpoints

---

## Source Repositories

- **Clone (Frontend):** https://github.com/ashleygeeeeg/Clone
- **CreatorApp24 (Backend):** https://github.com/ashleygeeeeg/creatorapp24

---

## License

MIT — See LICENSE file
