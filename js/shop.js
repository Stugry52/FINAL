// =============================================================
//  ВСТАВКА 4. shop.js — МОНЕТЫ и МАГАЗИН.
//  Из врагов падают монеты 🪙 (из элитных — больше, из босса — дождь).
//  Монеты у каждого игрока свои. На каждом этаже есть магазин 🛒:
//  встал на товар — купил, если хватает денег.
// =============================================================

let coins = [];                        // монеты на полу текущей комнаты

const isLegend = u => u.rarity === 'legendary';     // условие «только легендарки»

// Товары магазина. price — базовая цена, на каждом этаже дороже на 25%
const SHOP_ITEMS = [
    { icon: '❤️', name: 'Лечение',      price: 4,  can: p => p.hp < p.maxHp, buy: p => p.hp = Math.min(p.maxHp, p.hp + 2) },
    { icon: '💖', name: '+1 сердце',     price: 10, buy: p => { p.maxHp++; p.hp++; } },
    { icon: '🎁', name: 'Предмет',       price: 15, can: p => rollUpgrades(p, 1).length > 0, buy: p => openItemPick(p) },
    { icon: '⭐', name: 'Легендарка',    price: 35, can: p => rollUpgrades(p, 1, isLegend).length > 0,
      buy: p => openItemPick(p, isLegend) },
];
const priceOf = item => Math.round(item.price * (1 + 0.25 * (floorNum - 1)));

// ---------- 1. Монеты падают из врагов ----------
function dropCoins(x, y, count) {
    for (let i = 0; i < count; i++)
        coins.push({ x: x + rand(-20, 20), y: y + rand(-20, 20), vx: rand(-2, 2), vy: rand(-2, 2) });
}
const killEnemyNoCoins = killEnemy;
killEnemy = function (e, owner) {
    if (e.dead) return;
    killEnemyNoCoins(e, owner);
    if (!owner) return;                                    // камикадзе сам взорвался — денег нет
    if (e.boss) dropCoins(e.x, e.y, 20);
    else if (e.elite) dropCoins(e.x, e.y, 5);
    else if (Math.random() < 0.5) dropCoins(e.x, e.y, 1);
};

// В новой комнате монеты старой исчезают (не успел — не собрал)
const enterRoomNoCoins = enterRoom;
enterRoom = function (r, cameFrom) {
    coins = [];
    enterRoomNoCoins(r, cameFrom);
};

// ---------- 2. Магазин: на каждом этаже одна тупиковая комната ----------
const generateFloorNoShop = generateFloor;
generateFloor = function () {
    generateFloorNoShop();
    const free = [...rooms.values()].filter(r => r.type === 'normal');
    const deadEnd = free.filter(r => countNeighbors(r.gx, r.gy) === 1);
    const shop = pick(deadEnd.length ? deadEnd : free);
    if (!shop) return;
    shop.type = 'shop';
    shop.layout = cleanLayout(EMPTY_LAYOUT);
    shop.cleared = true;                                    // врагов нет, двери открыты
    shop.shop = SHOP_ITEMS.map((item, i) => ({
        ...item, sold: false, x: ROOM_X + ROOM_W / 2 + (i - 1.5) * 150, y: ROOM_Y + ROOM_H / 2 + 20,
    }));
};

// На двери в магазин — тележка
const drawDoorNoShop = drawDoor;
drawDoor = function (dir, target) {
    drawDoorNoShop(dir, target);
    if (target.type !== 'shop') return;
    const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2;
    const pos = { up: [cx, ROOM_Y - 19], down: [cx, ROOM_Y + ROOM_H + 19], left: [ROOM_X - 19, cy], right: [ROOM_X + ROOM_W + 19, cy] }[dir];
    drawEmoji('🛒', pos[0], pos[1], 22);
};

// ---------- 3. Мод: подбор монет, покупки, картинка ----------
MODS.push({
    update() {
        // монеты разлетаются, а рядом с игроком — притягиваются к нему (магнит)
        for (const c of coins) {
            c.x += c.vx; c.y += c.vy; c.vx *= 0.9; c.vy *= 0.9;
            const p = nearestPlayer(c);
            if (!p || p.dead) continue;
            const d = dist(c, p);
            if (d < 90) { c.x += (p.x - c.x) * 0.15; c.y += (p.y - c.y) * 0.15; }
            if (d < p.r + 8) { c.taken = true; p.coins++; sound(1300 + rand(0, 200), 0.05, 'square', 0.02); }
        }
        coins = coins.filter(c => !c.taken);

        // покупки: игрок встал на товар
        if (!room || !room.shop) return;
        for (const item of room.shop) {
            if (item.sold) continue;
            if (item.wait > 0) { item.wait--; continue; }
            for (const p of livingPlayers()) {
                if (dist(p, item) > 30) continue;
                const price = priceOf(item);
                if (item.can && !item.can(p)) { floatText(item.x, item.y - 40, 'Не нужно', '#9a9ad0'); item.wait = 60; break; }
                if (p.coins < price) { floatText(item.x, item.y - 40, `Нужно ${price} 🪙`, '#ff3b3b'); item.wait = 60; break; }
                p.coins -= price;
                item.sold = true;
                explode(item.x, item.y, '#ffd23f', 30);
                sound(990, 0.1, 'square', 0.05); sound(1320, 0.2, 'square', 0.05);
                floatText(item.x, item.y - 40, `Куплено: ${item.name}`, '#3dff8a');
                item.buy(p);
                break;
            }
        }
    },
    draw() {
        for (const c of coins) drawEmoji('🪙', c.x, c.y, 16);
        if (room && room.shop) {
            drawEmoji('🧙', ROOM_X + ROOM_W / 2, ROOM_Y + 70, 46);
            glowText('МАГАЗИН — встань на товар, чтобы купить', ROOM_X + ROOM_W / 2, ROOM_Y + 125, 18, '#ffd23f');
            for (const item of room.shop) {
                if (item.sold) { glowText('продано', item.x, item.y, 14, '#55557a'); continue; }
                ctx.fillStyle = '#1b1b3a'; ctx.fillRect(item.x - 34, item.y + 16, 68, 24);
                ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.strokeRect(item.x - 34, item.y + 16, 68, 24);
                drawEmoji(item.icon, item.x, item.y - 4 + Math.sin(frame / 12 + item.x) * 3, 34);
                glowText(`${priceOf(item)} 🪙`, item.x, item.y + 33, 15, '#ffd23f');
                glowText(item.name, item.x, item.y - 36, 13, '#c8c8f0');
            }
        }
        // кошельки игроков — под табло
    },
    drawHud() {                                             // кошельки — поверх экрана, без камеры
        if (room && room.type === 'arena') return;
        const purse = players.map(p => (players.length > 1 ? `${p.index + 1}: ` : '') + `${p.coins || 0} 🪙`).join('   ');
        glowText(purse, W / 2 + 230, 50, 15, '#ffd23f');
    },
    // Сеть: монеты на полу, кошельки, товары магазина
    save() {
        return {
            c: coins.map(c => [Math.round(c.x), Math.round(c.y)]),
            w: players.map(p => p.coins),
            s: room && room.shop ? room.shop.map(i => [i.icon, i.name, i.price, i.sold ? 1 : 0, Math.round(i.x), Math.round(i.y)]) : null,
        };
    },
    load(s) {
        coins = s.c.map(([x, y]) => ({ x, y }));
        players.forEach((p, i) => p.coins = s.w[i]);
        if (room) room.shop = s.s && s.s.map(([icon, name, price, sold, x, y]) => ({ icon, name, price, sold, x, y }));
    },
});
