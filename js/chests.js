// =============================================================
//  ВСТАВКА 5. chests.js — ЛИЧНЫЕ СУНДУКИ.
//  После зачистки комнаты может появиться сундук 📦 с номером игрока.
//  Открыть его может ТОЛЬКО этот игрок — остальные видят надпись
//  «Это сундук игрока 2». Сундук достаётся тому, у кого их меньше всех,
//  поэтому никто не заберёт всё себе.
// =============================================================

let CHEST_CHANCE = 0.45;              // шанс сундука после зачистки обычной комнаты (let — можно менять из консоли)

// Что лежит в сундуке: шанс → награда
const CHEST_LOOT = [
    { chance: 0.10, text: '⭐ ЛЕГЕНДАРКА!', give: p => openItemPick(p, rollUpgrades(p, 1, isLegend).length ? isLegend : null) },
    { chance: 0.45, text: '🎁 Предмет',      give: p => openItemPick(p) },
    { chance: 0.30, text: '🪙 Монеты',       give: p => dropCoins(p.x, p.y - 40, randInt(5, 10)) },
    { chance: 0.15, text: '💖 +1 сердце',    give: p => { p.maxHp++; p.hp++; } },
];

// Кому достанется сундук: у кого меньше всего сундуков (при равенстве — случайно)
function chestOwner() {
    const fewest = Math.min(...players.map(p => p.chestsGot || 0));
    return pick(players.filter(p => (p.chestsGot || 0) === fewest));
}

// ---------- 1. После зачистки — шанс сундука ----------
const checkRoomClearNoChest = checkRoomClear;
checkRoomClear = function () {
    const before = room.cleared;
    checkRoomClearNoChest();
    if (before || !room.cleared || room.type !== 'normal') return;
    if (Math.random() > CHEST_CHANCE) return;
    const p = chestOwner();
    p.chestsGot = (p.chestsGot || 0) + 1;
    room.chests = room.chests || [];
    room.chests.push({ ...freeSpot(), owner: p.index, open: false });
    banner(`📦 Сундук для игрока ${p.index + 1}!`, PLAYER_MARK[p.index]);
};

// Случайная свободная клетка комнаты (не камень), чтобы до сундука можно было дойти
function freeSpot() {
    for (let tries = 0; tries < 100; tries++) {
        const col = randInt(2, COLS - 3), row = randInt(1, ROWS - 2);
        if (room.layout[row][col] !== '#') return { x: ROOM_X + col * TILE + TILE / 2, y: ROOM_Y + row * TILE + TILE / 2 };
    }
    return { x: ROOM_X + ROOM_W / 2, y: ROOM_Y + ROOM_H / 2 };
}

// Открыть: случайная награда по шансам из CHEST_LOOT
function openChest(c, p) {
    c.open = true;
    let roll = Math.random();
    const loot = CHEST_LOOT.find(l => (roll -= l.chance) <= 0) || CHEST_LOOT[1];
    explode(c.x, c.y, PLAYER_MARK[p.index], 40, 7);
    sound(660, 0.15, 'triangle', 0.06); sound(990, 0.3, 'triangle', 0.06);
    floatText(c.x, c.y - 40, loot.text, '#ffd23f');
    loot.give(p);
}

// ---------- 2. Мод: открытие и картинка ----------
let chestView = [];
MODS.push({
    update() {
        if (!room.chests) { chestView = []; return; }
        for (const c of room.chests) {
            if (c.wait > 0) c.wait--;
            for (const p of livingPlayers()) {
                if (c.open || dist(p, c) > p.r + 24) continue;
                if (p.index === c.owner) { openChest(c, p); continue; }        // хозяин — открывает
                if (c.wait > 0) continue;                                       // надпись уже висит
                floatText(c.x, c.y - 40, `Это сундук игрока ${c.owner + 1}`, PLAYER_MARK[c.owner]);
                c.wait = 60;                                                    // не чаще раза в секунду
            }
        }
        room.chests = room.chests.filter(c => !c.open);
        chestView = room.chests.map(c => [Math.round(c.x), Math.round(c.y), c.owner]);
    },
    draw() {
        for (const [x, y, owner] of chestView) {
            const color = PLAYER_MARK[owner];
            glowCircle(x, y, 26 + Math.sin(frame / 10) * 2, color, 25);
            glowCircle(x, y, 22, '#06060f', 0);
            drawEmoji('📦', x, y, 30);
            if (players.length > 1) glowText(String(owner + 1), x + 20, y - 20, 16, color);
        }
    },
    save() { return chestView; },
    load(s) { chestView = s; },
});
