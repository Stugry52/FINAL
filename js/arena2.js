// =============================================================
//  ВСТАВКА 6+. arena2.js — АРЕНА 2.0: КАРТЫ, ЛОВУШКИ, БОНУСЫ, ЗРЕЛИЩЕ
//  • 4 большие карты 25×13, каждый раунд — новая: Лава-крест, Порталы, Лазеры, Лабиринт
//  • ловушки: 🔥 лава, ⏩ ускорители, 🌀 порталы, 🔴 вращающийся лазер
//  • бонусы: ⚡ ульта, 🛡 щит, 💨 скорость, ❤ лечение
//  • отсчёт «3 · 2 · 1 · БОЙ!», метеориты во второй половине раунда,
//    внезапная смерть, лента убийств, счёт убийств и салют чемпиону
//  Подключается ПОСЛЕ arena.js — она дополняет базовую арену.
// =============================================================

// ---------- 1. Карты ----------
//  #  камень     L  лава      J  ускоритель
//  A  портал А (их два, связаны)   B  портал Б   Z  лазерная турель
const ARENA_MAPS = [
    { name: 'Лава-крест', color: '#ff6a00', rows: [
        '.........................',
        '.........................',
        '..###.......L.......###..',
        '..#.........L.........#..',
        '.....J.....LLL.....J.....',
        '.........LL...LL.........',
        '.....##.LLL.#.LLL.##.....',
        '.........LL...LL.........',
        '.....J.....LLL.....J.....',
        '..#.........L.........#..',
        '..###.......L.......###..',
        '.........................',
        '.........................'] },
    { name: 'Порталы', color: '#b14cff', rows: [
        '.........................',
        '...A.................B...',
        '.....####.......####.....',
        '.....#.............#.....',
        '..........#####..........',
        '...J.................J...',
        '.......#....J....#.......',
        '...J.................J...',
        '..........#####..........',
        '.....#.............#.....',
        '.....####.......####.....',
        '...B.................A...',
        '.........................'] },
    { name: 'Лазеры', color: '#ff2e55', rows: [
        '.........................',
        '.........................',
        '...#.................#...',
        '.......L.........L.......',
        '..J........###........J..',
        '.........................',
        '......Z.....#.....Z......',
        '.........................',
        '..J........###........J..',
        '.......L.........L.......',
        '...#.................#...',
        '.........................',
        '.........................'] },
    { name: 'Лабиринт', color: '#00f0ff', rows: [
        '.........................',
        '.........................',
        '..##.##.##.###.##.##.##..',
        '.....A.....L.L.....B.....',
        '..#.#.##.#.....#.##.#.#..',
        '.........J.....J.........',
        '...L.#...#..Z..#...#.L...',
        '.........J.....J.........',
        '..#.#.##.#.....#.##.#.#..',
        '.....B.....L.L.....A.....',
        '..##.##.##.###.##.##.##..',
        '.........................',
        '.........................'] },
];

let arenaMap = 0;            // номер текущей карты
let tiles = [];              // ловушки текущей карты: { type, x, y, col, row, pair }
let laserAngle = 0;
let powerups = [];           // бонусы на полу
let meteors = [];            // метеориты: предупреждение → взрыв
let killFeed = [];           // лента убийств
let countdown = 0;           // кадры до «БОЙ!»
let arenaStats = {};         // убийства по номеру игрока

const tileCenter = (col, row) => ({ x: ROOM_X + col * TILE + TILE / 2, y: ROOM_Y + row * TILE + TILE / 2 });

// Разобрать карту: камни — в layout комнаты, остальное — в список ловушек
function loadArenaMap(i) {
    arenaMap = i;
    const map = ARENA_MAPS[i];
    tiles = [];
    map.rows.forEach((line, row) => [...line].forEach((ch, col) => {
        const type = { L: 'lava', J: 'jump', A: 'portal', B: 'portal', Z: 'laser' }[ch];
        if (type) tiles.push({ type, pair: ch, col, row, ...tileCenter(col, row) });
    }));
    room.layout = cleanLayout(map.rows.map(line => line.replace(/[^#]/g, '.')));   // только камни
}

// ---------- 2. Каждый раунд — новая карта и отсчёт ----------
const newRoundSimple = newRound;
newRound = function () {
    newRoundSimple();
    loadArenaMap((arena.round - 1) % ARENA_MAPS.length);
    powerups = []; meteors = [];
    countdown = 180;                                         // 3 секунды
    if (arena.round === 1) { arenaStats = {}; killFeed = []; }
    banner(`⚔️ РАУНД ${arena.round} · ${ARENA_MAPS[arenaMap].name}`, ARENA_MAPS[arenaMap].color);
};

// ---------- 3. Лента убийств и счёт ----------
const hurtPlayerNoFeed = hurtPlayer;
hurtPlayer = function (p, amount = 1) {
    const wasAlive = !p.dead;
    hurtPlayerNoFeed(p, amount);
    if (!arenaMode || !arena || !wasAlive || !p.dead) return;
    const proxy = enemies.find(e => e.proxyOf === p);
    const killer = proxy && proxy.lastHitBy !== p ? proxy.lastHitBy : null;
    if (killer) arenaStats[killer.index] = (arenaStats[killer.index] || 0) + 1;
    killFeed.unshift({ text: killer ? `${killer.emoji} ⚔ ${p.emoji}` : `☠ ${p.emoji}`, color: killer ? killer.color : '#ff2e55', life: 300 });
    killFeed = killFeed.slice(0, 5);
    explode(p.x, p.y, p.color, 50, 9);
    shake = 14;
};

// В конце матча — таблица убийств на экране итогов
const finishArenaPlain = finishArena;
finishArena = function () {
    const table = players.map(p => `${p.emoji} ${arenaStats[p.index] || 0}`).join(' · ');
    finishArenaPlain();
    document.getElementById('over-kills').textContent += `  ·  убийства: ${table}`;
};

// Помощник: случайная свободная точка внутри зоны
function arenaSpot() {
    const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2;
    for (let i = 0; i < 40; i++) {
        const a = rand(0, Math.PI * 2), d = rand(0, arena.zoneR * 0.75);
        const s = { x: clamp(cx + Math.cos(a) * d, ROOM_X + 30, ROOM_X + ROOM_W - 30),
                    y: clamp(cy + Math.sin(a) * d, ROOM_Y + 30, ROOM_Y + ROOM_H - 30), r: 14 };
        if (!blocked(s) && !tiles.some(t => t.type === 'lava' && dist(t, s) < TILE)) return s;
    }
    return null;
}

const POWERUPS = [
    { icon: '⚡', text: '+50% ульты', give: p => p.ultMeter = Math.min(100, (p.ultMeter || 0) + 50) },
    { icon: '🛡', text: 'Щит 3 с',    give: p => p.arenaShield = Math.max(p.arenaShield || 0, 180) },
    { icon: '💨', text: 'Скорость!',  give: p => p.boostT = 300 },
    { icon: '❤', text: '+2 ❤',       give: p => p.hp = Math.min(p.maxHp, p.hp + 2) },
];

// ---------- 4. Каждый кадр ----------
MODS.push({
    update() {
        if (!arenaMode || !arena || room.type !== 'arena') return;
        const alive = livingPlayers();
        for (const f of killFeed) f.life--;
        killFeed = killFeed.filter(f => f.life > 0);

        // Отсчёт: все стоят на местах и не могут бить
        if (countdown > 0) {
            countdown--;
            players.forEach((p, i) => {
                Object.assign(p, spawnPoint(i));
                p.arenaShield = Math.max(p.arenaShield || 0, 2);
                p.cooldown = Math.max(p.cooldown || 0, 2);
            });
            bullets = []; enemyBullets = [];
            arena.t = 0;                                       // зона ждёт конца отсчёта
            if (countdown % 60 === 0) sound(countdown ? 440 : 880, 0.25, 'square', 0.07);
            return;
        }
        if (arena.pause > 0) return;

        for (const p of alive) {
            if (p.laserCd > 0) p.laserCd--;
            // 💨 ускорение: к обычному шагу добавляем ещё 60%
            if (p.boostT > 0) {
                p.boostT--;
                if (p.moving) moveCircle(p, Math.cos(p.moveAngle) * p.speed * 0.6, Math.sin(p.moveAngle) * p.speed * 0.6);
                if (frame % 4 === 0) explode(p.x, p.y, '#9ff3ff', 1, 1);
            }
            if (p.tileCd > 0) p.tileCd--;
            for (const t of tiles) {
                if (dist(p, t) > TILE / 2) continue;
                if (t.type === 'lava' && frame % 20 === 0) { arenaHurt(p, 0.25); explode(p.x, p.y, '#ff6a00', 10, 3); }
                if (t.type === 'jump' && !(p.tileCd > 0)) {           // ⏩ рывок в сторону движения
                    p.tileCd = 40; p.boostT = Math.max(p.boostT || 0, 45);
                    const a = p.moving ? p.moveAngle : p.aim;
                    for (let k = 0; k < 8; k++) moveCircle(p, Math.cos(a) * 14, Math.sin(a) * 14);
                    sound(700, 0.1, 'triangle', 0.05);
                }
                if (t.type === 'portal' && !(p.tileCd > 0)) {         // 🌀 в парный портал
                    const exit = tiles.find(o => o.type === 'portal' && o.pair === t.pair && o !== t);
                    if (exit) {
                        explode(p.x, p.y, '#b14cff', 20, 5);
                        p.x = exit.x; p.y = exit.y; p.tileCd = 60;
                        explode(p.x, p.y, '#b14cff', 20, 5);
                        sound(1200, 0.15, 'sine', 0.05);
                    }
                }
            }
        }

        // 🔴 лазер: два луча вращаются вокруг турели, камни их останавливают
        laserAngle += 0.012;
        for (const z of tiles.filter(t => t.type === 'laser')) for (const a of [laserAngle, laserAngle + Math.PI]) {
            const end = laserEnd(z, a);
            for (const p of alive) if (distToSegment(p, z, end) < p.r + 4 && !(p.laserCd > 0)) { arenaHurt(p, 0.5); p.laserCd = 20; }
        }

        // бонусы: раз в 6 секунд, не больше трёх
        if (arena.t % 360 === 200 && powerups.length < 3) {
            const s = arenaSpot();
            if (s) powerups.push({ ...s, kind: randInt(0, POWERUPS.length - 1) });
        }
        for (const u of powerups) for (const p of alive) {
            if (u.taken || dist(u, p) > p.r + 18) continue;
            u.taken = true;
            const pw = POWERUPS[u.kind];
            pw.give(p);
            floatText(u.x, u.y - 30, `${pw.icon} ${pw.text}`, '#ffffff');
            explode(u.x, u.y, '#ffffff', 25, 5);
            sound(1500, 0.12, 'square', 0.05);
        }
        powerups = powerups.filter(u => !u.taken);

        // ☄ метеориты — во второй половине раунда, чтобы никто не отсиживался
        if (arena.t > ARENA.zoneTime / 2 && arena.t % 35 === 0) {
            const s = arenaSpot();
            if (s) meteors.push({ x: s.x, y: s.y, t: 60 });
        }
        for (const m of meteors) {
            if (--m.t > 0) continue;
            for (const p of alive) if (dist(p, m) < 60) arenaHurt(p, 1);
            explode(m.x, m.y, '#ff7a1a', 40, 8);
            shake = Math.max(shake, 8);
            sound(80, 0.3, 'sawtooth', 0.07);
        }
        meteors = meteors.filter(m => m.t > 0);

        // ☠ внезапная смерть: зона сжалась до конца — урон за ней вдвое чаще
        if (arena.t === ARENA.zoneTime) banner('☠ ВНЕЗАПНАЯ СМЕРТЬ', '#ff2e55');
        if (arena.t > ARENA.zoneTime && arena.t % 15 === 0) {
            const c = { x: ROOM_X + ROOM_W / 2, y: ROOM_Y + ROOM_H / 2 };
            for (const p of alive) if (dist(p, c) > arena.zoneR) arenaHurt(p, 0.25);
        }

        // 🎆 салют вокруг победителя раунда
        if (arena.pause > 0 && alive[0] && frame % 6 === 0)
            explode(alive[0].x + rand(-60, 60), alive[0].y + rand(-60, 60), pick(['#ffd23f', '#ff2e88', '#00f0ff', '#3dff8a']), 12, 6);
    },

    draw() {
        const v = arena2View;
        if (!v) return;
        const map = ARENA_MAPS[v.map];
        // пол слегка подсвечен цветом карты, по нему бегут волны
        const g = ctx.createRadialGradient(ROOM_X + ROOM_W / 2, ROOM_Y + ROOM_H / 2, 20, ROOM_X + ROOM_W / 2, ROOM_Y + ROOM_H / 2, ROOM_W * 0.6);
        g.addColorStop(0, map.color + '30'); g.addColorStop((frame % 120) / 120, map.color + '18'); g.addColorStop(1, map.color + '00');
        ctx.fillStyle = g; ctx.fillRect(ROOM_X, ROOM_Y, ROOM_W, ROOM_H);
        // неоновая рамка арены «дышит» цветом карты
        ctx.strokeStyle = map.color; ctx.lineWidth = 4;
        ctx.shadowColor = map.color; ctx.shadowBlur = 20 + Math.sin(frame / 15) * 10;
        ctx.strokeRect(ROOM_X - 4, ROOM_Y - 4, ROOM_W + 8, ROOM_H + 8);
        ctx.shadowBlur = 0;
        // ловушки
        for (const t of v.tiles) {
            const [type, x, y, pair] = t;
            if (type === 'lava') {
                ctx.globalAlpha = 0.55 + Math.sin(frame / 10 + x) * 0.15;
                ctx.fillStyle = '#ff4400'; ctx.fillRect(x - TILE / 2 + 2, y - TILE / 2 + 2, TILE - 4, TILE - 4);
                ctx.globalAlpha = 1;
                if ((frame + x) % 50 === 0) explode(x + rand(-20, 20), y + rand(-20, 20), '#ffb020', 2, 1);
            }
            if (type === 'jump') { glowCircle(x, y, 22, '#3dff8a', 15); drawEmoji('⏩', x, y, 26); }
            if (type === 'portal') {
                ctx.strokeStyle = pair === 'A' ? '#b14cff' : '#00f0ff'; ctx.lineWidth = 4;
                ctx.beginPath(); ctx.arc(x, y, 22 + Math.sin(frame / 8) * 3, 0, Math.PI * 2); ctx.stroke();
                drawEmoji('🌀', x, y, 26);
            }
            if (type === 'laser') {
                for (const a of [v.laser, v.laser + Math.PI]) {
                    const end = laserEnd({ x, y }, a);
                    ctx.strokeStyle = '#ff2e55'; ctx.lineWidth = 5; ctx.shadowColor = '#ff2e55'; ctx.shadowBlur = 18;
                    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(end.x, end.y); ctx.stroke();
                    ctx.shadowBlur = 0;
                }
                glowCircle(x, y, 18, '#ff2e55', 20); drawEmoji('🔴', x, y, 22);
            }
        }
        for (const [x, y, kind] of v.powerups) {
            glowCircle(x, y, 18 + Math.sin(frame / 8) * 3, '#ffffff', 20);
            drawEmoji(POWERUPS[kind].icon, x, y, 24);
        }
        for (const [x, y, t] of v.meteors) {                  // красный круг-предупреждение сжимается
            ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(x, y, 60, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 0.25; ctx.fillStyle = '#ff7a1a';
            ctx.beginPath(); ctx.arc(x, y, 60 * (1 - t / 60), 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
            drawEmoji('☄️', x + t * 2, y - t * 4, 28);
        }
    },

    drawHud() {                                            // на экране, без камеры: лента убийств и отсчёт
        const v = arena2View;
        if (!v) return;
        const map = ARENA_MAPS[v.map];
        v.feed.forEach(([text, color], i) => glowText(text, W - 90, 92 + i * 24, 17, color));
        if (v.countdown > 0) {
            const n = Math.ceil(v.countdown / 60);
            glowText(String(n), W / 2, H / 2, 120, map.color);
            glowText(map.name.toUpperCase(), W / 2, H / 2 + 80, 26, '#ffffff');
        } else if (v.fight > 0) glowText('БОЙ!', W / 2, H / 2, 110, '#ffd23f');
    },
});

// Лазер упирается в камни: идём шагами по 8 px
function laserEnd(z, a) {
    let d = 20;
    while (d < 760 && !bulletBlocked({ x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d, r: 2 })) d += 8;
    return { x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d };
}

// Что рисовать и что отправить клиентам
let arena2View = null, fightFlash = 0;
MODS.push({
    update() {
        if (!(arenaMode && arena && room.type === 'arena')) { arena2View = null; return; }
        if (countdown === 1) fightFlash = 50;
        if (fightFlash > 0) fightFlash--;
        const R = Math.round;
        arena2View = {
            map: arenaMap, laser: laserAngle, countdown, fight: fightFlash,
            tiles: tiles.map(t => [t.type, R(t.x), R(t.y), t.pair]),
            powerups: powerups.map(u => [R(u.x), R(u.y), u.kind]),
            meteors: meteors.map(m => [R(m.x), R(m.y), m.t]),
            feed: killFeed.map(f => [f.text, f.color]),
        };
    },
    save() { return arena2View; },
    load(s) { arena2View = s; },
});
