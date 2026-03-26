// ─────────────────────────────────────────────
// NEXUS OS · MAIN APPLICATION
// ─────────────────────────────────────────────

import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

// ─────────────────────────────────────────────
// CONFIG
// ─────────────────────────────────────────────
const API = '/api';
const POLL_MS = 2500;

// ─────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────
let containers = [];
let currentFilter = 'all';
let currentLogLevel = 'ALL';
let logAutoScroll = true;
let netHistory = { rx: new Array(20).fill(0), tx: new Array(20).fill(0) };
let cpuHistory = new Array(20).fill(0);
let memHistory = new Array(20).fill(0);
let conHistory = new Array(20).fill(0);
let currentPage = 'dashboard';

// Chart instances
let netChart, cpuGauge, memDonut;
let sparkContainers, sparkCpu, sparkMem, sparkNet;

// ─────────────────────────────────────────────
// LOADING ANIMATION
// ─────────────────────────────────────────────
const LOAD_STEPS = [
  'Initializing Docker runtime...',
  'Pulling container manifests...',
  'Establishing network bridges...',
  'Mounting volume layers...',
  'Starting health checks...',
  'Connecting to orchestrator...',
  'All systems operational ✓',
];

async function runLoader() {
  const bar = document.getElementById('loader-bar');
  const status = document.getElementById('loader-status');

  for (let i = 0; i < LOAD_STEPS.length; i++) {
    status.textContent = LOAD_STEPS[i];
    bar.style.width = `${((i + 1) / LOAD_STEPS.length) * 100}%`;
    await sleep(320 + Math.random() * 180);
  }

  await sleep(400);
  document.getElementById('loading-screen').classList.add('fade-out');
  await sleep(600);
  document.getElementById('loading-screen').style.display = 'none';
  document.getElementById('app').classList.remove('hidden');

  initApp();
}

// ─────────────────────────────────────────────
// PARTICLES
// ─────────────────────────────────────────────
function initParticles() {
  const canvas = document.getElementById('particle-canvas');
  const ctx = canvas.getContext('2d');
  let W, H, particles;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createParticles() {
    particles = Array.from({ length: 80 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.5 + 0.3,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      opacity: Math.random() * 0.5 + 0.1,
    }));
  }

  let frame;
  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const p of particles) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = W;
      if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H;
      if (p.y > H) p.y = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,212,255,${p.opacity})`;
      ctx.fill();
    }

    // Draw lines between close particles
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 100) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(0,212,255,${0.08 * (1 - dist / 100)})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }

    frame = requestAnimationFrame(draw);
  }

  resize();
  createParticles();
  draw();
  window.addEventListener('resize', () => { resize(); createParticles(); });
}

// ─────────────────────────────────────────────
// CHARTS INIT
// ─────────────────────────────────────────────
function initCharts() {
  const ch = { responsive: false, animation: false, plugins: { legend: { display: false }, tooltip: { enabled: false } } };
  const labels = Array.from({ length: 20 }, (_, i) => i);

  function sparkline(id, color, data) {
    return new Chart(document.getElementById(id).getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [{ data, borderColor: color, borderWidth: 1.5, fill: true,
          backgroundColor: hexToRgba(color, 0.12), tension: 0.4, pointRadius: 0 }],
      },
      options: { ...ch, scales: { x: { display: false }, y: { display: false } } },
    });
  }

  sparkContainers = sparkline('spark-containers', '#00d4ff', [...conHistory]);
  sparkCpu        = sparkline('spark-cpu',        '#7b2fff', [...cpuHistory]);
  sparkMem        = sparkline('spark-mem',        '#3b82f6', [...memHistory]);
  sparkNet        = sparkline('spark-net',        '#22d3a5', [...netHistory.rx]);

  // CPU Gauge (half donut)
  cpuGauge = new Chart(document.getElementById('cpu-gauge').getContext('2d'), {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [0, 100],
        backgroundColor: ['rgba(0,212,255,0.9)', 'rgba(255,255,255,0.05)'],
        borderWidth: 0,
        circumference: 180,
        rotation: -90,
      }],
    },
    options: {
      responsive: false, animation: { duration: 600 },
      cutout: '78%',
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
    },
  });

  // Memory Donut
  memDonut = new Chart(document.getElementById('mem-donut').getContext('2d'), {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [25, 10, 10, 55],
        backgroundColor: ['rgba(0,212,255,0.85)', 'rgba(123,47,255,0.85)', 'rgba(59,130,246,0.85)', 'rgba(255,255,255,0.06)'],
        borderWidth: 0,
        borderRadius: 4,
      }],
    },
    options: {
      responsive: false, animation: { duration: 600 },
      cutout: '72%',
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
    },
  });

  // Network Line Chart
  const netLabels = Array.from({ length: 20 }, (_, i) => `${i * 2}s`);
  netChart = new Chart(document.getElementById('net-chart').getContext('2d'), {
    type: 'line',
    data: {
      labels: netLabels,
      datasets: [
        {
          label: 'RX (Download)',
          data: [...netHistory.rx],
          borderColor: '#00d4ff',
          backgroundColor: 'rgba(0,212,255,0.06)',
          borderWidth: 2, tension: 0.4, pointRadius: 0, fill: true,
        },
        {
          label: 'TX (Upload)',
          data: [...netHistory.tx],
          borderColor: '#7b2fff',
          backgroundColor: 'rgba(123,47,255,0.04)',
          borderWidth: 2, tension: 0.4, pointRadius: 0, fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', font: { size: 10 }, maxTicksLimit: 6 } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', font: { size: 10 } }, suggestedMin: 0, suggestedMax: 500 },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(13,21,48,0.95)',
          borderColor: 'rgba(0,212,255,0.2)', borderWidth: 1,
          titleColor: '#00d4ff', bodyColor: '#94a3b8',
        },
      },
    },
  });
}

// ─────────────────────────────────────────────
// DATA FETCH & UPDATE
// ─────────────────────────────────────────────
async function fetchSystem() {
  try {
    const [sys, ctrs, logs, alerts] = await Promise.all([
      fetchJson(`${API}/system`),
      fetchJson(`${API}/containers`),
      fetchJson(`${API}/logs?limit=60&level=${currentLogLevel === 'ALL' ? '' : currentLogLevel}`),
      fetchJson(`${API}/alerts`),
    ]);

    containers = ctrs;
    updateDashboard(sys, ctrs);
    updateContainerGrid(ctrs);
    updateLogs(logs);
    updateAlerts(alerts);
    updateDockerVersion(sys.dockerVersion);
  } catch (e) {
    console.warn('Fetch error (running in dev mode?)', e.message);
  }
}

function updateDashboard(sys, ctrs) {
  const running = ctrs.filter(c => c.status === 'running').length;
  const stopped = ctrs.filter(c => c.status === 'stopped').length;

  // Stat cards
  document.getElementById('stat-containers-val').textContent = ctrs.length;
  document.getElementById('stat-running').textContent = running;
  document.getElementById('stat-stopped').textContent = stopped;
  document.getElementById('running-badge').textContent = running;

  const cpuPct = parseFloat(sys.cpu.usage);
  document.getElementById('stat-cpu-val').textContent = `${cpuPct.toFixed(1)}%`;

  const memUsedGb = (sys.memory.used / 1024).toFixed(1);
  const memTotalGb = (sys.memory.total / 1024).toFixed(1);
  document.getElementById('stat-mem-val').textContent = `${memUsedGb} GB`;
  document.getElementById('stat-mem-sub').textContent = `of ${memTotalGb} GB total`;

  const rx = parseFloat(sys.network.rx);
  const tx = parseFloat(sys.network.tx);
  document.getElementById('stat-net-val').textContent = `${rx.toFixed(0)} Mbps`;
  document.getElementById('stat-net-sub').textContent = `↑ ${tx.toFixed(0)} · ↓ ${rx.toFixed(0)} Mbps`;

  // Update histories
  cpuHistory.push(cpuPct); cpuHistory.shift();
  memHistory.push((sys.memory.used / sys.memory.total) * 100); memHistory.shift();
  conHistory.push(running); conHistory.shift();

  const newRx = rx + (Math.random() - 0.5) * 80;
  const newTx = tx + (Math.random() - 0.5) * 40;
  netHistory.rx.push(Math.max(0, newRx)); netHistory.rx.shift();
  netHistory.tx.push(Math.max(0, newTx)); netHistory.tx.shift();

  // Update sparklines
  [sparkContainers, sparkCpu, sparkMem, sparkNet].forEach((ch, i) => {
    const data = [conHistory, cpuHistory, memHistory, netHistory.rx][i];
    ch.data.datasets[0].data = [...data];
    ch.update('none');
  });

  // Gauge
  const userPct = cpuPct * 0.65;
  const sysPct  = cpuPct * 0.25;
  const ioPct   = cpuPct * 0.10;

  cpuGauge.data.datasets[0].data = [cpuPct, 100 - cpuPct];
  const gaugeColor = cpuPct > 80 ? '#ff4466' : cpuPct > 60 ? '#f59e0b' : '#00d4ff';
  cpuGauge.data.datasets[0].backgroundColor[0] = gaugeColor;
  cpuGauge.update();
  document.getElementById('gauge-cpu-val').textContent = `${cpuPct.toFixed(1)}%`;
  document.getElementById('gauge-cpu-val').style.color = gaugeColor;

  document.getElementById('cpu-user').style.width = `${userPct}%`;
  document.getElementById('cpu-sys').style.width  = `${sysPct}%`;
  document.getElementById('cpu-io').style.width   = `${ioPct}%`;
  document.getElementById('cpu-user-val').textContent = `${userPct.toFixed(1)}%`;
  document.getElementById('cpu-sys-val').textContent  = `${sysPct.toFixed(1)}%`;
  document.getElementById('cpu-io-val').textContent   = `${ioPct.toFixed(1)}%`;

  // Memory donut
  const containerMem = sys.memory.used * 0.7;
  const systemMem    = sys.memory.used * 0.15;
  const cacheMem     = sys.memory.used * 0.15;
  const freeMem      = sys.memory.total - sys.memory.used;
  memDonut.data.datasets[0].data = [containerMem, systemMem, cacheMem, freeMem];
  memDonut.update();
  document.getElementById('donut-mem-val').textContent = `${memUsedGb} GB`;

  // Network chart
  netChart.data.datasets[0].data = [...netHistory.rx];
  netChart.data.datasets[1].data = [...netHistory.tx];
  netChart.update('none');
  document.getElementById('net-rx').textContent = `${newRx.toFixed(1)} Mbps`;
  document.getElementById('net-tx').textContent = `${newTx.toFixed(1)} Mbps`;

  // Quick container list
  renderQuickContainers(ctrs.slice(0, 6));
}

function renderQuickContainers(ctrs) {
  const el = document.getElementById('container-quick-list');
  el.innerHTML = ctrs.map(c => {
    const uptime = formatUptime(c.uptime);
    const cpuColor = c.cpu > 70 ? 'var(--red)' : c.cpu > 40 ? 'var(--yellow)' : 'var(--cyan)';
    return `
      <div class="qc-row" onclick="openContainerModal('${c.id}')">
        <div class="qc-status-dot" style="background:${statusColor(c.status)};box-shadow:0 0 6px ${statusColor(c.status)}"></div>
        <div>
          <div class="qc-name">${c.name}</div>
          <div class="cpu-bar-small"><div class="cpu-bar-fill" style="width:${c.cpu}%;background:linear-gradient(90deg,${cpuColor},var(--purple))"></div></div>
        </div>
        <div class="qc-image">${c.image}</div>
        <div class="qc-cpu" style="color:${cpuColor}">${c.cpu.toFixed(1)}%</div>
        <div class="qc-mem">${c.memory.toFixed(0)} MB</div>
        <div class="qc-badge ${c.status}">${c.status}</div>
        <div class="qc-uptime text-dim">${uptime}</div>
      </div>`;
  }).join('');
}

function updateContainerGrid(ctrs) {
  const search = document.getElementById('container-search')?.value?.toLowerCase() || '';
  const filtered = ctrs.filter(c => {
    const matchFilter = currentFilter === 'all' || c.status === currentFilter;
    const matchSearch = !search || c.name.includes(search) || c.image.includes(search);
    return matchFilter && matchSearch;
  });

  const el = document.getElementById('containers-grid');
  if (!el) return;

  el.innerHTML = filtered.map(c => {
    const cpuW = Math.min(100, c.cpu).toFixed(1);
    const memW = Math.min(100, (c.memory / 900) * 100).toFixed(1);
    const cpuColor = c.cpu > 70 ? 'var(--red)' : c.cpu > 40 ? 'var(--yellow)' : 'var(--cyan)';

    return `
      <div class="container-card ${c.status}">
        <div class="cc-header">
          <div>
            <div class="cc-name">${c.name}</div>
            <div class="cc-image">${c.image}</div>
          </div>
          <span class="qc-badge ${c.status}">${c.status}</span>
        </div>

        <div class="cc-metrics">
          <div class="cc-metric">
            <div class="cc-metric-label">CPU</div>
            <div class="cc-metric-val" style="color:${cpuColor}">${c.cpu.toFixed(1)}%</div>
            <div class="cc-bar"><div class="cc-bar-fill" style="width:${cpuW}%;background:linear-gradient(90deg,${cpuColor},var(--purple))"></div></div>
          </div>
          <div class="cc-metric">
            <div class="cc-metric-label">Memory</div>
            <div class="cc-metric-val">${c.memory.toFixed(0)} MB</div>
            <div class="cc-bar"><div class="cc-bar-fill mem" style="width:${memW}%"></div></div>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div class="replicas-chip">
            ${Array.from({length: Math.min(c.replicas, 5)}, () => '<span class="rep-dot"></span>').join('')}
            <span style="margin-left:4px">${c.replicas} replica${c.replicas !== 1 ? 's' : ''}</span>
          </div>
          <div class="cc-actions">
            ${c.status !== 'running' ? `<button class="cc-btn success" onclick="containerAction('${c.id}','start',event)">Start</button>` : ''}
            ${c.status === 'running' ? `<button class="cc-btn" onclick="containerAction('${c.id}','restart',event)">↺</button>` : ''}
            ${c.status === 'running' ? `<button class="cc-btn" onclick="containerAction('${c.id}','pause',event)">⏸</button>` : ''}
            ${c.status !== 'stopped' ? `<button class="cc-btn danger" onclick="containerAction('${c.id}','stop',event)">Stop</button>` : ''}
          </div>
        </div>

        <div class="cc-footer">
          <div class="cc-port"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg> ${c.port}</div>
          <div class="cc-uptime">${formatUptime(c.uptime)}</div>
        </div>
      </div>`;
  }).join('');

  if (filtered.length === 0) {
    el.innerHTML = '<div class="loading-placeholder">No containers match the filter.</div>';
  }
}

// ─────────────────────────────────────────────
// LOGS
// ─────────────────────────────────────────────
let lastLogIds = new Set();

function updateLogs(logs) {
  const terminal = document.getElementById('log-terminal');
  if (!terminal) return;

  const newLogs = logs.filter(l => !lastLogIds.has(l.id));
  if (newLogs.length === 0) return;

  newLogs.reverse().forEach(log => {
    lastLogIds.add(log.id);
    const time = new Date(log.timestamp).toLocaleTimeString();
    const entry = document.createElement('div');
    entry.className = `log-entry ${log.level}`;
    entry.innerHTML = `
      <span class="log-ts">${time}</span>
      <span class="log-level ${log.level}">${log.level}</span>
      <span class="log-service">${log.service}</span>
      <span class="log-msg">${log.message}</span>`;
    terminal.appendChild(entry);
  });

  // Keep max 200 entries
  while (terminal.children.length > 201) {
    terminal.removeChild(terminal.children[1]);
  }

  if (logAutoScroll) {
    terminal.scrollTop = terminal.scrollHeight;
  }
}

// ─────────────────────────────────────────────
// ALERTS
// ─────────────────────────────────────────────
function updateAlerts(alerts) {
  const countEl = document.getElementById('alert-count');
  const critAlerts = alerts.filter(a => a.type === 'critical' || a.type === 'warning');
  countEl.textContent = critAlerts.length;
  countEl.style.display = critAlerts.length > 0 ? 'flex' : 'none';
}

function updateDockerVersion(ver) {
  document.getElementById('docker-version').textContent = `v${ver}`;
}

// ─────────────────────────────────────────────
// CONTAINER ACTIONS
// ─────────────────────────────────────────────
window.containerAction = async (id, action, event) => {
  event?.stopPropagation();
  const c = containers.find(x => x.id === id);
  if (!c) return;

  try {
    const res = await fetch(`${API}/containers/${id}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) throw new Error('Action failed');
    const data = await res.json();

    // Update local state
    const idx = containers.findIndex(x => x.id === id);
    if (idx > -1) containers[idx] = data.container;

    const icons = { start: '▶', stop: '⏹', restart: '↺', pause: '⏸' };
    showToast(`${icons[action] || ''} ${c.name} → ${action}ed`, 'success');
    updateContainerGrid(containers);
  } catch {
    showToast(`Failed to ${action} ${c?.name || 'container'}`, 'error');
  }
};

window.openContainerModal = (id) => {
  const c = containers.find(x => x.id === id);
  if (!c) return;

  document.getElementById('modal-title').textContent = c.name;
  document.getElementById('modal-body').innerHTML = `
    <div class="modal-detail-grid">
      <div class="mdt"><div class="mdt-label">Image</div><div class="mdt-val">${c.image}</div></div>
      <div class="mdt"><div class="mdt-label">Status</div><div class="mdt-val" style="color:${statusColor(c.status)}">${c.status.toUpperCase()}</div></div>
      <div class="mdt"><div class="mdt-label">CPU Usage</div><div class="mdt-val">${c.cpu.toFixed(2)}%</div></div>
      <div class="mdt"><div class="mdt-label">Memory</div><div class="mdt-val">${c.memory.toFixed(0)} MB</div></div>
      <div class="mdt"><div class="mdt-label">Port Mapping</div><div class="mdt-val">${c.port}</div></div>
      <div class="mdt"><div class="mdt-label">Replicas</div><div class="mdt-val">${c.replicas}</div></div>
      <div class="mdt"><div class="mdt-label">Uptime</div><div class="mdt-val">${formatUptime(c.uptime)}</div></div>
      <div class="mdt"><div class="mdt-label">Container ID</div><div class="mdt-val" style="font-size:0.7rem">${c.id.slice(0,8)}...</div></div>
    </div>
    <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
      ${c.status !== 'running' ? `<button class="btn-sm" onclick="containerAction('${c.id}','start',event);closeModal()">▶ Start</button>` : ''}
      ${c.status === 'running' ? `<button class="btn-sm" onclick="containerAction('${c.id}','restart',event);closeModal()">↺ Restart</button>` : ''}
      ${c.status === 'running' ? `<button class="btn-sm" onclick="containerAction('${c.id}','pause',event);closeModal()">⏸ Pause</button>` : ''}
      ${c.status !== 'stopped' ? `<button class="btn-sm" onclick="containerAction('${c.id}','stop',event);closeModal()" style="color:var(--red)">⏹ Stop</button>` : ''}
    </div>`;
  document.getElementById('modal-overlay').classList.remove('hidden');
};

window.closeModal = () => {
  document.getElementById('modal-overlay').classList.add('hidden');
};

// ─────────────────────────────────────────────
// TERMINAL SIMULATION
// ─────────────────────────────────────────────
const TERMINAL_COMMANDS = {
  'docker ps': (ctrs) => {
    const header = 'CONTAINER ID   IMAGE                   STATUS    PORTS             NAMES';
    const rows = ctrs.map(c =>
      `${c.id.slice(0,12)}   ${c.image.padEnd(24)}${c.status.padEnd(10)}${c.port.padEnd(18)}${c.name}`
    ).join('\n');
    return header + '\n' + rows;
  },
  'docker images': () => {
    return `REPOSITORY          TAG         IMAGE ID       SIZE\nnexus/api           2.1.0       a1b2c3d4e5f6   182MB\nnexus/web           2.1.0       b2c3d4e5f6a1   94MB\nnexus/worker        2.0.1       c3d4e5f6a1b2   156MB\nnexus/gateway       1.5.0       d4e5f6a1b2c3   128MB\nredis               7-alpine    e5f6a1b2c3d4   32MB\npostgres            15-alpine   f6a1b2c3d4e5   234MB\nnginx               1.25-alpine a1b2c3d4e5f6   24MB`;
  },
  'docker stats --no-stream': (ctrs) => {
    const header = 'CONTAINER ID   NAME              CPU %    MEM USAGE / LIMIT    NET I/O';
    const rows = ctrs.filter(c => c.status === 'running').map(c =>
      `${c.id.slice(0,12)}   ${c.name.padEnd(18)}${c.cpu.toFixed(2).padEnd(9)}${c.memory.toFixed(0)}MB / 2GB        `
    ).join('\n');
    return header + '\n' + rows;
  },
  'docker network ls': () =>
    `NETWORK ID     NAME              DRIVER    SCOPE\n1a2b3c4d5e6f   nexus-net         bridge    local\n2b3c4d5e6f7a   host              host      local\n3c4d5e6f7a8b   none              null      local`,
  'docker volume ls': () =>
    `DRIVER    VOLUME NAME\nlocal     nexus_db_data\nlocal     nexus_redis_data\nlocal     nexus_logs`,
  'docker-compose ps': (ctrs) => {
    const header = 'NAME                SERVICE          STATUS          PORTS';
    const rows = ctrs.map(c =>
      `${c.name.padEnd(20)}${c.name.replace('nexus-','').padEnd(17)}${c.status.padEnd(16)}${c.port}`
    ).join('\n');
    return header + '\n' + rows;
  },
  'docker info': () =>
    `Containers: 8\n Running: 6\n Paused: 1\n Stopped: 1\nImages: 7\nServer Version: 24.0.5\nStorage Driver: overlay2\nLogging Driver: json-file\nCgroup Driver: systemd\nCPUs: 8\nTotal Memory: 16GiB\nDocker Root Dir: /var/lib/docker\nCompose Version: 2.21.0`,
  'help': () =>
    `Available commands:\n  docker ps                 List running containers\n  docker images             List images\n  docker stats --no-stream  Container resource usage\n  docker network ls         List networks\n  docker volume ls          List volumes\n  docker-compose ps         Compose services\n  docker info               System info\n  clear                     Clear terminal\n  help                      Show this message`,
  'clear': () => '__CLEAR__',
};

function initTerminal() {
  const input = document.getElementById('terminal-input');
  const body = document.getElementById('terminal-body');

  let history = [];
  let historyIdx = -1;

  // Type out initial docker ps
  setTimeout(() => {
    if (containers.length > 0) {
      const output = TERMINAL_COMMANDS['docker ps'](containers);
      appendTermOutput(output);
    }
  }, 500);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') {
      historyIdx = Math.min(historyIdx + 1, history.length - 1);
      input.value = history[historyIdx] || '';
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      historyIdx = Math.max(historyIdx - 1, -1);
      input.value = historyIdx === -1 ? '' : history[historyIdx];
      e.preventDefault();
    } else if (e.key === 'Enter') {
      const cmd = input.value.trim();
      if (!cmd) return;

      history.unshift(cmd);
      historyIdx = -1;
      input.value = '';

      // Echo command
      const line = document.createElement('div');
      line.className = 'term-line';
      line.innerHTML = `<span class="t-prompt">nexus@docker</span>:<span class="t-path">~</span>$ <span class="t-cmd">${escHtml(cmd)}</span>`;
      body.appendChild(line);

      // Execute
      const fn = TERMINAL_COMMANDS[cmd.toLowerCase()];
      if (fn) {
        const result = fn(containers);
        if (result === '__CLEAR__') {
          body.innerHTML = '';
        } else {
          appendTermOutput(result);
        }
      } else if (cmd.startsWith('docker ')) {
        appendTermOutput(`Error: unknown docker command "${cmd.split(' ').slice(1).join(' ')}"`, true);
      } else {
        appendTermOutput(`bash: ${escHtml(cmd)}: command not found\nType 'help' for available commands.`, true);
      }

      body.scrollTop = body.scrollHeight;
    }
  });
}

function appendTermOutput(text, isError = false) {
  const body = document.getElementById('terminal-body');
  const pre = document.createElement('div');
  pre.className = isError ? 't-output t-error' : 't-output';
  pre.textContent = text;
  body.appendChild(pre);
  body.scrollTop = body.scrollHeight;
}

// ─────────────────────────────────────────────
// NAVIGATION
// ─────────────────────────────────────────────
window.switchPage = (page) => {
  currentPage = page;

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

  document.getElementById(`page-${page}`)?.classList.add('active');
  document.getElementById(`nav-${page}`)?.classList.add('active');

  const crumbs = { dashboard: '/ dashboard', containers: '/ containers', logs: '/ logs', terminal: '/ terminal' };
  document.getElementById('breadcrumb').textContent = crumbs[page] || `/ ${page}`;

  if (page === 'containers') updateContainerGrid(containers);
  if (page === 'terminal') document.getElementById('terminal-input')?.focus();
};

// ─────────────────────────────────────────────
// TOAST
// ─────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type]}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 320);
  }, 3200);
}

// ─────────────────────────────────────────────
// CLOCK
// ─────────────────────────────────────────────
function updateClock() {
  const el = document.getElementById('sys-time');
  if (el) el.textContent = new Date().toLocaleTimeString('en-US', { hour12: false });
}

// ─────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────
async function initApp() {
  initParticles();
  initCharts();

  // Navigation
  document.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => switchPage(btn.dataset.page));
  });

  // Filter chips
  document.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      updateContainerGrid(containers);
    });
  });

  // Log level chips
  document.querySelectorAll('[data-level]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-level]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentLogLevel = btn.dataset.level;
    });
  });

  // Container search
  document.getElementById('container-search')?.addEventListener('input', () => {
    updateContainerGrid(containers);
  });

  // Auto scroll
  document.getElementById('log-autoscroll')?.addEventListener('change', (e) => {
    logAutoScroll = e.target.checked;
  });

  // Clear logs
  document.getElementById('clear-logs-btn')?.addEventListener('click', () => {
    const terminal = document.getElementById('log-terminal');
    while (terminal.children.length > 1) terminal.removeChild(terminal.lastChild);
    lastLogIds.clear();
  });

  // Refresh
  document.getElementById('refresh-btn')?.addEventListener('click', () => {
    fetchSystem();
    showToast('Data refreshed', 'info');
  });

  // Modal close
  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Terminal
  initTerminal();

  // Clock
  updateClock();
  setInterval(updateClock, 1000);

  // Initial fetch + polling
  await fetchSystem();
  setInterval(fetchSystem, POLL_MS);

  showToast('NexusOS connected · Docker Engine v24.0.5', 'success');
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function statusColor(status) {
  return { running: '#22d3a5', stopped: '#ff4466', paused: '#f59e0b' }[status] || '#94a3b8';
}

function formatUptime(seconds) {
  if (!seconds) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function hexToRgba(hex, a) {
  const m = hex.match(/[\da-f]{2}/gi);
  if (!m) return `rgba(0,0,0,${a})`;
  return `rgba(${parseInt(m[0],16)},${parseInt(m[1],16)},${parseInt(m[2],16)},${a})`;
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ─────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────
runLoader();
