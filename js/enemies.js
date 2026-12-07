// =============================================================
//  enemies.js — ВРАГИ. Можно добавлять своих!
//
//  Ключ ('1', '2', …) — символ, которым враг рисуется на карте
//  комнаты в rooms.js. Поведение (behavior) — название функции
//  из BEHAVIORS ниже: как враг двигается и атакует.
// =============================================================

const ENEMY_TYPES = {
    '1': { name: 'Рой',     r: 16, speed: 1.6, hp: 3, color: '#ff2e88', points: 10, behavior: 'chase' },
    '2': { name: 'Бегун',   r: 10, speed: 3.0, hp: 1, color: '#ffe600', points: 15, behavior: 'chase' },
    '3': { name: 'Громила', r: 27, speed: 0.9, hp: 12, color: '#b14cff', points: 40, behavior: 'chase' },
    '4': { name: 'Стрелок', r: 14, speed: 1.1, hp: 3, color: '#00e5ff', points: 25, behavior: 'shooter',
           keepDist: 240, fireRate: 90, bulletSpeed: 4.5 },          // автор идеи — ученик (архив)
    '5': { name: 'Снайпер', r: 18, speed: 0.8, hp: 5, color: '#ff5c00', points: 40, behavior: 'shooter',
           keepDist: 360, fireRate: 150, bulletSpeed: 7.5 },         // автор идеи — ученик (архив)
    '6': { name: 'Прыгун',  r: 14, speed: 1.0, hp: 4, color: '#ff7b00', points: 20, behavior: 'dash' },
};

// =============================================================
//  ПОВЕДЕНИЯ. e — враг, target — ближайший живой игрок.
//  Каждая функция вызывается 60 раз в секунду.
// =============================================================
const BEHAVIORS = {
    // Летит прямо на игрока
    chase(e, target) {
        moveToward(e, target, e.speed);
    },

    // Держит дистанцию и стреляет
    shooter(e, target) {
        const d = dist(e, target);
        if (d > e.keepDist + 40) moveToward(e, target, e.speed);
        else if (d < e.keepDist - 40) moveToward(e, target, -e.speed);
        e.timer = (e.timer ?? e.fireRate) - 1;
        if (e.timer <= 0) {
            enemyShoot(e.x, e.y, angleTo(e, target), e.bulletSpeed, 5, e.color);
            e.timer = e.fireRate;
        }
    },

    // Стоит, дрожит (предупреждает) — и резко прыгает на игрока
    dash(e, target) {
        e.timer = (e.timer ?? 60) - 1;
        if (e.dashing > 0) {
            e.dashing--;
            moveCircle(e, Math.cos(e.dashAngle) * 9, Math.sin(e.dashAngle) * 9);
        } else if (e.timer <= 0) {
            e.dashAngle = angleTo(e, target);
            e.dashing = 18;
            e.timer = 80;
        } else if (e.timer < 25) {
            e.wobble = 3;                       // дрожит перед прыжком
        } else {
            moveToward(e, target, e.speed * 0.5);
        }
    },
};

// ---------- Помощники для поведений ----------
function moveToward(e, target, speed) {
    const a = angleTo(e, target);
    moveCircle(e, Math.cos(a) * speed, Math.sin(a) * speed);
}

let enemyBullets = [];
function enemyShoot(x, y, angle, speed, size = 5, color = '#ff5c00') {
    enemyBullets.push({ x, y, r: size, color, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
    sound(420, 0.06, 'square', 0.02);
}

// Создать врага по символу ('1', '2', …) в точке x, y
function spawnEnemy(char, x, y) {
    const type = ENEMY_TYPES[char];
    if (!type) return null;
    const hp = Math.ceil(type.hp * floorHpScale());
    const e = { ...type, char, x, y, hp, maxHp: hp, flash: 0, burn: 0, spawn: 30 };   // char — тип (для картинки)
    enemies.push(e);
    return e;
}

// =============================================================
//  ВСТАВКА 1. НОВЫЕ ВРАГИ: Зигзаг и Призрак
// =============================================================

// Данные врагов. Ключ '7' и '8' — символы, которыми враги рисуются на карте комнаты
ENEMY_TYPES['7'] = { name: 'Зигзаг', r: 13, speed: 2.2, hp: 2, color: '#00ffaa', points: 20, behavior: 'zigzag' };
ENEMY_TYPES['8'] = { name: 'Призрак', r: 15, speed: 1.3, hp: 3, color: '#c8c8ff', points: 25, behavior: 'ghost' };

// Зигзаг: летит к игроку, но виляет змейкой
BEHAVIORS.zigzag = function (e, target) {
    e.t = (e.t || 0) + 1;                                   // свой счётчик кадров
    const a = angleTo(e, target) + Math.sin(e.t / 10) * 1.2; // угол «качается» влево-вправо
    moveCircle(e, Math.cos(a) * e.speed, Math.sin(a) * e.speed);
};

// Призрак: летит прямо сквозь камни
BEHAVIORS.ghost = function (e, target) {
    const a = angleTo(e, target);
    e.x += Math.cos(a) * e.speed;                            // без moveCircle — камни не мешают
    e.y += Math.sin(a) * e.speed;
};
// =============================================================
//  ВСТАВКА 1. НОВЫЕ ВРАГИ: Слизень, Камикадзе, Лекарь, Турель
// =============================================================

ENEMY_TYPES['a'] = { name: 'Слизень',   r: 24, speed: 1.2, hp: 6,  color: '#7dff5e', points: 30, behavior: 'chase',
                     onDeath: slimeSplit };                    // при смерти делится!
ENEMY_TYPES['b'] = { name: 'Камикадзе', r: 13, speed: 2.7, hp: 2,  color: '#ff3b3b', points: 25, behavior: 'kamikaze' };
ENEMY_TYPES['c'] = { name: 'Лекарь',    r: 15, speed: 1.1, hp: 4,  color: '#3dffb0', points: 40, behavior: 'healer' };
ENEMY_TYPES['d'] = { name: 'Турель',    r: 20, speed: 0,   hp: 10, color: '#ffd23f', points: 35, behavior: 'turret' };

// Слизень: умирая, распадается на двух слизней поменьше (а те — ещё на двух)
function slimeSplit(e) {
    if (e.r < 14) return;                                   // совсем мелкие уже не делятся
    for (let i = 0; i < 2; i++) {
        const kid = spawnEnemy('a', e.x + (i ? 15 : -15), e.y);
        kid.r = Math.round(e.r * 0.65);                     // меньше родителя
        kid.hp = kid.maxHp = Math.ceil(e.maxHp / 2);        // и слабее
        kid.speed = e.speed * 1.3;                          // но шустрее
        kid.spawn = 5;                                      // появляется почти сразу
    }
}

// Камикадзе: несётся к игроку, вблизи замирает, мигает — и взрывается
BEHAVIORS.kamikaze = function (e, target) {
    if (e.fuse === undefined) {                             // фитиль ещё не горит
        moveToward(e, target, e.speed);
        if (dist(e, target) < 80) e.fuse = 40;              // подбежал — поджигаем (40 кадров)
        return;
    }
    e.fuse--;
    e.wobble = 4;                                           // дрожит, предупреждает
    e.color = e.fuse % 8 < 4 ? '#ffffff' : '#ff3b3b';       // и мигает
    if (e.fuse <= 0) {
        for (let i = 0; i < 10; i++) enemyShoot(e.x, e.y, i * Math.PI / 5, 4, 6, '#ff3b3b');
        for (const p of livingPlayers()) if (dist(p, e) < 90) hurtPlayer(p);
        explode(e.x, e.y, '#ff3b3b', 40, 8);
        shake = 12;
        e.hp = 0;
        killEnemy(e, null);                                 // сам себя подорвал
    }
};

// Лекарь: держится подальше и лечит самого раненого союзника
BEHAVIORS.healer = function (e, target) {
    const d = dist(e, target);
    if (d < 260) moveToward(e, target, -e.speed);           // убегает от игрока
    e.timer = (e.timer ?? 90) - 1;
    if (e.timer > 0) return;
    e.timer = 120;                                          // лечит раз в 2 секунды
    let patient = null;
    for (const o of enemies) {
        if (o === e || o.dead || o.hp >= o.maxHp || dist(o, e) > 260) continue;
        if (!patient || o.hp / o.maxHp < patient.hp / patient.maxHp) patient = o;
    }
    if (!patient) return;
    patient.hp = Math.min(patient.maxHp, patient.hp + Math.ceil(patient.maxHp * 0.3));
    for (let k = 0; k <= 8; k++) {                          // зелёный лучик лечения
        const x = e.x + (patient.x - e.x) * k / 8, y = e.y + (patient.y - e.y) * k / 8;
        explode(x, y, '#3dffb0', 2, 1);
    }
    sound(900, 0.1, 'sine', 0.03);
};

// Турель: стоит на месте и стреляет крестом, каждый раз повернувшись на 45°
BEHAVIORS.turret = function (e, target) {
    e.timer = (e.timer ?? 60) - 1;
    if (e.timer > 0) return;
    e.timer = 55;
    e.turn = (e.turn || 0) + Math.PI / 4;
    for (let i = 0; i < 4; i++) enemyShoot(e.x, e.y, e.turn + i * Math.PI / 2, 3.6, 6, '#ffd23f');
};
