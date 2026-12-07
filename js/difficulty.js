// =============================================================
//  ВСТАВКА 2. difficulty.js — СЛОЖНОСТЬ.
//  1) Чем больше игроков, тем больше врагов и у них больше жизней.
//  2) Чем больше комнат зачистили, тем выше УГРОЗА: враги крепче,
//     быстрее, чаще бывают элитными, а потом бьют на 2 сердца.
//  Все числа — в таблице DIFFICULTY. Крутите их, чтобы настроить игру!
// =============================================================

const DIFFICULTY = {
    hpPerPlayer: 0.5,       // каждый игрок сверх первого: +50% жизней врагам
    extraPerPlayer: 1,      // ...и +1 лишний враг в каждой комнате
    hpPerThreat: 0.12,      // каждый уровень угрозы: +12% жизней
    speedPerThreat: 0.03,   // ...и +3% скорости (но не больше чем в 1.5 раза)
    eliteChance: 0.03,      // шанс элитного врага за уровень угрозы (не больше 25%)
    hitHarderAt: 10,        // с этой угрозы враги снимают по 2 сердца
    bossHpPerThreat: 0.05,  // босс тоже крепнет
};

let roomsCleared = 0;       // сколько комнат зачищено за весь забег

// Уровень угрозы: 1 за каждые 2 зачищенные комнаты
function threat() { return Math.floor(roomsCleared / 2); }

// ---------- 1. Новый забег — угроза с нуля ----------
const startRunEasy = startRun;
startRun = function () {
    roomsCleared = 0;
    startRunEasy();
};

// ---------- 2. Каждый враг рождается сильнее ----------
const spawnEnemyEasy = spawnEnemy;
spawnEnemy = function (char, x, y) {
    const e = spawnEnemyEasy(char, x, y);
    if (!e) return null;
    e.char = char;                                          // запомним, кто это (для лишних врагов)
    const k = 1 + DIFFICULTY.hpPerPlayer * (players.length - 1) + DIFFICULTY.hpPerThreat * threat();
    e.hp = e.maxHp = Math.ceil(e.hp * k);
    e.speed *= Math.min(1.5, 1 + DIFFICULTY.speedPerThreat * threat());
    // Элитный враг: больше, вдвое крепче, светится золотом
    if (Math.random() < Math.min(0.25, DIFFICULTY.eliteChance * threat())) {
        e.elite = true;
        e.r = Math.round(e.r * 1.3);
        e.hp = e.maxHp = e.hp * 2;
        e.points *= 3;
    }
    return e;
};

// ---------- 3. Босс тоже крепнет ----------
const spawnBossEasy = spawnBoss;
spawnBoss = function (x, y) {
    const b = spawnBossEasy(x, y);
    b.hp = b.maxHp = Math.round(b.maxHp * (1 + DIFFICULTY.bossHpPerThreat * threat()));
    return b;
};

// ---------- 4. Больше игроков — больше врагов в комнате ----------
const enterRoomEasy = enterRoom;
enterRoom = function (r, cameFrom) {
    enterRoomEasy(r, cameFrom);
    const normal = enemies.filter(e => !e.boss && e.char);
    if (!normal.length) return;                             // пустая комната или босс
    const extra = DIFFICULTY.extraPerPlayer * (players.length - 1);
    for (let i = 0; i < extra; i++) {
        const twin = pick(normal);                          // копия случайного врага комнаты
        spawnEnemy(twin.char, ROOM_X + ROOM_W / 2 + rand(-120, 120), ROOM_Y + ROOM_H / 2 + rand(-60, 60));
    }
};

// ---------- 5. Считаем зачищенные комнаты ----------
const checkRoomClearEasy = checkRoomClear;
checkRoomClear = function () {
    const before = room.cleared;
    checkRoomClearEasy();
    if (!before && room.cleared) {
        const old = threat();
        roomsCleared++;
        if (threat() > old) banner(`УГРОЗА ${threat()}`, threatColor());
    }
};

// ---------- 6. Поздно в игре враги бьют больнее ----------
const hurtPlayerEasy = hurtPlayer;
hurtPlayer = function (p, amount = 1) {
    if (threat() >= DIFFICULTY.hitHarderAt) amount++;
    hurtPlayerEasy(p, amount);
};

// Цвет угрозы: зелёный → жёлтый → красный
function threatColor(t = threat()) { return t < 4 ? '#3dff8a' : t < 8 ? '#ffe600' : '#ff3b3b'; }

// ---------- Мод: показать угрозу и элитных врагов ----------
let threatView = 0, eliteView = [];
MODS.push({
    update() {
        threatView = threat();
        eliteView = enemies.filter(e => e.elite && e.spawn <= 0).map(e => [Math.round(e.x), Math.round(e.y), e.r]);
    },
    draw() {
        for (const [x, y, r] of eliteView) {                // золотая пунктирная корона вокруг элиты
            ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -frame;
            ctx.beginPath(); ctx.arc(x, y, r + 7, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
            drawEmoji('👑', x, y - r - 12, 14);
        }
    },
    drawHud() {                                             // шкала — поверх экрана, без камеры
        if (room && room.type === 'arena') return;
        const bars = '▮'.repeat(Math.min(threatView, 12)) + '▯'.repeat(Math.max(0, 12 - threatView));
        glowText(`УГРОЗА ${threatView}  ${bars}`, W / 2, 50, 15, threatColor(threatView));
    },
    save() { return { t: threatView, e: eliteView }; },        // для игры по сети
    load(s) { threatView = s.t; eliteView = s.e; },
});
