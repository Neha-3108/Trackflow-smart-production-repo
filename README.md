# TrackFlow — Smart Demand Forecasting & Production Planning

TrackFlow is a multi-branch manufacturing intelligence platform designed to solve overproduction, stockouts, and fragmented factory coordination. It combines centralized SQLite data storage, machine-learning demand forecasting, smart production planning, inter-branch stock rebalancing, CSV/Excel ingestion with strict validation, downloadable reports, and role-based access control.

---

## Project Structure

- `server.ts` & `server/` — Full-stack Express + SQLite + TypeScript backend (powers the live web preview on port 3000)
- `src/` — React + Tailwind CSS + Recharts industrial dashboard frontend
- `python_streamlit/` — Complete modular Python + Streamlit + Scikit-learn + Plotly implementation:
  - `app.py` — Streamlit application entry point & navigation
  - `modules/database.py` — SQLite schema & deterministic 90-day multi-branch demo seed
  - `modules/auth.py` — Salted `hashlib.scrypt` password hashing & role-based access control (`admin`, `production_manager`, `branch_manager`)
  - `modules/forecasting.py` — Scikit-learn Ridge/Linear regression with day-of-week features, Holt smoothing, and 80/20 holdout MAE/RMSE/MAPE evaluation
  - `modules/planning.py` — Smart production planner & inter-branch stock transfer optimizer
- `sample_data/` — Ready-to-use CSV and Excel sample datasets
- `requirements.txt` — Python dependencies for Streamlit deployment

---

## Option A: Run the Live Full-Stack Web App (Node.js)

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. On first launch, create your Administrator account in the setup form (optionally loading the 5-branch, 6-product, 90-day demonstration dataset).

---

## Option B: Run the Python + Streamlit Edition

1. Install Python 3.10+ and create a virtual environment:

```bash
python -m venv .venv
source .venv/bin/activate   # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

2. Launch Streamlit:

```bash
streamlit run python_streamlit/app.py
```

---

## Deploying Online

### Deploy Python/Streamlit to Streamlit Community Cloud (Free)
1. Push this repository to a **public GitHub repository** (single `main` branch, under 10 MB).
2. Sign in at `https://share.streamlit.io` with GitHub.
3. Click **New app**, select your repository and branch `main`, and set the main file path to `python_streamlit/app.py`.
4. Click **Deploy** to get a public URL.

### Deploy Full-Stack Web App (Render / Railway / Cloud Run)
1. Set environment variable `ADMIN_PASSCODE` (optional override) and `PORT=3000`.
2. Build command: `npm install && npm run build`
3. Start command: `npm start`

---

## Uploading to GitHub (Single Branch, < 10 MB)

```bash
git init
git branch -M main
git add .
git commit -m "Initial TrackFlow hackathon submission"
git remote add origin https://github.com/<your-username>/trackflow.git
git push -u origin main
```

`.gitignore` automatically excludes `node_modules/`, `.venv/`, `dist/`, `.env*`, and local SQLite `.db` files.
