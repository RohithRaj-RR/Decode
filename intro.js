/* =============================================================
   intro.js  —  Futuristic intro for Decode (no changes needed)
   ============================================================= */

(function () {
    const c = document.getElementById('intro-canvas');
    const ctx = c.getContext('2d');
    let W, H;

    function resize() { W = c.width = window.innerWidth; H = c.height = window.innerHeight; }
    resize();
    window.addEventListener('resize', resize);

    const rand = (a, b) => Math.random() * (b - a) + a;
    const nodes = Array.from({ length: 70 }, () => ({
        x: rand(0, 1), y: rand(0, 1),
        vx: rand(-0.0004, 0.0004), vy: rand(-0.0004, 0.0004),
        r: rand(0.8, 2.2), a: rand(0.1, 0.55), tw: rand(0, Math.PI * 2)
    }));

    let frame = 0;
    function tick() {
        frame++;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);

        const cx = W / 2, cy = H * 0.52;
        ctx.strokeStyle = 'rgba(0,229,255,0.055)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 22; i++) {
            const t = i / 22, tx = t * W, bx = cx + (tx - cx) * 3;
            ctx.beginPath(); ctx.moveTo(tx, 0); ctx.lineTo(bx, H); ctx.stroke();
        }
        for (let j = 1; j <= 12; j++) {
            const y = (j / 12) * H, sc = Math.pow(j / 12, .8);
            ctx.globalAlpha = sc * 0.2;
            ctx.beginPath(); ctx.moveTo(cx - cx * sc, y); ctx.lineTo(cx + (W - cx) * sc, y); ctx.stroke();
            ctx.globalAlpha = 1;
        }

        const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.45);
        hg.addColorStop(0, 'rgba(0,188,212,0.09)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);

        nodes.forEach(n => {
            n.x += n.vx; n.y += n.vy;
            if (n.x < 0) n.x = 1; if (n.x > 1) n.x = 0;
            if (n.y < 0) n.y = 1; if (n.y > 1) n.y = 0;
            n.tw += 0.016;
            const a = n.a * (0.4 + 0.6 * Math.sin(n.tw));
            ctx.fillStyle = `rgba(0,215,235,${a})`;
            ctx.beginPath(); ctx.arc(n.x * W, n.y * H, n.r, 0, Math.PI * 2); ctx.fill();
        });

        for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
            const dx = (nodes[i].x - nodes[j].x) * W, dy = (nodes[i].y - nodes[j].y) * H;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < 130) {
                ctx.strokeStyle = `rgba(0,188,212,${0.08 * (1 - d / 130)})`;
                ctx.lineWidth = 0.6; ctx.globalAlpha = 1;
                ctx.beginPath(); ctx.moveTo(nodes[i].x * W, nodes[i].y * H);
                ctx.lineTo(nodes[j].x * W, nodes[j].y * H); ctx.stroke();
            }
        }

        const sy = (frame * 1.5) % H;
        const sg = ctx.createLinearGradient(0, sy - 28, 0, sy + 28);
        sg.addColorStop(0, 'rgba(0,229,255,0)');
        sg.addColorStop(.5, 'rgba(0,229,255,0.05)');
        sg.addColorStop(1, 'rgba(0,229,255,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, sy - 28, W, 56);

        requestAnimationFrame(tick);
    }
    tick();
})();

const BOOT_LINES = [
    { t: 1400, html: '> Initializing lexical engine…' },
    { t: 1900, html: '> Loading dictionary corpus… <span class="ok">OK</span>' },
    { t: 2400, html: '> Mounting phonetic database… <span class="ok">OK</span>' },
    { t: 2900, html: '> Calibrating synonym mesh… <span class="ok">OK</span>' },
    { t: 3300, html: '> Connecting to API… <span class="ok">LIVE</span>' },
    { t: 3700, html: '> Running diagnostics… <span class="ok">OK</span>' },
    { t: 4000, html: '> System ready. Awaiting access.' },
];

const PROGRESS_STEPS = [
    { t: 1300, pct: 0, label: 'LOADING CORPUS' },
    { t: 1800, pct: 18, label: 'PHONETICS' },
    { t: 2300, pct: 36, label: 'ETYMOLOGY' },
    { t: 2800, pct: 55, label: 'SYNONYM MESH' },
    { t: 3200, pct: 72, label: 'API SYNC' },
    { t: 3600, pct: 88, label: 'DIAGNOSTICS' },
    { t: 4100, pct: 100, label: 'READY' },
];

const logEl = document.getElementById('iLog');
const barEl = document.getElementById('iBar');
const pctEl = document.getElementById('iPct');
const statusEl = document.getElementById('iStatus');
const enterEl = document.getElementById('iEnter');

BOOT_LINES.forEach(({ t, html }) => {
    setTimeout(() => {
        const line = document.createElement('div');
        line.className = 'intro-log-line';
        line.innerHTML = html;
        logEl.appendChild(line);
        requestAnimationFrame(() => line.classList.add('show'));
        logEl.scrollTop = logEl.scrollHeight;
    }, t);
});

PROGRESS_STEPS.forEach(({ t, pct, label }) => {
    setTimeout(() => {
        barEl.style.width = pct + '%';
        pctEl.textContent = pct + '%';
        statusEl.textContent = label;
    }, t);
});

setTimeout(() => enterEl.classList.add('visible'), 4500);

document.body.classList.add('intro-active');

let isIntroDismissed = false;

function dismissIntro() {
    if (isIntroDismissed) return;
    isIntroDismissed = true;

    const introEl = document.getElementById('intro');
    if (introEl) {
        introEl.classList.add('gone');
    }
    document.body.classList.remove('intro-active');

    // Focus on search input for instant typing
    setTimeout(() => {
        const input = document.getElementById('wordInput');
        if (input) input.focus();
    }, 400);
}

// Allow skipping intro via Space, Enter, or Escape
window.addEventListener('keydown', function handleIntroKey(e) {
    if (!isIntroDismissed && (e.code === 'Space' || e.key === 'Enter' || e.key === 'Escape')) {
        dismissIntro();
        window.removeEventListener('keydown', handleIntroKey);
    }
});

setTimeout(dismissIntro, 7000);