// =============================================================
//  ВСТАВКА 6. arena.js — АРЕНА «КОРОЛЕВСКАЯ БИТВА»
//  Каждый сам за себя, до 4 игроков (онлайн) или 2 за одной клавиатурой.
//  Арена БОЛЬШАЯ — 25×13 клеток (обычная комната 13×7). Камера сама
//  отдаляется и приближается, чтобы на экране были все живые игроки.
//  Зона сужается, за её краем больно. На поле появляются ящики с предметами.
//  Остался один — он выиграл раунд. Кто первым выиграет 3 раунда — чемпион.
//
//  Главный трюк — «двойник». Все атаки в игре умеют бить только ВРАГОВ.
//  Поэтому к каждому игроку приклеиваем невидимого врага-двойника:
//  чужие пули, мечи, лучи и ульты бьют двойника — а урон уходит игроку.
// =============================================================

let arenaMode = false;
let arena = null;

const ARENA = {
    cols: 25, rows: 13,      // размер арены в клетках
    hpPerHeart: 20,          // сколько урона = 1 сердце (урон копится плавно, без пропусков)
    zoneStart: 950,          // радиус зоны в начале раунда
    zoneEnd: 160,            // ...и в конце
    zoneTime: 60 * 90,       // за сколько кадров сужается (90 секунд)
    crateEvery: 300,         // ящик раз в 5 секунд (не больше 4 на поле)
    winsNeeded: 3,
    spawnShield: 120,        // 2 секунды неуязвимости в начале раунда
};

// PvP-баланс: во сколько раз урон героя по ДРУГИМ ИГРОКАМ отличается от урона по монстрам.
// Кто слишком силён против людей — меньше 1, кто слаб — больше 1.
const ARENA_DAMAGE = {
    'Алхимик': 0.45, 'Годжо Сатору': 0.55, 'Огнемётчик': 0.7, 'Военный': 0.75, 'Призыватель': 0.8,
    'Дио': 0.8, 'Кира': 0.8, 'Франкенштейн': 0.9, 'Метатель': 0.9,
    'Мечник': 1.25, 'Ассасин': 1.15, 'Маг': 1.1, 'Танк': 1.3, 'Гипнотизёр': 1.2,
    'Колдун': 1.3, 'Жрец': 1.6,
};

const ARENA_LAYOUT = [
    '.........................',
    '.........................',
    '..###...............###..',
    '..#...................#..',
    '.........#.....#.........',
    '.........................',
    '.....##....###....##.....',
    '.........................',
    '.........#.....#.........',
    '..#...................#..',
    '..###...............###..',
    '.........................',
    '.........................',
];

// Где игроки появляются: четыре угла (номер столбца и строки клетки)
const ARENA_SPAWNS = [[1, 1], [23, 11], [23, 1], [1, 11]];
const spawnPoint = i => { const [c, r] = ARENA_SPAWNS[i % 4]; return { x: ROOM_X + c * TILE + TILE / 2, y: ROOM_Y + r * TILE + TILE / 2 }; };

// ---------- 1. Кнопки запуска ----------
const arenaStyle = document.createElement('style');            // 5 карточек в один ряд — делаем их поуже
arenaStyle.textContent = '#menu .mode { width: 162px; min-height: 128px; padding: 10px 8px; } #menu .mode .icon { font-size: 34px; }';
document.head.append(arenaStyle);
const arenaCard = document.createElement('button');
arenaCard.className = 'card mode';
arenaCard.innerHTML = '<div class="icon">⚔️</div><b>Арена</b><small>королевская битва: 2 игрока или до 4 по сети</small>';
arenaCard.onclick = () => { arenaMode = true; chooseMode(2); };
document.querySelector('#menu .cards').append(arenaCard);
for (const id of ['mode1', 'mode2', 'mode3', 'mode4'])
    document.getElementById(id).addEventListener('click', () => arenaMode = false);

// В лобби онлайна — кнопка «Арена» рядом с «Начать забег»
const arenaLobbyBtn = document.createElement('button');
arenaLobbyBtn.className = 'big-btn';
arenaLobbyBtn.style.marginLeft = '10px';
arenaLobbyBtn.textContent = '⚔️ Арена';
arenaLobbyBtn.onclick = () => {
    if (NET.role !== 'host') return;
    arenaMode = true;
    hide('lobby');
    startRun();
};
document.getElementById('lobby-start').after(arenaLobbyBtn);
document.getElementById('lobby-start').addEventListener('click', () => arenaMode = false);
// кнопку арены видит только хост — так же, как кнопку старта
setInterval(() => arenaLobbyBtn.hidden = document.getElementById('lobby-start').hidden, 300);

// ---------- 2. Старт: вместо подземелья — одна большая комната-арена ----------
const startRunNoArena = startRun;
startRun = function () {
    document.querySelector('#over h2').textContent = 'GAME OVER';   // вернуть обычный заголовок
    setRoomSize(13, 7);                             // подземелье — обычного размера
    startRunNoArena();
    if (!arenaMode) return;
    floorNum = 3;                                   // в ящиках выпадает всё, даже легендарки
    setRoomSize(ARENA.cols, ARENA.rows);            // арена — большая!
    rooms = new Map();
    const r = makeRoom(4, 4, 'arena');              // одна комната, без соседей — без дверей
    r.layout = cleanLayout(ARENA_LAYOUT);
    arena = { round: 0, wins: {}, zoneR: ARENA.zoneStart, t: 0, crates: [], pause: 0, champion: null };
    enterRoom(r, null);
    newRound();
};

function newRound() {
    arena.round++;
    arena.t = 0;
    arena.zoneR = ARENA.zoneStart;
    arena.crates = [];
    arena.pause = 0;
    bullets = []; enemyBullets = []; clones = []; allies = [];
    enemies = enemies.filter(e => !e.proxyOf);
    players.forEach((p, i) => {
        Object.assign(p, spawnPoint(i));
        p.dead = false; p.hp = p.maxHp;
        p.arenaHp = p.maxHp * ARENA.hpPerHeart;      // «точные» жизни на арене
        p.shownHp = p.hp;
        p.arenaShield = ARENA.spawnShield;
    });
    banner(`⚔️ РАУНД ${arena.round}`, '#ffd23f');
}

// Урон игроку на арене: плавно, без «мигания» неуязвимости — каждый удар засчитывается
function arenaHurt(p, hearts) {
    if (p.dead || p.arenaShield > 0) return;
    p.arenaHp -= hearts * ARENA.hpPerHeart;
    p.hp = Math.max(0, Math.ceil(p.arenaHp / ARENA.hpPerHeart));
    p.shownHp = p.hp;
    if (p.arenaHp > 0) return;
    p.invul = 0;
    hurtPlayer(p, 99);                              // смерть — через обычный hurtPlayer (звук, «пал», ангел…)
    if (!p.dead) { p.arenaHp = Math.max(1, p.hp) * ARENA.hpPerHeart; p.shownHp = p.hp; }   // спас ангел или уворот
}

// Конец матча: обычный экран GAME OVER (по сети он сам вернёт всех в лобби), но с чемпионом
function finishArena() {
    const champ = arena.champion;
    arena = null;                                   // теперь gameOver — настоящий
    gameOver();
    if (typeof lastRecord !== 'undefined' && lastRecord) {        // арена — не рекорд подземелья
        saveRecords(loadRecords().filter(r => r.time !== lastRecord.time));
        showRecords();
    }
    document.querySelector('#over h2').textContent = '🏆 МАТЧ ОКОНЧЕН';
    document.getElementById('over-floor').textContent = 'арена';
    document.getElementById('over-kills').textContent = `🏆 Чемпион: ${champ.emoji} ${champ.name} (игрок ${champ.index + 1})`;
    arenaMode = false;
}

// Двойник игрока: невидимый «враг» с огромным запасом жизней
function makeProxy(p) {
    const e = { x: p.x, y: p.y, r: p.r, hp: 1e9, maxHp: 1e9, proxyOf: p, color: 'rgba(0,0,0,0)',
                behavior: 'proxy', speed: 0, spawn: 0, points: 0, name: p.name, px: p.x, py: p.y };
    enemies.push(e);
    return e;
}
BEHAVIORS.proxy = function () {};                   // сам не ходит — его двигаем мы

// Удар по двойнику: запоминаем, кто бил, и применяем PvP-баланс героя
const damageEnemyNoArena = damageEnemy;
damageEnemy = function (e, amount, owner) {
    if (e.proxyOf && owner) {
        const who = owner.isPlayer ? owner : owner.owner;
        if (who) { e.lastHitBy = who; amount *= ARENA_DAMAGE[who.name] ?? 1; }
    }
    damageEnemyNoArena(e, amount, owner);
};

// В арене «конец игры» — это конец раунда, а не меню
const gameOverNoArena = gameOver;
gameOver = function () {
    if (arenaMode && arena) return;                 // раунд закончит мод ниже
    gameOverNoArena();
};

// ---------- 3. Каждый кадр ----------
MODS.push({
    update() {
        if (!arenaMode || !arena || room.type !== 'arena') return;
        arena.t++;

        for (const p of players) {
            if (p.arenaShield > 0) p.arenaShield--;
            // кто-то вылечил игрока (Жрец, бонус, вампиризм) или сам снял сердце (Франкенштейн)
            if (p.hp > p.shownHp) p.arenaHp = Math.min(p.maxHp * ARENA.hpPerHeart, p.arenaHp + (p.hp - p.shownHp) * ARENA.hpPerHeart);
            if (p.hp < p.shownHp) p.arenaHp = Math.min(p.arenaHp, p.hp * ARENA.hpPerHeart);
            p.shownHp = p.hp;

            // двойники: у каждого живого игрока — свой; у мёртвых — убираем
            let e = enemies.find(o => o.proxyOf === p && !o.dead);
            if (p.dead) { if (e) e.dead = true; continue; }
            if (!e) e = makeProxy(p);
            // Заморозка и замедление двойника действуют на игрока (Колдун, Годжо, ДжоДжо!)
            if (e.stun > 45) e.stun = 45;              // но игрока надолго не заморозить — это скучно
            const ownStop = (gojoDomain > 0 && gojoDomainOwner === p) || (timeStop > 0 && timeStopOwner === p);
            const mul = (e.stun > 0 && !ownStop) ? 0 : (e.slowT > 0 ? e.slowMul : 1);
            if (mul < 1) { p.x = e.px + (p.x - e.px) * mul; p.y = e.py + (p.y - e.py) * mul; }
            e.x = e.px = p.x; e.y = e.py = p.y; e.r = p.r;
            // весь урон, который получил двойник за кадр, — игроку
            const dealt = Math.min(40, 1e9 - e.hp);
            e.hp = 1e9;
            if (dealt > 0) arenaHurt(p, dealt / ARENA.hpPerHeart);
        }

        if (arena.pause > 0) {                                   // пауза между раундами
            if (--arena.pause === 0) { if (arena.champion) finishArena(); else newRound(); }
            return;
        }

        // зона сужается; кто снаружи — теряет полсердца в секунду
        const k = Math.min(1, arena.t / ARENA.zoneTime);
        arena.zoneR = ARENA.zoneStart + (ARENA.zoneEnd - ARENA.zoneStart) * k;
        const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2;
        if (arena.t % 30 === 0)
            for (const p of livingPlayers()) if (dist(p, { x: cx, y: cy }) > arena.zoneR) arenaHurt(p, 0.25);

        // ящики: появляются внутри зоны, берёт тот, кто первым коснулся
        if (arena.t % ARENA.crateEvery === 0 && arena.crates.length < 4) {
            const a = rand(0, Math.PI * 2), d = rand(0, arena.zoneR * 0.7);
            const c = { x: clamp(cx + Math.cos(a) * d, ROOM_X + 30, ROOM_X + ROOM_W - 30),
                        y: clamp(cy + Math.sin(a) * d, ROOM_Y + 30, ROOM_Y + ROOM_H - 30) };
            if (!bulletBlocked(c)) arena.crates.push(c);
        }
        for (const c of arena.crates) for (const p of livingPlayers()) {
            if (c.taken || dist(c, p) > p.r + 18) continue;
            c.taken = true;
            if (Math.random() < 0.3) { p.hp = Math.min(p.maxHp, p.hp + 2); floatText(c.x, c.y - 30, '+2 ❤', '#ff2e55'); }
            else {
                const u = rollUpgrades(p, 1)[0];
                if (u) { takeUpgrade(p, u); floatText(c.x, c.y - 30, `${u.icon} ${u.name}`, RARITY[u.rarity || 'common'].color); }
            }
            explode(c.x, c.y, '#ffd23f', 20);
            sound(990, 0.12, 'square', 0.05);
        }
        arena.crates = arena.crates.filter(c => !c.taken);

        // остался один (или никого) — раунд окончен
        const alive = livingPlayers();
        if (players.length > 1 && alive.length <= 1) {
            const w = alive[0];
            if (w) {
                arena.wins[w.index] = (arena.wins[w.index] || 0) + 1;
                if (arena.wins[w.index] >= ARENA.winsNeeded) {
                    arena.champion = w;
                    banner(`🏆 ЧЕМПИОН: ${w.emoji} ${w.name}!`, w.color);
                    arena.pause = 300;
                } else { banner(`${w.emoji} выиграл раунд!`, w.color); arena.pause = 180; }
                w.arenaShield = 400;
            } else { banner('Ничья!', '#ffffff'); arena.pause = 180; }
        }
    },

    // Камера: показать всех живых игроков, но не дальше, чем видна вся арена
    camera() {
        if (!room || room.type !== 'arena') { camera.ox = 0; camera.oy = 0; camera.zoom = 1; camera.ready = false; return; }
        let pts = players.filter(p => !p.dead);
        if (!pts.length) pts = players;
        const top = 64, viewW = W, viewH = H - top - 8;            // сверху — место для сердец
        const x0 = Math.min(...pts.map(p => p.x)) - 260, x1 = Math.max(...pts.map(p => p.x)) + 260;
        const y0 = Math.min(...pts.map(p => p.y)) - 180, y1 = Math.max(...pts.map(p => p.y)) + 180;
        const minZoom = Math.min(viewW / (ROOM_W + 140), viewH / (ROOM_H + 140));
        const zoom = clamp(Math.min(1, viewW / (x1 - x0), viewH / (y1 - y0)), minZoom, 1);
        const halfW = viewW / 2 / zoom, halfH = viewH / 2 / zoom;
        const mx = ROOM_X + ROOM_W / 2, my = ROOM_Y + ROOM_H / 2;
        const cx = halfW > ROOM_W / 2 + 70 ? mx : clamp((x0 + x1) / 2, ROOM_X - 70 + halfW, ROOM_X + ROOM_W + 70 - halfW);
        const cy = halfH > ROOM_H / 2 + 70 ? my : clamp((y0 + y1) / 2, ROOM_Y - 70 + halfH, ROOM_Y + ROOM_H + 70 - halfH);
        // плавно подъезжаем (в первый кадр — сразу)
        const s = camera.ready ? 0.08 : 1;
        camera.ready = true;
        camera.zoom += (zoom - camera.zoom) * s;
        camera.cx = (camera.cx ?? cx) + (cx - (camera.cx ?? cx)) * s;
        camera.cy = (camera.cy ?? cy) + (cy - (camera.cy ?? cy)) * s;
        camera.ox = viewW / 2 - camera.cx * camera.zoom;
        camera.oy = top + viewH / 2 - camera.cy * camera.zoom;
    },

    draw() {                                                    // в мире: зона, ящики, полоски жизней
        if (!arenaView) return;
        const { zoneR, crates, hp } = arenaView;
        const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2;
        // всё за зоной — тёмно-красное (прямоугольник комнаты с круглой дыркой)
        ctx.save();
        ctx.beginPath(); ctx.rect(ROOM_X, ROOM_Y, ROOM_W, ROOM_H); ctx.clip();   // рисуем только внутри комнаты
        ctx.fillStyle = 'rgba(120,0,30,0.35)';
        ctx.beginPath();
        ctx.rect(ROOM_X, ROOM_Y, ROOM_W, ROOM_H);
        ctx.arc(cx, cy, zoneR, 0, Math.PI * 2, true);
        ctx.fill();
        ctx.strokeStyle = '#ff2e55'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, zoneR, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        for (const [x, y] of crates) drawEmoji('🎁', x, y + Math.sin(frame / 10 + x) * 3, 28);
        // над каждым игроком — точная полоска жизней (видно каждый удар)
        for (const p of players) {
            const k = hp[p.index];
            if (k === undefined || p.dead) continue;
            ctx.fillStyle = '#1a1030'; ctx.fillRect(p.x - 24, p.y - 34, 48, 6);
            ctx.fillStyle = k > 0.5 ? '#3dff8a' : k > 0.25 ? '#ffe600' : '#ff2e55';
            ctx.fillRect(p.x - 24, p.y - 34, 48 * k, 6);
        }
    },

    drawHud() {                                                 // на экране: счёт внизу
        if (!arenaView) return;
        const { wins, round } = arenaView;
        const score = players.map(p => `${p.emoji} ${wins[p.index] || 0}`).join('   ');
        glowText(`⚔️ РАУНД ${round}   ·   ${score}   ·   до ${ARENA.winsNeeded} побед`, W / 2, H - 14, 18, '#ffd23f');
    },

    save() { return arenaView; },
    load(s) { arenaView = s; },
});

// Что рисовать (и что отправить клиентам): готовим в конце кадра
let arenaView = null;
MODS.push({
    update() {
        arenaView = arenaMode && arena && room.type === 'arena'
            ? { zoneR: Math.round(arena.zoneR), crates: arena.crates.map(c => [Math.round(c.x), Math.round(c.y)]), wins: arena.wins, round: arena.round,
                hp: Object.fromEntries(players.map(p => [p.index, Math.max(0, +(p.arenaHp / (p.maxHp * ARENA.hpPerHeart)).toFixed(3))])) }
            : null;
    },
});
