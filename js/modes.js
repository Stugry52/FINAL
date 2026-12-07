// =============================================================
//  ВСТАВКА 4. modes.js — РЕЖИМЫ ИГРЫ + РЕЖИМ «ОРДА»
//  Новый файл js/modes.js (подключить в index.html ПЕРЕД net.js)
//
//  Идея: «режим» — это объект с функциями-«розетками»:
//    start()   — что сделать в начале забега (вместо обычного подземелья)
//    update()  — что делать каждый кадр
//    hud()     — что дорисовать поверх экрана
//    overText()— что написать на экране GAME OVER
//  Движок ничего не знает про режимы — мы просто «оборачиваем»
//  startRun и gameOver и спрашиваем: какой сейчас режим?
// =============================================================

const MODES = {
    dungeon: { icon: '🏰', name: 'Подземелье', desc: 'классика: этажи, комнаты, боссы' },
};
let GAME_MODE = localStorage.getItem('neon-mode') || 'dungeon';

// ---------- 1. Переключатель режимов в меню ----------
const modeStyle = document.createElement('style');
modeStyle.textContent = `
  .modebar { display:flex; gap:8px; justify-content:center; flex-wrap:wrap; margin:4px 0 12px; }
  .modebar button { font:inherit; font-size:14px; color:#cfd3ff; background:#11112a; border:1px solid #2b2b55;
                    border-radius:999px; padding:6px 14px; cursor:pointer; transition:.15s; }
  .modebar button:hover { border-color:#5a5aa8; }
  .modebar button.on { color:#06060f; background:var(--c, #00f0ff); border-color:transparent;
                       box-shadow:0 0 14px var(--c, #00f0ff); font-weight:700; }
  .modedesc { font-size:13px; color:#8a8ab8; margin:-6px 0 10px; min-height:16px; }`;
document.head.append(modeStyle);

const MODE_COLORS = ['#00f0ff', '#ff2e88', '#ffe600', '#3dff8a', '#b14cff'];
const modeBars = [];                                    // переключателей два: в меню и в лобби

function makeModeBar(parent, before) {
    const bar = document.createElement('div');
    bar.className = 'modebar';
    const desc = document.createElement('div');
    desc.className = 'modedesc';
    parent.insertBefore(bar, before);
    parent.insertBefore(desc, before);
    modeBars.push({ bar, desc });
    refreshModeBars();
}

function refreshModeBars() {
    for (const { bar, desc } of modeBars) {
        bar.innerHTML = '';
        Object.entries(MODES).forEach(([key, m], i) => {
            const b = document.createElement('button');
            b.textContent = `${m.icon} ${m.name}`;
            b.style.setProperty('--c', MODE_COLORS[i % MODE_COLORS.length]);
            if (key === GAME_MODE) b.className = 'on';
            b.onclick = () => setMode(key);
            bar.append(b);
        });
        desc.textContent = MODES[GAME_MODE].desc;
    }
}

function setMode(key) {
    if (!MODES[key]) key = 'dungeon';
    GAME_MODE = key;
    localStorage.setItem('neon-mode', key);
    refreshModeBars();
    showRecords();                                      // у каждого режима — своя таблица рекордов
}

makeModeBar(document.getElementById('menu'), document.querySelector('#menu .cards'));
makeModeBar(document.getElementById('lobby'), document.getElementById('lobby-start'));

// ---------- 2. Старт забега: спросить режим ----------
const startRunNoModes = startRun;
startRun = function () {
    startRunNoModes();
    if (typeof arenaMode !== 'undefined' && arenaMode) return;   // арена — отдельная история
    const m = MODES[GAME_MODE];
    if (m.start) m.start();
};

// Где писать надписи режима: внизу экрана, а если есть полоска босса — повыше неё
const modeHudY = (up = 0) => (enemies.some(e => e.boss) ? H - 84 : H - 22) - up;

// ---------- 3. Каждый кадр — update режима ----------
MODS.push({
    update() {
        if (state !== 'play' || paused || picking) return;
        const m = MODES[GAME_MODE];
        if (m.update) m.update();
    },
    drawHud() {
        if (state !== 'play' && state !== 'over') return;
        const m = MODES[GAME_MODE];
        if (m.hud) m.hud();
    },
    // по сети: клиенту нужно знать режим и цифры для надписей
    save() { const m = MODES[GAME_MODE]; return { k: GAME_MODE, v: m.save ? m.save() : 0 }; },
    load(s) {
        if (s.k !== GAME_MODE) { GAME_MODE = s.k; refreshModeBars(); }
        const m = MODES[GAME_MODE];
        if (m.load && s.v) m.load(s.v);
        if (state === 'over') setOverText();
    },
});

// ---------- 4. Рекорды: у каждого режима своя таблица ----------
const recordsKeyOf = () => GAME_MODE === 'dungeon' ? RECORDS_KEY : RECORDS_KEY + '-' + (MODES[GAME_MODE].recordKey ? MODES[GAME_MODE].recordKey() : GAME_MODE);
loadRecords = function () {
    try { return JSON.parse(localStorage.getItem(recordsKeyOf())) || []; } catch (e) { return []; }
};
saveRecords = function (list) {
    try { localStorage.setItem(recordsKeyOf(), JSON.stringify(list)); } catch (e) {}
};
// Таблица: вместо «этаж 3» режим сам пишет, чем мерить (волна, время...)
recordsTable = function (list, highlight) {
    const rows = list.map((r, i) => {
        const st = r === highlight ? ' style="color:#ffd23f;font-weight:800"' : '';
        return `<tr><td${st}>${i + 1}</td><td${st}>${r.name}</td><td${st}>${r.heroes}</td><td${st}>${r.label || 'этаж ' + r.floor}</td><td${st}>${r.score}</td></tr>`;
    }).join('');
    const title = `<tr><td colspan="5" style="color:#8a8ab8">${MODES[GAME_MODE].icon} ${MODES[GAME_MODE].name}</td></tr>`;
    return `<table class="controls" style="margin:8px auto 0">${title}${rows || '<tr><td colspan="5">рекордов пока нет</td></tr>'}</table>`;
};

// ---------- 5. Конец забега: подписать результат по-своему ----------
function setOverText() {
    const m = MODES[GAME_MODE];
    const line = document.querySelector('#over p');
    if (!line) return;
    if (m.overText) line.innerHTML = m.overText();
    else line.innerHTML = `Дошли до этажа <b id="over-floor">${floorNum}</b> · очки <b id="over-score">${score}</b>`;
}

const gameOverNoModes = gameOver;
gameOver = function () {
    gameOverNoModes();                                  // тут уже сохранился рекорд (вставка «Рекорды»)
    if (typeof arenaMode !== 'undefined' && arenaMode) return;
    const m = MODES[GAME_MODE];
    if (m.record && lastRecord) {                       // режим сам решает, что записать и как сортировать
        const list = loadRecords();
        const mine = list.find(r => r.time === lastRecord.time);
        if (mine) Object.assign(mine, m.record());
        list.sort(m.sortRecords || ((a, b) => b.floor - a.floor || b.score - a.score));
        saveRecords(list.slice(0, 10));
        showRecords();
    }
    setOverText();
};
showRecords();

// =============================================================
//  РЕЖИМ «ОРДА»: одна большая комната, волны врагов без конца
//    каждая 3-я волна — предметы, каждая 5-я — босс
// =============================================================
const HORDE_LAYOUT = [
    '.................',
    '.................',
    '....#.......#....',
    '.................',
    '.................',
    '.................',
    '....#.......#....',
    '.................',
    '.................',
];
// Какие враги появляются с какой волны
const HORDE_UNLOCK = [[1, '12'], [2, '7'], [3, '4'], [4, '6'], [5, '38'], [7, 'b'], [8, '5'], [9, 'a'], [10, 'c'], [12, 'd']];

let horde = null;     // { wave, pause, queue, best }

MODES.horde = {
    icon: '🌊', name: 'Орда', desc: 'одна арена, волны врагов без конца: сколько продержитесь?',
    start() {
        setRoomSize(17, 9);
        rooms = new Map();
        const r = makeRoom(4, 4, 'horde');             // одна комната без соседей — значит, без дверей
        r.layout = cleanLayout(HORDE_LAYOUT);
        r.cleared = true;
        horde = { wave: 0, pause: 150, queue: [] };
        enterRoom(r, null);
        banner('🌊 ОРДА', '#00f0ff');
    },
    update() {
        if (!horde || room.type !== 'horde') return;
        if (room.portal) room.portal = null;           // после босса портал не нужен — остаёмся тут
        // враги волны выходят не все сразу, а по одному
        if (horde.queue.length && frame % 14 === 0) {
            const ch = horde.queue.shift();
            const spot = hordeSpawnSpot();
            room.cleared = false;                       // пока идёт волна — комната «не зачищена»
            if (ch === 'BOSS') spawnBoss(spot.x, spot.y);
            else spawnEnemy(ch, spot.x, spot.y);
        }
        if (horde.queue.length || enemies.length) return;
        // волна зачищена — передышка и следующая
        if (horde.pause === 150 && horde.wave > 0) hordeReward();
        if (--horde.pause > 0) return;
        horde.pause = 150;
        nextHordeWave();
    },
    hud() {
        if (!horde) return;
        glowText(`🌊 ВОЛНА ${horde.wave}`, W / 2, modeHudY(), 20, '#00f0ff');   // сверху место занято — пишем внизу
        const left = NET.role === 'client' ? horde.left : horde.queue.length + enemies.length;   // сколько врагов осталось
        if (state === 'play' && left === 0 && horde.pause < 150)
            glowText(`следующая через ${Math.ceil(horde.pause / 60)}…`, W / 2, modeHudY(26), 14, '#ffffff');
    },
    save() { return horde && { w: horde.wave, p: horde.pause, l: horde.queue.length + enemies.length }; },
    load(s) { horde = horde || { queue: [] }; horde.wave = s.w; horde.pause = s.p; horde.left = s.l; },
    record() { return { floor: horde.wave, label: `волна ${horde.wave}` }; },
    overText() { return `Продержались <b id="over-floor">${horde ? horde.wave : 0}</b> волн · очки <b id="over-score">${score}</b>`; },
};

// Место появления: у края комнаты, подальше от игроков
function hordeSpawnSpot() {
    let best = null;
    for (let i = 0; i < 12; i++) {
        const side = randInt(0, 3);
        const x = side === 0 ? ROOM_X + 40 : side === 1 ? ROOM_X + ROOM_W - 40 : rand(ROOM_X + 40, ROOM_X + ROOM_W - 40);
        const y = side === 2 ? ROOM_Y + 40 : side === 3 ? ROOM_Y + ROOM_H - 40 : rand(ROOM_Y + 40, ROOM_Y + ROOM_H - 40);
        const o = { x, y, r: 16 };
        if (blocked(o)) continue;
        const far = Math.min(...livingPlayers().map(p => dist(p, o)), 9999);
        if (!best || far > best.far) best = { x, y, far };
    }
    return best || { x: ROOM_X + ROOM_W / 2, y: ROOM_Y + 60 };
}

function nextHordeWave() {
    horde.wave++;
    const w = horde.wave;
    floorNum = 1 + Math.floor((w - 1) / 3);             // каждые 3 волны враги крепче (и цвет арены другой)
    room.cleared = false;                               // после волны движок оживит павших — как после комнаты
    let pool = '';
    for (const [from, chars] of HORDE_UNLOCK) if (w >= from) pool += chars;
    const count = 5 + Math.floor(w * 1.6);
    horde.queue = [];
    for (let i = 0; i < count; i++) horde.queue.push(pick(pool.split('')));
    if (w % 5 === 0) {                                  // волна с боссом
        horde.queue.unshift('BOSS');
        horde.queue.length = Math.ceil(horde.queue.length / 2);   // свиты поменьше
        banner(`🌊 ВОЛНА ${w} — БОСС!`, '#ff2e55');
        sound(110, 0.8, 'sawtooth', 0.07);
    } else {
        banner(`🌊 ВОЛНА ${w}`, floorColor());
        sound(330, 0.2, 'triangle', 0.06);
    }
}

// Награда за волну: каждая 3-я — пьедесталы с предметами, иначе сердечко
function hordeReward() {
    const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2;
    if (horde.wave % 3 === 0) {
        room.pedestals = room.pedestals.filter(s => !s.taken);
        players.forEach((p, i) => room.pedestals.push({ x: cx + (i - (players.length - 1) / 2) * 140, y: cy, taken: false }));
        banner('🎁 НАГРАДА ЗА ВОЛНУ', '#ffd23f');
    } else if (Math.random() < 0.5) {
        room.pickups.push({ type: 'heart', x: cx, y: cy });
    }
}

// =============================================================
//  ВСТАВКА 5. БОСС-РАШ И ЗАБЕГ ДНЯ (в конец modes.js)
// =============================================================

// ---------- БОСС-РАШ: все 4 босса подряд на время ----------
let rush = null;     // { order, i, t, pause, alive, done }

function timeText(frames) {                         // 3725 кадров → «1:02»
    const s = Math.floor(frames / 60);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

MODES.bossrush = {
    icon: '👑', name: 'Босс-раш', desc: 'четыре босса подряд, между ними — предметы. На время!',
    start() {
        rooms = new Map();
        const r = makeRoom(4, 4, 'rush');
        r.layout = cleanLayout(BOSS_LAYOUT);
        r.cleared = true;
        const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);   // перемешать порядок боссов
        rush = { order, i: 0, t: 0, pause: 120, alive: false, done: false };
        enterRoom(r, null);
        banner('👑 БОСС-РАШ', '#ffe600');
    },
    update() {
        if (!rush || room.type !== 'rush' || rush.done) return;
        if (room.portal) room.portal = null;            // портала нет — следующий босс придёт сам
        rush.t++;                                       // секундомер идёт всегда (кроме паузы и выбора предмета)
        if (rush.alive) {
            if (!enemies.some(e => e.boss)) { rush.alive = false; rush.i++; rush.pause = 240; }
            return;
        }
        if (rush.i >= rush.order.length) {              // все повержены — ПОБЕДА
            rush.done = true;
            gameOver();
            document.querySelector('#over h2').textContent = '🏆 ПОБЕДА!';
            return;
        }
        if (--rush.pause > 0) return;
        floorNum = 1 + rush.i;                          // каждый следующий босс крепче
        room.cleared = false;
        nextBoss = rush.order[rush.i];
        spawnBoss(ROOM_X + ROOM_W / 2, ROOM_Y + 120);
        banner(`${BOSS.emoji} ${BOSS.name} · ${rush.i + 1}/4`, BOSS.color);
        sound(110, 0.8, 'sawtooth', 0.07);
        rush.alive = true;
    },
    hud() {
        if (!rush) return;
        glowText(`👑 БОСС ${Math.min(rush.i + 1, 4)}/4  ·  ⏱ ${timeText(rush.t)}`, W / 2, modeHudY(), 20, '#ffe600');
        if (state === 'play' && !rush.alive && rush.i > 0 && rush.i < 4)
            glowText(`следующий босс через ${Math.ceil(rush.pause / 60)}…`, W / 2, modeHudY(26), 14, '#ffffff');
    },
    save() { return rush && { i: rush.i, t: rush.t, p: rush.pause, a: rush.alive ? 1 : 0, d: rush.done ? 1 : 0 }; },
    load(s) { rush = rush || {}; Object.assign(rush, { i: s.i, t: s.t, pause: s.p, alive: !!s.a, done: !!s.d }); },
    // рекорд: сначала больше боссов, при равенстве — меньше время
    record() { return { floor: rush.i, secs: Math.floor(rush.t / 60), label: rush.done ? `⏱ ${timeText(rush.t)}` : `боссов ${rush.i}/4` }; },
    sortRecords: (a, b) => b.floor - a.floor || (a.secs || 0) - (b.secs || 0),
    overText() {
        return rush && rush.done
            ? `Все 4 босса за <b id="over-floor">${timeText(rush.t)}</b> · очки <b id="over-score">${score}</b>`
            : `Побеждено боссов: <b id="over-floor">${rush ? rush.i : 0}/4</b> · ⏱ ${rush ? timeText(rush.t) : '0:00'} · очки <b id="over-score">${score}</b>`;
    },
};

// ---------- ЗАБЕГ ДНЯ: одно и то же подземелье у всех в этот день ----------
//  Секрет — «генератор случайных чисел с зерном» (seed).
//  Math.random каждый раз выдаёт новые числа, а наш rng с одинаковым
//  зерном выдаёт ОДИНАКОВЫЕ. Зерно = сегодняшняя дата.
function seededRandom(seed) {                       // алгоритм mulberry32: маленький и быстрый
    return function () {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const todayStr = () => new Date().toLocaleDateString('ru-RU');          // «05.12.2026»
const todaySeed = () => todayStr().split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);

MODES.daily = {
    icon: '📅', name: 'Забег дня', desc: `одна карта на всех на ${todayStr()} — сравните рекорды с друзьями`,
    recordKey: () => 'daily-' + todayStr(),         // таблица рекордов — своя на каждый день
    hud() { glowText(`📅 ЗАБЕГ ДНЯ ${todayStr()}`, W / 2, modeHudY(), 16, '#3dff8a'); },
};

// Пока строится этаж — подменяем Math.random на «рандом дня»
const generateFloorNoDaily = generateFloor;
generateFloor = function () {
    if (GAME_MODE !== 'daily') return generateFloorNoDaily();
    const realRandom = Math.random;
    Math.random = seededRandom(todaySeed() + floorNum * 1000);           // у каждого этажа своё зерно
    try { generateFloorNoDaily(); }
    finally { Math.random = realRandom; }                                // обязательно вернуть настоящий!
};

refreshModeBars();       // в меню появились новые кнопки
