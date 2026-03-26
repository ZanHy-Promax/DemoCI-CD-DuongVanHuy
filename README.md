# NexusOS · Docker Control Center

<div align="center">

![NexusOS Banner](https://img.shields.io/badge/NexusOS-Docker%20Demo-00d4ff?style=for-the-badge&logo=docker)
![Version](https://img.shields.io/badge/version-2.1.0-7b2fff?style=for-the-badge)
![Node](https://img.shields.io/badge/node-20%20alpine-green?style=for-the-badge&logo=node.js)

**A futuristic Docker management dashboard** · Built for impressive demos

</div>

---

## ✨ Features

| Feature | Description |
|---|---|
| 🎨 **Cyberpunk UI** | Neon colors, glassmorphism, glow effects |
| ⚡ **Particle BG** | Animated starfield/network background |
| 📊 **Real-time Metrics** | CPU gauge, memory donut, network chart |
| 🐳 **Container Management** | Start / Stop / Restart / Pause containers |
| 📋 **Live Log Stream** | Auto-scrolling color-coded logs |
| 💻 **Terminal Emulator** | Interactive docker CLI simulation |
| 📱 **4 Pages** | Dashboard · Containers · Logs · Terminal |
| 🔄 **Auto-polling** | Data refreshes every 2.5 seconds |

---

## 🚀 Quick Start

### Option 1 · Docker Compose (Recommended)

```bash
cd nexus-os
docker-compose up --build
```

Then open: **http://localhost:3001**

### Option 2 · Docker only

```bash
cd nexus-os
docker build -t nexus-os:2.1.0 .
docker run -d -p 3001:3001 --name nexus-os nexus-os:2.1.0
```

### Option 3 · Local Development

```bash
# Terminal 1 — Backend
cd nexus-os/backend
npm install
npm start

# Terminal 2 — Frontend
cd nexus-os/frontend
npm install
npm run dev
```

Frontend dev server: http://localhost:5173  
Backend API: http://localhost:3001

---

## 📁 Project Structure

```
nexus-os/
├── Dockerfile              # Multi-stage build
├── docker-compose.yml      # Compose config
├── README.md
│
├── backend/
│   ├── package.json
│   └── src/
│       └── server.js       # Express API server
│
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html          # App shell
    └── src/
        ├── style.css       # Complete design system
        └── main.js         # App logic + charts
```

---

## 🛠 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/system` | System metrics overview |
| GET | `/api/containers` | All containers list |
| POST | `/api/containers/:id/action` | Container action (start/stop/restart/pause) |
| GET | `/api/logs?limit=50&level=INFO` | System logs |
| GET | `/api/alerts` | Active alerts |
| GET | `/api/metrics/history` | Historical metrics |

---

## 🎨 Tech Stack

- **Frontend**: Vanilla HTML/CSS/JS + Chart.js (via Vite)
- **Backend**: Node.js + Express
- **Data**: In-memory simulation (no database needed)
- **Docker**: Multi-stage build · Alpine Linux · Non-root user

---

## 🐳 Docker Details

| Setting | Value |
|---|---|
| Base Image | `node:20-alpine` |
| Build Stages | 3 (frontend, backend-deps, production) |
| Exposed Port | `3001` |
| Health Check | `/api/health` every 15s |
| User | Non-root (`nexus`) |
| Restart Policy | `unless-stopped` |

---

## 📸 Pages

- **Dashboard** — Live stats, CPU gauge, memory donut, network chart, container overview
- **Containers** — Card grid with search/filter, start/stop/restart controls
- **Logs** — Color-coded live log terminal with level filtering
- **Terminal** — Simulated Docker CLI (`docker ps`, `docker stats`, `docker info`, etc.)

---

<div align="center">
Made for demo purposes · Perfect for portfolio & presentations
</div>
