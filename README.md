# VivaMate

A voice-first viva examiner with a React/TanStack frontend and FastAPI backend.

## Run locally

Frontend:

```powershell
npm install
npm run dev
```

Backend:

```powershell
cd backend
py -3.12 -m pip install -r requirements.txt
Copy-Item .env.example .env
py -3.12 -m uvicorn app.main:app --reload --port 8000
```

Copy [backend/.env.example](backend/.env.example) and add credentials only in the backend environment.

See [INTEGRATION.md](INTEGRATION.md) and [backend/README.md](backend/README.md).
