// =============================================================
//  boss.js — БОСС «Королева Роя» и его атаки.
//
//  У босса 3 фазы: больше 66% жизни, от 66% до 33%, меньше 33%.
//  Каждые несколько секунд он выбирает случайную атаку из
//  BOSS_ATTACKS, у которой phase не больше текущей фазы.
//
//  Добавить атаку = дописать объект { name, phase, run(b) { … } }.
//  Инструменты для атак:
//    bossShoot(b, угол, скорость, размер)  — выстрел
//    ring(b, сколько, скорость)            — кольцо пуль во все стороны
//    nearestPlayer(b)                      — ближайший живой игрок
//    angleTo(b, цель)                      — угол на цель
//    spawnEnemy('2', x, y)                 — призвать врага
//    b.task = { left: кадров, step(b, t) { … } }  — растянуть атаку во времени
// =============================================================

const BOSS = {
    name: 'Королева Роя', emoji: '👑', color: '#ff2e88',
    r: 54, hp: 160, speed: 1.1, points: 500,
};

const BOSS_ATTACKS = [
    {
        name: 'Кольцо', phase: 1,
        run(b) { ring(b, 16, 3.2); },
    },
    {
        name: 'Веер', phase: 1,
        run(b) {
            const a = angleTo(b, nearestPlayer(b));
            for (let i = -2; i <= 2; i++) bossShoot(b, a + i * 0.18, 4.5);
        },
    },
    {
        name: 'Спираль', phase: 2,
        run(b) {
            b.task = {
                left: 90,                              // полторы секунды
                step(b, t) {
                    if (t % 4 === 0) {
                        bossShoot(b, t * 0.21, 3.5);
                        bossShoot(b, t * 0.21 + Math.PI, 3.5);
                    }
                },
            };
        },
    },
    {
        name: 'Призыв роя', phase: 2,
        run(b) {
            for (let i = 0; i < 3; i++) spawnEnemy('2', b.x + rand(-60, 60), b.y + rand(-60, 60));
            sound(200, 0.4, 'sawtooth', 0.06);
        },
    },
    {
        name: 'Рывок', phase: 3,
        run(b) {
            const target = nearestPlayer(b);
            b.task = {
                left: 70,
                step(b, t) {
                    if (t < 40) {                          // прицеливается и дрожит
                        b.aim = angleTo(b, target);
                        b.wobble = 4;
                    } else {                               // летит!
                        moveCircle(b, Math.cos(b.aim) * 10, Math.sin(b.aim) * 10);
                        if (t === 69) ring(b, 10, 3);      // и бахает кольцом в конце
                    }
                },
            };
        },
    },
    {
        name: 'Двойное кольцо', phase: 3,
        run(b) {
            ring(b, 20, 3);
            b.task = { left: 25, step(b, t) { if (t === 24) ring(b, 20, 4.5, Math.PI / 20); } };
        },
    },
];

// =============================================================
//  Ниже — как босс устроен. Менять не обязательно.
// =============================================================
function spawnBoss(x, y) {
    const hp = Math.round(BOSS.hp * floorHpScale() * (players.length > 1 ? 1.5 : 1));
    const b = { ...BOSS, x, y, hp, maxHp: hp, boss: true, flash: 0, burn: 0, spawn: 60,
                cooldown: 120, task: null, taskTime: 0, phase: 1 };
    enemies.push(b);
    return b;
}

function updateBoss(b) {
    const ratio = b.hp / b.maxHp;
    const phase = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (phase > b.phase) {                       // новая фаза — эффектно сообщаем
        b.phase = phase;
        banner(`ФАЗА ${phase}!`, BOSS.color);
        explode(b.x, b.y, BOSS.color, 40, 8);
        shake = 15;
    }

    if (b.task) {                                // идёт растянутая атака
        b.task.step(b, b.taskTime);
        b.taskTime++;
        if (b.taskTime >= b.task.left) { b.task = null; b.taskTime = 0; }
        return;
    }

    // Медленно плывёт к игрокам
    moveToward(b, nearestPlayer(b), b.speed * (0.8 + phase * 0.2));

    b.cooldown--;
    if (b.cooldown <= 0) {
        const options = BOSS_ATTACKS.filter(a => a.phase <= b.phase);
        const attack = pick(options);
        b.lastAttack = attack.name;
        attack.run(b);
        b.cooldown = [0, 110, 85, 65][b.phase];
    }
}

function bossShoot(b, angle, speed, size = 7) {
    enemyShoot(b.x, b.y, angle, speed, size, BOSS.color);
}

function ring(b, count, speed, offset = 0) {
    for (let i = 0; i < count; i++) bossShoot(b, offset + (i / count) * Math.PI * 2, speed);
    sound(160, 0.25, 'sawtooth', 0.05);
}

function drawBossBar(b) {
    const w = 560, x = (W - w) / 2, y = H - 38;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 4, y - 4, w + 8, 22);
    ctx.fillStyle = '#2a0a1a';
    ctx.fillRect(x, y, w, 14);
    ctx.shadowColor = BOSS.color; ctx.shadowBlur = 15;
    ctx.fillStyle = BOSS.color;
    ctx.fillRect(x, y, w * Math.max(0, b.hp / b.maxHp), 14);
    ctx.shadowBlur = 0;
    glowText(`${BOSS.emoji} ${BOSS.name}`, W / 2, y - 14, 18, '#ffffff');
}

// =============================================================
//  ВСТАВКА 2. НОВЫЕ АТАКИ КОРОЛЕВЫ: «Крест» и «Пулевой дождь»
// =============================================================
BOSS_ATTACKS.push(
    {
        name: 'Крест', phase: 1,                   // доступна с первой фазы
        run(b) {
            for (let i = 0; i < 4; i++) {
                bossShoot(b, i * Math.PI / 2, 5);                  // крест: вправо, вниз, влево, вверх
                bossShoot(b, i * Math.PI / 2 + Math.PI / 4, 3);    // и медленнее — по диагоналям
            }
        },
    },
    {
        name: 'Пулевой дождь', phase: 2,           // только со второй фазы
        run(b) {
            b.task = {                             // атака растянута на 90 кадров (1.5 сек)
                left: 90,
                step(b, t) {                       // t — номер кадра от начала атаки
                    if (t % 5 === 0) {             // каждый 5-й кадр — капля с потолка
                        enemyShoot(ROOM_X + Math.random() * ROOM_W, ROOM_Y + 8, Math.PI / 2, 4, 6, '#ffe600');
                    }
                },
            };
        },
    },
);
