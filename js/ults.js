// =============================================================
//  ВСТАВКА 1. ults.js — УЛЬТЫ И ОСОБЕННОСТИ ГЕРОЕВ.
//  У каждого героя есть:
//    • особенность — пассивная способность, работает всегда;
//    • ульта — мощный приём на Q. Полоска энергии под героем
//      копится от урона. Полная — жми Q. Игрок 2 жмёт сам.
//  Всё описано в таблице ULTS: имя героя → его ульта и особенность.
//  У Годжо и героев со стендами свои ульты уже есть — их не трогаем.
// =============================================================

const ULTS = {};

// ---------- Движок ульт ----------

// Каждый новый игрок получает полоску энергии и свою особенность
const createPlayerNoUlt = createPlayer;
createPlayer = function (index, hero) {
    const p = createPlayerNoUlt(index, hero);
    const u = ULTS[p.name];
    if (!u) return p;
    p.ultMeter = 0;
    addHook(p, 'onDealDamage', (p, n) => {                     // энергия от урона
        p.ultMeter = Math.min(100, p.ultMeter + n * (u.gain ?? 1) * (p.ultBoost || 1));
    });
    if (u.setup) u.setup(p);
    return p;
};

// На карточке выбора героя дописываем особенность и ульту
const showHeroPickNoUlt = showHeroPick;
showHeroPick = function () {
    for (const h of HEROES) {
        const u = ULTS[h.name];
        if (!u) continue;
        h.baseDesc = h.baseDesc || h.desc;                      // исходное описание храним отдельно
        h.desc = `${h.baseDesc}<br>✨ ${u.passive}<br>⚡ Q — ${u.icon} ${u.name}`;
    }
    showHeroPickNoUlt();
};

// Особенность может «перехватить» удар по герою (например, щит). Вернула false — удара нет
const hurtPlayerNoUlt = hurtPlayer;
hurtPlayer = function (p, amount = 1) {
    const u = ULTS[p.name];
    if (u && u.onHurt && !p.dead && !(p.invul > 0) && u.onHurt(p, amount) === false) return;
    hurtPlayerNoUlt(p, amount);
};

// Особенность может что-то делать при входе в комнату
const enterRoomNoUlt = enterRoom;
enterRoom = function (r, cameFrom) {
    enterRoomNoUlt(r, cameFrom);
    for (const p of players) { const u = ULTS[p.name]; if (u && u.onRoom) u.onRoom(p); }
};

// Помощник: живые враги в радиусе от точки
function enemiesNear(x, y, radius) {
    return enemies.filter(e => !e.dead && e.spawn <= 0 && dist(e, { x, y }) < radius + e.r);
}

// Каждый кадр: особенности, длинные ульты (ultTask), нажатие Q
MODS.push({
    update() {
        for (const p of players) {
            const u = ULTS[p.name];
            if (!u || p.dead) continue;
            if (u.update) u.update(p);                             // особенность
            if (p.ultTask) {                                       // ульта, которая длится несколько кадров
                const t = p.ultTask;
                t.step(p, t.time++);
                if (t.time >= t.length) { p.ultTask = null; if (t.end) t.end(p); }
            }
            const inp = p.input || {};
            const pressed = inp.ult1 && !p.ultPrev;                // нажал только что (а не держит)
            p.ultPrev = inp.ult1;
            const crowd = enemies.filter(e => !e.dead && e.spawn <= 0).length;
            const autoCast = inp.auto && p.ultMeter >= 100 && (crowd >= 3 || enemies.some(e => e.boss));
            if ((pressed || autoCast) && p.ultMeter >= 100 && !p.ultTask) {
                p.ultMeter = 0;
                banner(`${u.icon} ${u.name}!`, p.color);
                sound(330, 0.3, 'square', 0.06); sound(660, 0.4, 'square', 0.05);
                u.run(p);
            } else if (pressed) {
                floatText(p.x, p.y - 34, `ульта ${Math.floor(p.ultMeter)}%`, '#8888b8');
            }
        }
    },
    draw() {
        for (const p of players) {
            const u = ULTS[p.name];
            if (!u || p.dead) continue;
            const m = p.ultMeter || 0;
            ctx.fillStyle = '#1a1030'; ctx.fillRect(p.x - 22, p.y + 22, 44, 5);
            ctx.fillStyle = m >= 100 ? '#ffffff' : p.color;
            ctx.fillRect(p.x - 22, p.y + 22, 44 * m / 100, 5);
            if (m >= 100) glowText('Q', p.x, p.y + 37, 12, '#ffffff');
        }
    },
});

// =============================================================
//  УЛЬТЫ И ОСОБЕННОСТИ — ЧАСТЬ 1
// =============================================================

// ⚔️ МЕЧНИК
ULTS['Мечник'] = {
    icon: '🌀', name: 'Вихрь клинков', passive: 'Парирование: взмах сбивает вражеские пули',
    update(p) {                                                    // взмах случился в этом кадре?
        if (!p.slash || p.slash.life !== 10) return;
        const before = enemyBullets.length;
        enemyBullets = enemyBullets.filter(b => dist(b, p) > p.reach + 15);
        if (enemyBullets.length < before) floatText(p.x, p.y - 34, 'Парирование!', '#ff9f1c');
    },
    run(p) {                                                       // 3 секунды крутится и рубит всех вокруг
        p.ultTask = { time: 0, length: 180, step(p, t) {
            p.invul = Math.max(p.invul, 2);
            if (t % 6) return;
            for (const e of enemiesNear(p.x, p.y, 130)) damageEnemy(e, p.damage * 1.5, p);
            if (t % 12 === 0) standFx.push({ type: 'ring', x: p.x, y: p.y, r: 30, max: 130, life: 18, color: p.color });
        } };
    },
};

// 🔮 МАГ
ULTS['Маг'] = {
    icon: '☄️', name: 'Метеоритный дождь', passive: 'Мана-щит: первый удар в каждой комнате поглощается',
    setup(p) { p.manaShield = true; },
    onRoom(p) { p.manaShield = true; },
    onHurt(p) {
        if (!p.manaShield) return;
        p.manaShield = false;
        p.invul = 60;
        floatText(p.x, p.y - 34, '🛡 ЩИТ', '#b14cff');
        standFx.push({ type: 'ring', x: p.x, y: p.y, r: 10, max: 60, life: 18, color: '#b14cff' });
        return false;                                              // удара не было
    },
    run(p) {                                                       // 2.5 секунды метеоры падают на врагов
        p.ultTask = { time: 0, length: 150, step(p, t) {
            if (t % 12) return;
            const targets = enemies.filter(e => !e.dead && e.spawn <= 0);
            const e = pick(targets);
            const x = e ? e.x : ROOM_X + rand(60, ROOM_W - 60), y = e ? e.y : ROOM_Y + rand(60, ROOM_H - 60);
            boom(x, y, 70, p.damage * 3, p, '#ff7a1a');
        } };
    },
};

// 🪖 ВОЕННЫЙ
ULTS['Военный'] = {
    icon: '✈️', name: 'Авиаудар', passive: 'Боевой дух: 4 секунды без ранений — стреляет на 40% быстрее',
    update(p) {
        p.calm = (p.calm || 0) + 1;
        if (p.calm > 240 && p.cooldown > 0) p.cooldown -= 0.4;     // пауза между выстрелами тает быстрее
    },
    onHurt(p) { p.calm = 0; },
    run(p) {                                                       // 8 взрывов по линии прицела
        const a = p.aim, x0 = p.x, y0 = p.y;
        p.ultTask = { time: 0, length: 48, step(p, t) {
            if (t % 6) return;
            const k = t / 6;
            boom(x0 + Math.cos(a) * (70 + k * 85), y0 + Math.sin(a) * (70 + k * 85), 75, 6, p, '#3dff8a');
        } };
    },
};

// 🗡️ МЕТАТЕЛЬ
ULTS['Метатель'] = {
    icon: '🌪️', name: 'Шквал клинков', passive: 'Ловкие руки: каждый 5-й бросок — двойной',
    update(p) {
        if (!justAttacked(p)) return;
        p.throws = (p.throws || 0) + 1;
        if (p.throws % 5) return;
        for (let i = 0; i < p.shots; i++) shootBullet(p, p.x, p.y, p.aim + 0.12 + (i - (p.shots - 1) / 2) * p.spread);
    },
    run(p) {                                                       // три кольца по 24 ножа
        p.ultTask = { time: 0, length: 60, step(p, t) {
            if (t % 20) return;
            for (let i = 0; i < 24; i++) shootBullet(p, p.x, p.y, i * Math.PI / 12 + t * 0.05);
            sound(700, 0.1, 'square', 0.04);
        } };
    },
};

// 🔥 ОГНЕМЁТЧИК
ULTS['Огнемётчик'] = {
    icon: '🌋', name: 'Напалм', passive: 'Жар: его урон по горящим врагам +50%',
    setup(p) {
        addHook(p, 'onDealDamage', (p, n, e) => {
            if (e && e.burn > 0 && !e.dead) hurtEnemyDirect(e, n * 0.5, p);
        });
    },
    run(p) {                                                       // всё вокруг горит долго и сильно
        for (const e of enemiesNear(p.x, p.y, 280)) {
            e.burn = p.burnTime * 3; e.burnDamage = p.burnDamage * 2; e.burnOwner = p;
            damageEnemy(e, 4, p);
        }
        standFx.push({ type: 'ring', x: p.x, y: p.y, r: 20, max: 280, life: 25, color: '#ff6a00' });
        explode(p.x, p.y, '#ff6a00', 60, 9);
        shake = 15;
    },
};

// =============================================================
//  ВСТАВКА 2. УЛЬТЫ И ОСОБЕННОСТИ — ЧАСТЬ 2
//  (вставляется в КОНЕЦ файла ults.js)
// =============================================================

// 🛡️ ТАНК
ULTS['Танк'] = {
    icon: '🦏', name: 'Таран', passive: 'Отдача: когда его бьют, враги рядом отлетают и получают урон',
    onHurt(p) {
        for (const e of enemiesNear(p.x, p.y, 150)) {
            const a = angleTo(p, e);
            if (!e.boss) moveCircle(e, Math.cos(a) * 60, Math.sin(a) * 60);
            damageEnemy(e, 2, p);
        }
        standFx.push({ type: 'ring', x: p.x, y: p.y, r: 20, max: 150, life: 16, color: '#7dff5e' });
    },
    run(p) {                                                       // разгон вперёд: неуязвим, сносит всех
        const a = p.aim, hit = [];
        p.ultTask = { time: 0, length: 26, step(p, t) {
            p.invul = Math.max(p.invul, 3);
            moveCircle(p, Math.cos(a) * 16, Math.sin(a) * 16);
            explode(p.x, p.y, '#7dff5e', 3, 2);
            for (const e of enemiesNear(p.x, p.y, p.r + 12)) {
                if (hit.includes(e)) continue;
                hit.push(e);
                damageEnemy(e, 10, p);
                if (!e.boss) moveCircle(e, Math.cos(a) * 50, Math.sin(a) * 50);
                shake = Math.max(shake, 8);
            }
        } };
    },
};

// 👥 ПРИЗЫВАТЕЛЬ
ULTS['Призыватель'] = {
    icon: '🫂', name: 'Легион', passive: 'Взрывные клоны: исчезая, клон взрывается',
    update(p) {
        for (const c of clones) {
            if (c.owner !== p || c.life > 1 || c.boomed) continue;   // клон доживает последний кадр
            c.boomed = true;
            boom(c.x, c.y, 60, 3, p, p.color);
        }
    },
    run(p) {                                                       // 6 клонов кольцом, живут вдвое дольше
        for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3;
            clones.push({ x: p.x + Math.cos(a) * 50, y: p.y + Math.sin(a) * 50, r: 12, owner: p, life: p.cloneLife * 2, cooldown: i * 4 });
        }
        standFx.push({ type: 'ring', x: p.x, y: p.y, r: 10, max: 80, life: 18, color: p.color });
    },
};

// 🧠 ГИПНОТИЗЁР
ULTS['Гипнотизёр'] = {
    icon: '🌀', name: 'Массовый гипноз', passive: 'Ментальная связь: каждый новый союзник +15% ульты',
    run(p) {                                                       // все обычные враги рядом переходят на нашу сторону
        let n = 0;
        for (const e of enemiesNear(p.x, p.y, 300)) {
            if (e.proxyOf) continue;
            if (e.boss) { e.stun = 150; continue; }                // босса — только оглушить
            hypnotize(e, p);
            e.dead = true;
            n++;
        }
        standFx.push({ type: 'ring', x: p.x, y: p.y, r: 20, max: 300, life: 25, color: '#ff00ff' });
        floatText(p.x, p.y - 40, `+${n} союзников`, '#ff00ff');
    },
};
// Особенность Гипнотизёра: обёртка hypnotize
const hypnotizeNoBond = hypnotize;
hypnotize = function (e, owner) {
    hypnotizeNoBond(e, owner);
    if (owner.name === 'Гипнотизёр') owner.ultMeter = Math.min(100, owner.ultMeter + 15);
};

// 🎲 АССАСИН
ULTS['Ассасин'] = {
    icon: '🌑', name: 'Тень', passive: 'Из тени: первый удар по каждому врагу +50% урона',
    setup(p) {
        addHook(p, 'onDealDamage', (p, n, e) => {
            if (!e || e.dead) return;
            if (!e.ambushed) { e.ambushed = true; hurtEnemyDirect(e, n * 0.5, p); }   // первый удар
            if (p.invisible) hurtEnemyDirect(e, n, p);                               // из невидимости — ×2
        });
    },
    run(p) {                                                       // 4 секунды невидим: враги его не видят
        p.invisible = true;
        explode(p.x, p.y, '#333355', 40, 6);
        p.ultTask = { time: 0, length: 240, step() {}, end(p) {
            p.invisible = false;
            explode(p.x, p.y, '#179ca5', 30, 6);
        } };
    },
};

// Невидимку рисуем «дымкой» — и у хоста, и у клиентов в онлайне
let invisibleView = [];
MODS.push({
    update() { invisibleView = players.filter(p => p.invisible && !p.dead).map(p => p.index); },
    draw() {
        for (const p of players) {
            if (!invisibleView.includes(p.index)) continue;
            ctx.globalAlpha = 0.75;
            glowCircle(p.x, p.y, p.r + 6, '#0b0b1a', 30);
            ctx.globalAlpha = 1;
            drawEmoji('🌑', p.x, p.y - 26, 14);
        }
    },
    save() { return invisibleView; },
    load(s) { invisibleView = s; },
});
