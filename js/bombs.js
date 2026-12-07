// =============================================================
//  ВСТАВКА 3. bombs.js — БОМБЫ (как в Isaac).
//  Игрок 1 — клавиша E, игрок 2 — Enter.
//  Бомба взрывается через секунду: ранит врагов и разносит камни.
// =============================================================
let bombs = [];
const BOMB_KEYS = ['KeyE', 'Enter'];

MODS.push({
    update() {
        // Ставим бомбу
        for (const p of livingPlayers()) {
            p.bombCd = (p.bombCd || 0) - 1;
            if (keys[BOMB_KEYS[p.index]] && p.bombCd <= 0) {
                bombs.push({ x: p.x, y: p.y, timer: 60 });
                p.bombCd = 90;                       // полторы секунды до следующей
                sound(300, 0.1, 'square', 0.04);
            }
        }
        // Тикаем и взрываем
        for (const b of bombs) {
            b.timer--;
            if (b.timer === 0) boom(b);
        }
        bombs = bombs.filter(b => b.timer > 0);
    },
    draw() {
        for (const b of bombs) {
            const blink = b.timer < 20 && b.timer % 6 < 3;     // мигает перед взрывом
            glowCircle(b.x, b.y, 13, blink ? '#ffffff' : '#ff3b3b');
            drawEmoji('💣', b.x, b.y, 20);
        }
    },
    // Для игры по сети: клиенты тоже видят бомбы
    save() { return bombs.map(b => [Math.round(b.x), Math.round(b.y), b.timer]); },
    load(list) { bombs = list.map(([x, y, timer]) => ({ x, y, timer })); },
});

function boom(b) {
    const R = 100;                                   // радиус взрыва
    explode(b.x, b.y, '#ffae00', 60, 9);
    shake = 20;
    sound(60, 0.6, 'sawtooth', 0.1);
    for (const e of enemies) {
        if (dist(e, b) < R + e.r) damageEnemy(e, 6, null);
    }
    // Разносим камни рядом: меняем '#' на '.' в карте комнаты
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const cx = ROOM_X + c * TILE + TILE / 2, cy = ROOM_Y + r * TILE + TILE / 2;
            if (rockAt(c, r) && Math.hypot(cx - b.x, cy - b.y) < R + 20) {
                room.layout[r] = room.layout[r].slice(0, c) + '.' + room.layout[r].slice(c + 1);
                explode(cx, cy, floorColor(), 20);
            }
        }
    }
}
