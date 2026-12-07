// =============================================================
//  ВСТАВКА 7 (бонус). bosses.js — НОВЫЕ БОССЫ.
//  Теперь на каждом этаже случайный босс (не такой, как в прошлый раз).
//  Босс — это анкета (имя, эмодзи, цвет, жизни) + свой список атак.
//  Атаки пишутся точно так же, как во вставке 2: { name, phase, run(b) }.
//
//  Проверить в консоли:  nextBoss = 2   → потом войти в комнату босса
//  (0 — Королева, 1 — Кракен, 2 — Король-скелет, 3 — Дракон)
// =============================================================

const BOSSES = [
    // 0. Королева Роя — запоминаем её такой, какая она сейчас (с атаками из вставки 2)
    { ...BOSS, attacks: [...BOSS_ATTACKS] },

    // 1. 🐙 КРАКЕН — чернила и щупальца
    {
        name: 'Кракен', emoji: '🐙', color: '#00f0ff', r: 56, hp: 170, speed: 0.9, points: 600,
        attacks: [
            {
                name: 'Чернила', phase: 1,             // медленные огромные капли в игрока
                run(b) {
                    const a = angleTo(b, nearestPlayer(b));
                    for (let i = -1; i <= 1; i++) bossShoot(b, a + i * 0.35, 2.6, 15);
                },
            },
            {
                name: 'Щупальца', phase: 1,            // 8 струй, которые медленно поворачиваются
                run(b) {
                    b.task = { left: 60, step(b, t) {
                        if (t % 6 === 0) for (let i = 0; i < 8; i++) bossShoot(b, i * Math.PI / 4 + t * 0.02, 4, 6);
                    } };
                },
            },
            {
                name: 'Водоворот', phase: 2,           // три рукава спирали
                run(b) {
                    b.task = { left: 100, step(b, t) {
                        if (t % 5 === 0) for (let k = 0; k < 3; k++) bossShoot(b, t * 0.12 + k * 2.09, 3.2);
                    } };
                },
            },
            {
                name: 'Мальки', phase: 3,              // зовёт рой
                run(b) { for (let i = 0; i < 4; i++) spawnEnemy('1', b.x + rand(-70, 70), b.y + rand(-70, 70)); },
            },
        ],
    },

    // 2. 💀 КОРОЛЬ-СКЕЛЕТ — стены костей и телепорт
    {
        name: 'Король-скелет', emoji: '💀', color: '#b6ff3d', r: 50, hp: 150, speed: 1.2, points: 600,
        attacks: [
            {
                name: 'Кости', phase: 1,               // три быстрые кости в игрока
                run(b) {
                    const a = angleTo(b, nearestPlayer(b));
                    b.task = { left: 30, step(b, t) { if (t % 10 === 0) bossShoot(b, a, 6.5, 5); } };
                },
            },
            {
                name: 'Стена костей', phase: 1,        // стена пуль слева направо, в ней дыра — пролезай!
                run(b) {
                    const gap = randInt(1, ROWS - 3);  // в каком ряду дыра (высотой 2 клетки)
                    for (let row = 0; row < ROWS; row++) {
                        if (row === gap || row === gap + 1) continue;
                        enemyShoot(ROOM_X + 10, ROOM_Y + row * TILE + TILE / 2, 0, 3, 9, BOSS.color);
                    }
                    sound(120, 0.3, 'square', 0.05);
                },
            },
            {
                name: 'Поднять мёртвых', phase: 2,
                run(b) { for (let i = 0; i < 2; i++) spawnEnemy('3', b.x + rand(-80, 80), b.y + rand(-50, 50)); },
            },
            {
                name: 'Телепорт', phase: 3,            // исчезает и появляется рядом с игроком + кольцо
                run(b) {
                    const p = nearestPlayer(b);
                    explode(b.x, b.y, BOSS.color, 30);
                    const spots = [[0.2, 0.5], [0.8, 0.5], [0.5, 0.25], [0.5, 0.75]]
                        .map(([fx, fy]) => ({ x: ROOM_X + ROOM_W * fx, y: ROOM_Y + ROOM_H * fy }))
                        .filter(s => dist(s, p) > 170);
                    const s = pick(spots);
                    b.x = s.x; b.y = s.y;
                    explode(b.x, b.y, BOSS.color, 30);
                    ring(b, 14, 3.5);
                },
            },
        ],
    },

    // 3. 🐉 ДРАКОН — огненное дыхание и метеоры
    {
        name: 'Дракон', emoji: '🐉', color: '#ff7a1a', r: 58, hp: 190, speed: 1, points: 700,
        attacks: [
            {
                name: 'Огненное дыхание', phase: 1,    // конус огня в сторону игрока
                run(b) {
                    const target = nearestPlayer(b);
                    b.task = { left: 60, step(b, t) {
                        const a = angleTo(b, target);
                        if (t % 2 === 0) bossShoot(b, a + rand(-0.35, 0.35), rand(4, 6), 5);
                    } };
                },
            },
            {
                name: 'Метеоры', phase: 1,             // огромные шары падают сверху
                run(b) {
                    b.task = { left: 80, step(b, t) {
                        if (t % 16 === 0) enemyShoot(ROOM_X + rand(30, ROOM_W - 30), ROOM_Y + 8, Math.PI / 2, 3.5, 16, '#ffb020');
                    } };
                },
            },
            {
                name: 'Огненный круг', phase: 2,
                run(b) { ring(b, 24, 3.4); },
            },
            {
                name: 'Пике', phase: 3,                // разгон и таран, как Рывок у Королевы
                run(b) {
                    const target = nearestPlayer(b);
                    b.task = { left: 60, step(b, t) {
                        if (t < 30) { b.aim = angleTo(b, target); b.wobble = 5; }
                        else moveCircle(b, Math.cos(b.aim) * 12, Math.sin(b.aim) * 12);
                        if (t === 59) ring(b, 16, 4);
                    } };
                },
            },
        ],
    },
];

let bossIndex = -1;      // какой босс сейчас (-1 — ещё не было)
let nextBoss = null;     // можно задать из консоли, чтобы проверить нужного

// Сделать босса номер i «текущим»: движок везде читает BOSS и BOSS_ATTACKS
function useBoss(i) {
    bossIndex = i;
    const B = BOSSES[i];
    Object.assign(BOSS, { name: B.name, emoji: B.emoji, color: B.color, r: B.r, hp: B.hp, speed: B.speed, points: B.points });
    BOSS_ATTACKS.length = 0;                 // очистить список атак
    BOSS_ATTACKS.push(...B.attacks);         // и положить атаки нового босса
}

// Подменяем функцию появления босса: сначала выбираем, кто это будет
const spawnOneBoss = spawnBoss;
spawnBoss = function (x, y) {
    let i = nextBoss;
    if (i === null) {
        do { i = randInt(0, BOSSES.length - 1); } while (i === bossIndex && BOSSES.length > 1);
    }
    nextBoss = null;
    useBoss(i);
    return spawnOneBoss(x, y);
};

// Для игры по сети: клиенту надо знать, какой сейчас босс
MODS.push({
    save() { return { b: bossIndex }; },
    load(s) { if (s.b >= 0 && s.b !== bossIndex) useBoss(s.b); },
});
