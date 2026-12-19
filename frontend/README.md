# ZeroTrust frontend

Security operations console for the ZeroTrust platform. This package is the React UI only. Authentication and FastAPI integration are intentionally not wired yet.

## Run

```bash
npm install
npm run dev
```

The dev server opens on [http://localhost:5173](http://localhost:5173) and proxies `/api` to `http://127.0.0.1:8000`.

## Mock data

Dashboard and module pages read plain objects from `src/data`. When the backend is ready, set `VITE_USE_API=true` (see `.env.example`) and return the same view model from `src/services/dashboardService.js`.
