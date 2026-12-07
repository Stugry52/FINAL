// =============================================================
//  ВСТАВКА 3+. extras.js — ТЕЛЕПОРТ, СОЮЗНИКИ ИДУТ С ВАМИ, РЕКОРДЫ
//  1) M — карта на весь экран. Клик по зачищенной комнате — телепорт туда.
//  2) Клоны Призывателя и загипнотизированные мобы переходят из комнаты
//     в комнату вместе с героями и не исчезают, пока вокруг нет врагов.
//  3) Таблица рекордов: топ-10 на экране GAME OVER, тройка лидеров — в меню.
// =============================================================

// ---------- 1. ТЕЛЕПОРТ ПО КАРТЕ ----------
let mapOpen = false;

addEventListener('keydown', e => {
    if (e.code === 'KeyM' && state === 'play' && !picking) mapOpen = !mapOpen;
});

// Где на экране рисуется клетка комнаты (большие клетки 70×44)
const MAP_CELL_W = 70, MAP_CELL_H = 44;
function mapCellPos(r) {
    return { x: W / 2 + (r.gx - 4) * MAP_CELL_W - MAP_CELL_W / 2,
             y: H / 2 + 20 + (r.gy - 4) * MAP_CELL_H - MAP_CELL_H / 2 };
}
// Куда можно прыгнуть: комната посещена и зачищена, а текущая — тоже зачищена (из боя не сбежать)
function canTeleport(r) { return r !== room && r.visited && r.cleared && room.cleared; }

// Пока карта открыта — мир стоит на паузе
const updateNoMap = update;
update = function () {
    if (mapOpen && NET.role !== 'client') return;
    updateNoMap();
};

// Карта рисуется поверх всего, после обычного кадра
const drawNoMap = draw;
draw = function () {
    drawNoMap();
    if (!mapOpen || !room) return;
    ctx.fillStyle = 'rgba(5,5,13,0.92)';
    ctx.fillRect(0, 0, W, H);
    glowText('КАРТА · клик по зачищенной комнате — телепорт · M — закрыть', W / 2, 40, 20, '#00f0ff');
    for (const r of rooms.values()) {
        const known = r.visited || Object.keys(DIRS).some(d => { const n = neighbor(r, d); return n && n.visited; });
        if (!known) continue;
        const { x, y } = mapCellPos(r);
        const hover = mouse.x > x && mouse.x < x + MAP_CELL_W - 6 && mouse.y > y && mouse.y < y + MAP_CELL_H - 6;
        ctx.fillStyle = r === room ? '#ffffff' : canTeleport(r) ? (hover ? '#3dff8a' : '#3a3a7a') : '#1a1a33';
        ctx.fillRect(x, y, MAP_CELL_W - 6, MAP_CELL_H - 6);
        const icon = { boss: '💀', treasure: '👑', shop: '🛒' }[r.type];
        if (icon) drawEmoji(icon, x + (MAP_CELL_W - 6) / 2, y + (MAP_CELL_H - 6) / 2, 24);
    }
    if (!room.cleared) glowText('Сначала зачисти комнату!', W / 2, H - 30, 22, '#ff3b3b');
};

// Клик по карте
canvas.addEventListener('mousedown', e => {
    if (!mapOpen || e.button !== 0) return;
    if (NET.role === 'client') { banner('Телепортирует хост', '#ffd23f'); return; }
    for (const r of rooms.values()) {
        const { x, y } = mapCellPos(r);
        if (mouse.x > x && mouse.x < x + MAP_CELL_W - 6 && mouse.y > y && mouse.y < y + MAP_CELL_H - 6 && canTeleport(r)) {
            mapOpen = false;
            mouse.down = false;                       // чтобы клик не стал выстрелом
            enterRoom(r, null);
            banner('✨ Телепорт', '#3dff8a');
            sound(880, 0.2, 'sine', 0.06); sound(440, 0.3, 'sine', 0.05);
            return;
        }
    }
});

// ---------- 2. СОЮЗНИКИ ИДУТ С ВАМИ ----------
// Движок при входе в комнату очищает списки clones и allies. Обернём enterRoom:
// запомним союзников ДО входа и вернём их ПОСЛЕ — рядом с хозяином.
const enterRoomNoFriends = enterRoom;
enterRoom = function (r, cameFrom) {
    const keepClones = clones, keepAllies = allies.slice(-10);      // не больше 10 мобов-союзников
    enterRoomNoFriends(r, cameFrom);
    for (const f of [...keepClones, ...keepAllies]) {
        if (!players.includes(f.owner)) continue;                     // хозяин вышел из игры
        f.x = f.owner.x + rand(-40, 40);
        f.y = f.owner.y + rand(-40, 40);
        f.target = null;
    }
    clones = keepClones.filter(c => players.includes(c.owner));
    allies = keepAllies.filter(a => players.includes(a.owner));
};

MODS.push({
    update() {
        if (enemies.length) return;                                   // идёт бой — союзники дерутся сами
        for (const f of [...clones, ...allies]) {
            f.life++;                                                 // без врагов время жизни не тратится
            const d = dist(f, f.owner);
            if (d > 70) {                                             // отстал — догоняет хозяина
                const a = angleTo(f, f.owner);
                f.x += Math.cos(a) * Math.min(5, d - 70);
                f.y += Math.sin(a) * Math.min(5, d - 70);
            }
        }
    },
});

// ---------- 3. ТАБЛИЦА РЕКОРДОВ ----------
const RECORDS_KEY = 'neon-dungeon-records';
function loadRecords() {
    try { return JSON.parse(localStorage.getItem(RECORDS_KEY)) || []; } catch (e) { return []; }
}
function saveRecords(list) {
    try { localStorage.setItem(RECORDS_KEY, JSON.stringify(list)); } catch (e) {}
}
let myName = localStorage.getItem('neon-name') || 'Игрок';
let lastRecord = null;

// Таблица в HTML: место, имя, герои, этаж, очки
function recordsTable(list, highlight) {
    const rows = list.map((r, i) => {
        const st = r === highlight ? ' style="color:#ffd23f;font-weight:800"' : '';    // наш новый рекорд — золотом
        return `<tr><td${st}>${i + 1}</td><td${st}>${r.name}</td><td${st}>${r.heroes}</td><td${st}>этаж ${r.floor}</td><td${st}>${r.score}</td></tr>`;
    }).join('');
    return `<table class="controls" style="margin:8px auto 0">${rows || '<tr><td>рекордов пока нет</td></tr>'}</table>`;
}

// Блок рекордов на экране GAME OVER (создаём один раз)
const overBox = document.createElement('div');
overBox.innerHTML = `<p style="margin-top:10px">Имя для таблицы рекордов:
    <input id="rec-name" maxlength="14" style="font:inherit;padding:4px 8px;border-radius:8px;border:1px solid #2b2b55;background:#0f0f28;color:#fff;width:160px"></p>
    <div id="rec-table"></div>`;
document.getElementById('over').insertBefore(overBox, document.getElementById('again'));
// Блок рекордов в главном меню
const menuBox = document.createElement('div');
menuBox.innerHTML = '<p class="hint" style="margin-top:10px">🏆 Рекорды</p><div id="rec-menu"></div>';
document.getElementById('menu').append(menuBox);

function showRecords() {
    const list = loadRecords();
    document.getElementById('rec-table').innerHTML = recordsTable(list, lastRecord && list.find(r => r.time === lastRecord.time));
    document.getElementById('rec-menu').innerHTML = recordsTable(list.slice(0, 3));   // в меню — тройка лидеров
}

// Конец забега — записываем результат
const gameOverNoRecords = gameOver;
gameOver = function () {
    gameOverNoRecords();
    lastRecord = { name: myName, heroes: players.map(p => p.emoji).join(''), floor: floorNum, score, time: Date.now() };
    const list = loadRecords();
    list.push(lastRecord);
    list.sort((a, b) => b.floor - a.floor || b.score - a.score);   // сначала по этажу, потом по очкам
    saveRecords(list.slice(0, 10));
    document.getElementById('rec-name').value = myName;
    showRecords();
};

// Поменяли имя — поправить последний рекорд
document.getElementById('rec-name').addEventListener('input', e => {
    myName = e.target.value.trim() || 'Игрок';
    localStorage.setItem('neon-name', myName);
    const list = loadRecords();
    const mine = lastRecord && list.find(r => r.time === lastRecord.time);
    if (mine) { mine.name = myName; saveRecords(list); }
    showRecords();
});

// Пока имя печатают, клавиши не должны управлять игрой (M, WASD, Пробел)
document.getElementById('rec-name').addEventListener('keydown', e => e.stopPropagation());

showRecords();
