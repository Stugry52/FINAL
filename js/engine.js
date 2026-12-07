// =============================================================
//  engine.js — ДВИЖОК: холст, клавиши, мышь, геймпады, звук, искры.
//  Этот файл трогать не нужно. Здесь «инструменты», которыми
//  пользуются все остальные файлы.
// =============================================================

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;     // 960
const H = canvas.height;    // 600

// ---------- Размеры комнаты (как в Isaac: 13 × 7 клеток) ----------
const TILE = 64;                    // одна клетка — 64 пикселя
let COLS = 13, ROWS = 7;               // размер комнаты в клетках (арена — больше)
const ROOM_X = 64;                  // где начинается пол (левый верхний угол)
const ROOM_Y = 76;
let ROOM_W = COLS * TILE;           // 832
let ROOM_H = ROWS * TILE;           // 448
function setRoomSize(cols, rows) { COLS = cols; ROWS = rows; ROOM_W = cols * TILE; ROOM_H = rows * TILE; }

// Камера: обычно масштаб 1 и без сдвига. Арена отдаляет её, чтобы влезли все игроки
const camera = { ox: 0, oy: 0, zoom: 1 };
// Где мышь в координатах мира (с учётом камеры)
function worldMouse() { return { x: (mouse.x - camera.ox) / camera.zoom, y: (mouse.y - camera.oy) / camera.zoom }; }

// ---------- Клавиатура и мышь ----------
const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false, right: false };

addEventListener('keydown', e => {
    keys[e.code] = true;
    // Стрелки и пробел не должны прокручивать страницу
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    startAudio();
});
addEventListener('keyup', e => keys[e.code] = false);
canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * W / rect.width;
    mouse.y = (e.clientY - rect.top) * H / rect.height;
});
canvas.addEventListener('mousedown', e => {
    if (e.button === 2) mouse.right = true; else mouse.down = true;   // правая кнопка — отдельно
    startAudio();
});
addEventListener('mouseup', e => { if (e.button === 2) mouse.right = false; else mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- Геймпады (если подключены — управляют игроками) ----------
function readPad(index) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[index];
    if (!pad) return null;
    const dead = v => (Math.abs(v) < 0.25 ? 0 : v);
    return {
        mx: dead(pad.axes[0]), my: dead(pad.axes[1]),   // левый стик — ходьба
        ax: dead(pad.axes[2]), ay: dead(pad.axes[3]),   // правый стик — прицел
        fire: (pad.buttons[7] && pad.buttons[7].pressed) || (pad.buttons[5] && pad.buttons[5].pressed),
        alt:  !!(pad.buttons[4] && pad.buttons[4].pressed),     // LB — вторая способность
        ult1: !!(pad.buttons[3] && pad.buttons[3].pressed),     // Y  — ульта 1
        ult2: !!(pad.buttons[2] && pad.buttons[2].pressed),     // X  — ульта 2
    };
}

// ---------- Маленькие помощники ----------
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function angleTo(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }
// Разница двух углов (самый короткий путь по кругу), от 0 до π
function angleDiff(a, b) {
    let d = Math.abs(a - b) % (Math.PI * 2);
    return d > Math.PI ? Math.PI * 2 - d : d;
}

// ---------- Неоновые фигуры ----------
function glowCircle(x, y, r, color, blur = 20) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
}

function glowText(text, x, y, size, color, align = 'center') {
    ctx.font = `bold ${size}px "Segoe UI", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
    ctx.textBaseline = 'alphabetic';
}

function drawEmoji(emoji, x, y, size) {
    ctx.font = `${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, x, y + 1);
    ctx.textBaseline = 'alphabetic';
}

// ---------- Искры и тряска ----------
let particles = [];
let shake = 0;

function explode(x, y, color, count, power = 5) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1 + Math.random() * power;
        particles.push({ x, y, color, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 30 + Math.random() * 20, size: 2.5 });
    }
}

function updateParticles() {
    for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.93; p.vy *= 0.93;
        p.life--;
    }
    particles = particles.filter(p => p.life > 0);
    shake *= 0.85;
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = Math.min(1, p.life / 40);
        glowCircle(p.x, p.y, p.size, p.color, 10);
    }
    ctx.globalAlpha = 1;
}

// ---------- Звук: синтезатор в браузере ----------
let audio = null;
function startAudio() { if (!audio) { try { audio = new AudioContext(); } catch (e) {} } }

function sound(freq, duration, type = 'square', volume = 0.04) {
    if (!audio) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq / 2), audio.currentTime + duration);
    gain.gain.value = volume;
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + duration);
}
