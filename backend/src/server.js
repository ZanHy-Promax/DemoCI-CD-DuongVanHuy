const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ─────────────────────────────────────────────
// IN-MEMORY STATE
// ─────────────────────────────────────────────
let containers = [
  { id: uuidv4(), name: 'nexus-api',      image: 'nexus/api:2.1.0',      status: 'running', cpu: 12.4, memory: 245, uptime: 86400, port: '3001:3001', replicas: 3 },
  { id: uuidv4(), name: 'nexus-frontend', image: 'nexus/web:2.1.0',      status: 'running', cpu: 4.2,  memory: 128, uptime: 86350, port: '80:80',     replicas: 2 },
  { id: uuidv4(), name: 'nexus-redis',    image: 'redis:7-alpine',        status: 'running', cpu: 1.1,  memory: 32,  uptime: 86400, port: '6379:6379', replicas: 1 },
  { id: uuidv4(), name: 'nexus-db',       image: 'postgres:15-alpine',    status: 'running', cpu: 8.7,  memory: 512, uptime: 86400, port: '5432:5432', replicas: 1 },
  { id: uuidv4(), name: 'nexus-nginx',    image: 'nginx:1.25-alpine',     status: 'running', cpu: 0.8,  memory: 16,  uptime: 86200, port: '443:443',   replicas: 1 },
  { id: uuidv4(), name: 'nexus-monitor',  image: 'nexus/monitor:1.0.0',   status: 'stopped', cpu: 0,    memory: 0,   uptime: 0,     port: '9090:9090', replicas: 0 },
  { id: uuidv4(), name: 'nexus-worker',   image: 'nexus/worker:2.0.1',    status: 'running', cpu: 22.3, memory: 384, uptime: 43200, port: '—',         replicas: 4 },
  { id: uuidv4(), name: 'nexus-gateway',  image: 'nexus/gateway:1.5.0',   status: 'paused',  cpu: 0,    memory: 96,  uptime: 72000, port: '8080:8080', replicas: 1 },
];

const logMessages = [
  { level: 'INFO',  text: 'Container health check passed',            service: 'nexus-api'      },
  { level: 'INFO',  text: 'New WebSocket connection established',     service: 'nexus-gateway'  },
  { level: 'WARN',  text: 'Memory usage approaching threshold 80%',   service: 'nexus-worker'   },
  { level: 'INFO',  text: 'Database connection pool: 12/50 active',   service: 'nexus-db'       },
  { level: 'INFO',  text: 'Cache hit ratio: 94.7%',                   service: 'nexus-redis'    },
  { level: 'ERROR', text: 'Retry limit exceeded on job queue #4421',  service: 'nexus-worker'   },
  { level: 'INFO',  text: 'SSL certificate renewed successfully',     service: 'nexus-nginx'    },
  { level: 'INFO',  text: 'Deployment pipeline completed in 42s',     service: 'nexus-api'      },
  { level: 'WARN',  text: 'Rate limit triggered for IP 192.168.1.45', service: 'nexus-gateway'  },
  { level: 'INFO',  text: 'Auto-scaling: spawning worker replica',    service: 'nexus-worker'   },
  { level: 'INFO',  text: 'Backup snapshot created successfully',     service: 'nexus-db'       },
  { level: 'ERROR', text: 'Container nexus-monitor exited (code 1)',  service: 'nexus-monitor'  },
  { level: 'INFO',  text: 'Request processed: POST /api/v2/events',   service: 'nexus-api'      },
  { level: 'WARN',  text: 'Disk I/O latency spike detected: 340ms',   service: 'nexus-db'       },
  { level: 'INFO',  text: 'Nginx upstream added: 10.0.0.25:3001',     service: 'nexus-nginx'    },
];

let logs = [];
let logIndex = 0;

// Seed initial logs
for (let i = 0; i < 20; i++) {
  const msg = logMessages[i % logMessages.length];
  logs.push({
    id: uuidv4(),
    timestamp: new Date(Date.now() - (20 - i) * 15000).toISOString(),
    level: msg.level,
    service: msg.service,
    message: msg.text,
  });
}

// ─────────────────────────────────────────────
// SIMULATION TICK
// ─────────────────────────────────────────────
setInterval(() => {
  // Update container metrics
  containers = containers.map(c => {
    if (c.status !== 'running') return c;
    return {
      ...c,
      cpu:    Math.max(0.5, Math.min(95, c.cpu + (Math.random() - 0.48) * 6)),
      memory: Math.max(10,  Math.min(900, c.memory + (Math.random() - 0.5) * 30)),
      uptime: c.uptime + 2,
    };
  });

  // Add a log entry periodically
  if (Math.random() > 0.3) {
    const msg = logMessages[logIndex % logMessages.length];
    logIndex++;
    logs.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      level: msg.level,
      service: msg.service,
      message: msg.text,
    });
    if (logs.length > 200) logs.shift();
  }
}, 2000);

// ─────────────────────────────────────────────
// API ROUTES
// ─────────────────────────────────────────────

// Health
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '2.1.0', timestamp: new Date().toISOString() });
});

// System overview
app.get('/api/system', (req, res) => {
  const running = containers.filter(c => c.status === 'running');
  const totalCpu = running.reduce((sum, c) => sum + c.cpu, 0) / Math.max(running.length, 1);
  const totalMemory = running.reduce((sum, c) => sum + c.memory, 0);

  res.json({
    containers: { total: containers.length, running: running.length, stopped: containers.filter(c => c.status === 'stopped').length, paused: containers.filter(c => c.status === 'paused').length },
    cpu: { usage: totalCpu.toFixed(1), cores: 8, model: 'Intel Xeon E5-2690 v4' },
    memory: { used: totalMemory, total: 16384, unit: 'MB' },
    network: { rx: (Math.random() * 500 + 100).toFixed(1), tx: (Math.random() * 200 + 50).toFixed(1), unit: 'Mbps' },
    disk: { used: 47.3, total: 256, unit: 'GB' },
    uptime: 864000,
    dockerVersion: '24.0.5',
    composeVersion: '2.21.0',
    nodeEnv: process.env.NODE_ENV || 'production',
  });
});

// Containers list
app.get('/api/containers', (req, res) => {
  res.json(containers);
});

// Container action (start/stop/restart/pause)
app.post('/api/containers/:id/action', (req, res) => {
  const { id } = req.params;
  const { action } = req.body;
  const idx = containers.findIndex(c => c.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Container not found' });

  const c = { ...containers[idx] };

  if (action === 'start') {
    c.status = 'running';
    c.cpu = Math.random() * 10 + 2;
    c.memory = Math.random() * 100 + 50;
    c.uptime = 0;
    c.replicas = Math.max(1, c.replicas);
  } else if (action === 'stop') {
    c.status = 'stopped';
    c.cpu = 0;
    c.memory = 0;
    c.uptime = 0;
    c.replicas = 0;
  } else if (action === 'restart') {
    c.status = 'running';
    c.uptime = 0;
    c.cpu = Math.random() * 10 + 2;
  } else if (action === 'pause') {
    c.status = 'paused';
    c.cpu = 0;
  } else {
    return res.status(400).json({ error: 'Unknown action' });
  }

  containers[idx] = c;

  logs.push({
    id: uuidv4(),
    timestamp: new Date().toISOString(),
    level: 'INFO',
    service: c.name,
    message: `Container ${action} action executed successfully`,
  });

  res.json({ success: true, container: c });
});

// Logs
app.get('/api/logs', (req, res) => {
  const { limit = 50, level } = req.query;
  let result = [...logs].reverse();
  if (level && level !== 'ALL') result = result.filter(l => l.level === level);
  res.json(result.slice(0, parseInt(limit)));
});

// Alerts
app.get('/api/alerts', (req, res) => {
  const highCpuContainers = containers.filter(c => c.cpu > 70);
  const highMemContainers = containers.filter(c => c.memory > 700);
  const alerts = [
    ...highCpuContainers.map(c => ({ id: uuidv4(), type: 'warning', message: `High CPU on ${c.name}: ${c.cpu.toFixed(1)}%`, timestamp: new Date().toISOString() })),
    ...highMemContainers.map(c => ({ id: uuidv4(), type: 'critical', message: `High Memory on ${c.name}: ${c.memory.toFixed(0)}MB`, timestamp: new Date().toISOString() })),
  ];
  if (alerts.length === 0) alerts.push({ id: uuidv4(), type: 'success', message: 'All systems operational', timestamp: new Date().toISOString() });
  res.json(alerts);
});

// Metrics history (sparkline data)
app.get('/api/metrics/history', (req, res) => {
  const points = 20;
  const cpuHistory = Array.from({ length: points }, () => +(Math.random() * 40 + 10).toFixed(1));
  const memHistory = Array.from({ length: points }, () => +(Math.random() * 30 + 50).toFixed(1));
  const netHistory = Array.from({ length: points }, () => +(Math.random() * 300 + 100).toFixed(1));
  res.json({ cpu: cpuHistory, memory: memHistory, network: netHistory });
});

// Serve frontend in production
app.use(express.static(path.join(__dirname, '../../frontend/dist')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/dist/index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 NexusOS API running at http://localhost:${PORT}`);
  console.log(`   Environment : ${process.env.NODE_ENV || 'development'}`);
  console.log(`   Docker Mode : ${process.env.DOCKER ? 'YES' : 'NO'}\n`);
});
