// =============================================================
//  dungeon.js — ПОДЗЕМЕЛЬЕ: этаж из комнат, двери, камни,
//  мини-карта. Трогать не обязательно.
// =============================================================

let rooms = new Map();      // все комнаты этажа: ключ 'x,y'
let room = null;            // комната, где сейчас игроки
let floorNum = 1;           // номер этажа

const DIRS = {
    up:    { dx: 0,  dy: -1, opposite: 'down' },
    down:  { dx: 0,  dy: 1,  opposite: 'up' },
    left:  { dx: -1, dy: 0,  opposite: 'right' },
    right: { dx: 1,  dy: 0,  opposite: 'left' },
};

// Цвет стен меняется от этажа к этажу
const FLOOR_COLORS = ['#00f0ff', '#ff2e88', '#3dff8a', '#ffe600', '#b14cff'];
function floorColor() { return FLOOR_COLORS[(floorNum - 1) % FLOOR_COLORS.length]; }
function floorHpScale() { return 1 + 0.4 * (floorNum - 1); }

// ---------- Генерация этажа ----------
function roomKey(x, y) { return x + ',' + y; }
function getRoom(x, y) { return rooms.get(roomKey(x, y)); }
function neighbor(r, dir) { return getRoom(r.gx + DIRS[dir].dx, r.gy + DIRS[dir].dy); }

function makeRoom(gx, gy, type) {
    const r = { gx, gy, type, layout: EMPTY_LAYOUT, cleared: true, visited: false,
                pickups: [], pedestals: [], portal: null };
    rooms.set(roomKey(gx, gy), r);
    return r;
}

function countNeighbors(gx, gy) {
    let n = 0;
    for (const d of Object.values(DIRS)) if (getRoom(gx + d.dx, gy + d.dy)) n++;
    return n;
}

function generateFloor() {
    rooms = new Map();
    const start = makeRoom(4, 4, 'start');
    const target = Math.min(14, 7 + floorNum * 2);
    let tries = 0;
    while (rooms.size < target && tries++ < 2000) {
        const base = pick([...rooms.values()]);
        const d = pick(Object.values(DIRS));
        const nx = base.gx + d.dx, ny = base.gy + d.dy;
        if (nx < 0 || ny < 0 || nx > 8 || ny > 8 || getRoom(nx, ny)) continue;
        if (countNeighbors(nx, ny) > 1) continue;       // коридоры, а не каша
        makeRoom(nx, ny, 'normal');
    }

    // Расстояния от старта (поиск в ширину)
    const distTo = new Map([[roomKey(4, 4), 0]]);
    const queue = [start];
    while (queue.length) {
        const r = queue.shift();
        for (const dir in DIRS) {
            const n = neighbor(r, dir);
            if (n && !distTo.has(roomKey(n.gx, n.gy))) {
                distTo.set(roomKey(n.gx, n.gy), distTo.get(roomKey(r.gx, r.gy)) + 1);
                queue.push(n);
            }
        }
    }
    const far = r => distTo.get(roomKey(r.gx, r.gy));
    const deadEnds = [...rooms.values()].filter(r => r !== start && countNeighbors(r.gx, r.gy) === 1)
                                         .sort((a, b) => far(b) - far(a));
    const others = [...rooms.values()].filter(r => r !== start).sort((a, b) => far(b) - far(a));

    const boss = deadEnds[0] || others[0];
    boss.type = 'boss';
    const treasure = deadEnds.find(r => r !== boss) || others.find(r => r !== boss);
    if (treasure) treasure.type = 'treasure';

    for (const r of rooms.values()) {
        if (r.type === 'normal') { r.layout = cleanLayout(pick(ROOM_LAYOUTS)); r.cleared = false; }
        if (r.type === 'boss')   { r.layout = cleanLayout(BOSS_LAYOUT); r.cleared = false; }
        if (r.type === 'treasure') {
            r.layout = cleanLayout(EMPTY_LAYOUT);
            players.forEach((p, i) => r.pedestals.push({
                x: ROOM_X + ROOM_W / 2 + (i - (players.length - 1) / 2) * 140, y: ROOM_Y + ROOM_H / 2, taken: false }));
        }
    }
}

// Чиним карту комнаты: ровно 7×13 и свободные клетки у дверей
function cleanLayout(layout) {
    const rows = [];
    for (let r = 0; r < ROWS; r++) {
        const line = ((layout[r] || '') + '.'.repeat(COLS)).slice(0, COLS).split('');
        rows.push(line);
    }
    const free = [[6, 0], [6, 1], [6, 5], [6, 6], [0, 3], [1, 3], [11, 3], [12, 3]];
    for (const [c, r] of free) rows[r][c] = '.';
    return rows.map(line => line.join(''));
}

// ---------- Камни и столкновения ----------
function rockAt(c, r) {
    return room && r >= 0 && r < ROWS && c >= 0 && c < COLS && room.layout[r][c] === '#';
}

function hitsRock(o) {
    const c0 = Math.floor((o.x - o.r - ROOM_X) / TILE), c1 = Math.floor((o.x + o.r - ROOM_X) / TILE);
    const r0 = Math.floor((o.y - o.r - ROOM_Y) / TILE), r1 = Math.floor((o.y + o.r - ROOM_Y) / TILE);
    for (let c = c0; c <= c1; c++) {
        for (let r = r0; r <= r1; r++) {
            if (!rockAt(c, r)) continue;
            // Ближайшая к центру круга точка квадрата камня
            const rx = ROOM_X + c * TILE, ry = ROOM_Y + r * TILE;
            const nx = clamp(o.x, rx + 4, rx + TILE - 4), ny = clamp(o.y, ry + 4, ry + TILE - 4);
            if (Math.hypot(o.x - nx, o.y - ny) < o.r) return true;
        }
    }
    return false;
}

// Стоит ли игрок в проёме открытой двери (туда можно выходить за стену)
function inDoorway(o) {
    if (!o.isPlayer || !room.cleared) return false;
    const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2, half = TILE / 2 - o.r + 2;
    if (o.y < ROOM_Y + o.r && Math.abs(o.x - cx) < half && neighbor(room, 'up')) return true;
    if (o.y > ROOM_Y + ROOM_H - o.r && Math.abs(o.x - cx) < half && neighbor(room, 'down')) return true;
    if (o.x < ROOM_X + o.r && Math.abs(o.y - cy) < half && neighbor(room, 'left')) return true;
    if (o.x > ROOM_X + ROOM_W - o.r && Math.abs(o.y - cy) < half && neighbor(room, 'right')) return true;
    return false;
}

function blocked(o) {
    const inside = o.x >= ROOM_X + o.r && o.x <= ROOM_X + ROOM_W - o.r &&
                   o.y >= ROOM_Y + o.r && o.y <= ROOM_Y + ROOM_H - o.r;
    if (!inside) return !inDoorway(o);
    return hitsRock(o);
}

// Сдвинуть круг, не залезая в стены и камни (скользит вдоль них)
function moveCircle(o, dx, dy) {
    o.x += dx; if (blocked(o)) o.x -= dx;
    o.y += dy; if (blocked(o)) o.y -= dy;
}

// Пуля врезалась в стену/камень? (для пуль — точка с радиусом)
function bulletBlocked(b) {
    if (b.x < ROOM_X || b.x > ROOM_X + ROOM_W || b.y < ROOM_Y || b.y > ROOM_Y + ROOM_H) return true;
    return rockAt(Math.floor((b.x - ROOM_X) / TILE), Math.floor((b.y - ROOM_Y) / TILE));
}

// ---------- Вход в комнату ----------
function enterRoom(r, cameFrom) {
    setRoomSize(r.layout[0].length, r.layout.length);
    room = r;
    r.visited = true;
    bullets = []; enemyBullets = []; enemies = []; clones = []; allies = [];
    transition = 18;

    // Ставим игроков у двери, через которую вошли
    const alive = players;
    alive.forEach((p, i) => {
        const off = (i - (alive.length - 1) / 2) * 34;
        let x = ROOM_X + ROOM_W / 2, y = ROOM_Y + ROOM_H / 2;
        if (cameFrom === 'up')    { y = ROOM_Y + ROOM_H - 40; x += off; }
        if (cameFrom === 'down')  { y = ROOM_Y + 40;          x += off; }
        if (cameFrom === 'left')  { x = ROOM_X + ROOM_W - 40; y += off; }
        if (cameFrom === 'right') { x = ROOM_X + 40;          y += off; }
        if (!cameFrom) x += off;
        p.x = x; p.y = y;
        p.invul = Math.max(p.invul, 40);
    });

    if (r.cleared) return;
    if (r.type === 'boss') {
        spawnBoss(ROOM_X + ROOM_W / 2, ROOM_Y + 120);
        banner(`${BOSS.emoji} ${BOSS.name}`, BOSS.color);
        sound(110, 0.8, 'sawtooth', 0.07);
        return;
    }
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const ch = r.layout[row][col];
            if (ENEMY_TYPES[ch]) spawnEnemy(ch, ROOM_X + col * TILE + TILE / 2, ROOM_Y + row * TILE + TILE / 2);
        }
    }
}

// Игрок вышел в дверной проём — переходим в соседнюю комнату
function checkDoors() {
    for (const p of players) {
        if (p.dead) continue;
        let dir = null;
        if (p.y < ROOM_Y - 6) dir = 'up';
        if (p.y > ROOM_Y + ROOM_H + 6) dir = 'down';
        if (p.x < ROOM_X - 6) dir = 'left';
        if (p.x > ROOM_X + ROOM_W + 6) dir = 'right';
        if (dir && neighbor(room, dir)) {
            enterRoom(neighbor(room, dir), dir);
            sound(300, 0.15, 'triangle', 0.05);
            return;
        }
    }
}

// ---------- Рисование комнаты ----------
// «Розетки» рисования комнаты
function drawFloor(color) {                              // сетка пола
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.moveTo(ROOM_X + c * TILE, ROOM_Y); ctx.lineTo(ROOM_X + c * TILE, ROOM_Y + ROOM_H); ctx.stroke(); }
    for (let r = 0; r <= ROWS; r++) { ctx.beginPath(); ctx.moveTo(ROOM_X, ROOM_Y + r * TILE); ctx.lineTo(ROOM_X + ROOM_W, ROOM_Y + r * TILE); ctx.stroke(); }
}
function drawRock(c, r, color) {                         // камень в клетке (c, r)
    const x = ROOM_X + c * TILE + 6, y = ROOM_Y + r * TILE + 6, s = TILE - 12;
    ctx.fillStyle = '#141433';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.strokeRect(x, y, s, s);
    ctx.beginPath(); ctx.moveTo(x + 10, y + 10); ctx.lineTo(x + s - 10, y + s - 10);
    ctx.moveTo(x + s - 10, y + 10); ctx.lineTo(x + 10, y + s - 10); ctx.globalAlpha = 0.3; ctx.stroke();
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
}

function drawRoom() {
    const color = floorColor();
    ctx.fillStyle = '#0b0b1f';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#06060f';
    ctx.fillRect(ROOM_X, ROOM_Y, ROOM_W, ROOM_H);

    drawFloor(color);

    // Неоновая рамка комнаты
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.shadowColor = color; ctx.shadowBlur = 18;
    ctx.strokeRect(ROOM_X, ROOM_Y, ROOM_W, ROOM_H);
    ctx.shadowBlur = 0;

    // Двери
    for (const dir in DIRS) {
        const n = neighbor(room, dir);
        if (n) drawDoor(dir, n);
    }

    // Камни
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (room.layout[r][c] === '#') drawRock(c, r, color);
        }
    }
}

function drawDoor(dir, target) {
    const open = room.cleared;
    const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2;
    let x, y, w, h;
    if (dir === 'up')    { x = cx - 32; y = ROOM_Y - 40; w = 64; h = 42; }
    if (dir === 'down')  { x = cx - 32; y = ROOM_Y + ROOM_H - 2; w = 64; h = 42; }
    if (dir === 'left')  { x = ROOM_X - 40; y = cy - 32; w = 42; h = 64; }
    if (dir === 'right') { x = ROOM_X + ROOM_W - 2; y = cy - 32; w = 42; h = 64; }
    const frame = target.type === 'boss' ? '#ff2e88' : target.type === 'treasure' ? '#ffd23f' : (open ? '#3dff8a' : '#ff3b3b');
    ctx.fillStyle = open ? '#06060f' : '#1a0710';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = frame; ctx.lineWidth = 3; ctx.shadowColor = frame; ctx.shadowBlur = 16;
    ctx.strokeRect(x, y, w, h);
    if (!open) {                                     // решётка на закрытой двери
        ctx.beginPath();
        for (let i = 1; i < 4; i++) {
            if (w > h) { ctx.moveTo(x + i * w / 4, y); ctx.lineTo(x + i * w / 4, y + h); }
            else       { ctx.moveTo(x, y + i * h / 4); ctx.lineTo(x + w, y + i * h / 4); }
        }
        ctx.stroke();
    }
    ctx.shadowBlur = 0;
    if (target.type === 'boss') drawEmoji('💀', x + w / 2, y + h / 2, 22);
    if (target.type === 'treasure') drawEmoji('👑', x + w / 2, y + h / 2, 20);
}

// ---------- Мини-карта ----------
function drawMinimap() {
    const cw = 11, ch = 6, gap = 1, ox = W - 9 * (cw + gap) - 10, oy = 6;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(ox - 4, oy - 4, 9 * (cw + gap) + 6, 9 * (ch + gap) + 6);
    for (const r of rooms.values()) {
        const known = r.visited || Object.keys(DIRS).some(d => { const n = neighbor(r, d); return n && n.visited; });
        if (!known) continue;
        const x = ox + r.gx * (cw + gap), y = oy + r.gy * (ch + gap);
        ctx.fillStyle = r === room ? '#ffffff' : r.visited ? '#5a5a9a' : '#26264a';
        ctx.fillRect(x, y, cw, ch);
        if (r.type === 'boss') { ctx.fillStyle = '#ff2e88'; ctx.fillRect(x + 3, y + 2, cw - 6, ch - 4); }
        if (r.type === 'treasure') { ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + 3, y + 2, cw - 6, ch - 4); }
    }
}
