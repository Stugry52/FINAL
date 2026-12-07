// =============================================================
//  ВСТАВКА 4. gojo.js — ГОДЖО САТОРУ. Самый сильный (и нечестный) герой.
//  Пример того, как дать герою СВОИ способности: у объекта героя
//  есть функции-«крючки», которые игра вызывает сама:
//     onAttack(p)        — вместо обычного выстрела
//     onUpdate(p)        — каждый кадр (особые кнопки в p.input)
//     onDealDamage(p, n) — когда герой ранил врага
//  А эффекты (дыры, лучи, территория) живут в моде MODS.
//
//  Управление (игрок 1):
//    ЛКМ    — Синий: чёрная дыра затягивает и перемалывает врагов
//    ПКМ    — Красный: взрыв отталкивания (раз в 3 секунды)
//    Q      — Полый фиолетовый: стирает всё на пути, даже камни (50% энергии)
//    Пробел — Расширение территории: комната замирает на 6 секунд (100% энергии)
//  Пассивка «Бесконечность»: пули останавливаются, враги отталкиваются.
//  Игрок 2 и геймпад: способности срабатывают сами / LB, Y, X.
// =============================================================

const GOJO_COLOR = '#5ab4ff';
let gojoHoles = [];      // Синий: летит → становится дырой
let gojoReds = [];       // Красный: расходящиеся кольца (только картинка)
let gojoPurples = [];    // Полый фиолетовый
let gojoDomain = 0;      // сколько кадров ещё длится Расширение территории

HEROES.push({
    name: 'Годжо Сатору', emoji: '🕶️', color: GOJO_COLOR, author: 'класс (по аниме)',
    desc: 'Бесконечность. ЛКМ — Синий, ПКМ — Красный, Q — Полый фиолетовый, Пробел — Расширение территории',
    hp: 6, speed: 4.6, damage: 2, fireRate: 20,
    gojo: true,
    infinity: 80,           // радиус Бесконечности
    ultGain: 1.5,           // сколько энергии за 1 урон

    onAttack(p) { castBlue(p); },

    onUpdate(p) {
        p.ultMeter = p.ultMeter || 0;
        p.redCd = Math.max(0, (p.redCd || 0) - 1);
        infinity(p);
        const inp = p.input || {};
        const last = p.lastInput || {};
        const pressed = k => inp[k] && !last[k];         // нажали именно сейчас
        p.lastInput = { ...inp };

        if (inp.auto) return gojoAuto(p);
        if (pressed('alt') && p.redCd <= 0) castRed(p);
        if (pressed('ult1') && p.ultMeter >= 50) castPurple(p);
        if (pressed('ult2') && p.ultMeter >= 100 && gojoDomain <= 0) castDomain(p);
    },

    onDealDamage(p, amount) {
        p.ultMeter = Math.min(100, (p.ultMeter || 0) + amount * p.ultGain);
    },
});

// Предметы только для Годжо
UPGRADES.push(
    { icon: '👁', name: 'Шесть глаз', desc: 'Энергия для ульт копится в 1.5 раза быстрее',
      apply: p => p.ultGain *= 1.5, req: p => p.gojo },
    { icon: '♾', name: 'Безграничность', desc: 'Бесконечность шире на 40%',
      apply: p => p.infinity *= 1.4, req: p => p.gojo },
);

// ---------- Пассивка: Бесконечность ----------
function infinity(p) {
    if (p.dead) return;
    // Пули врагов замирают и рассыпаются
    for (const b of enemyBullets) {
        if (dist(b, p) < p.infinity) {
            b.dead = true;
            particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 20, size: 3, color: GOJO_COLOR });
        }
    }
    enemyBullets = enemyBullets.filter(b => !b.dead);
    // Обычных врагов отталкивает (босса — нет)
    for (const e of enemies) {
        if (e.boss || e.dead || e.spawn > 0) continue;
        const d = dist(e, p);
        if (d < p.r + e.r + 26) {
            const a = angleTo(p, e);
            moveCircle(e, Math.cos(a) * 4, Math.sin(a) * 4);
        }
    }
}

// ---------- ЛКМ: Синий ----------
function castBlue(p) {
    gojoHoles.push({ x: p.x, y: p.y, vx: Math.cos(p.aim) * 9, vy: Math.sin(p.aim) * 9,
                     fly: 32, life: 75, owner: p });
    sound(520, 0.12, 'sine', 0.05);
}

// ---------- ПКМ: Красный ----------
function castRed(p) {
    p.redCd = 180;
    gojoReds.push({ x: p.x, y: p.y, r: 20, life: 25 });
    shake = Math.max(shake, 12);
    sound(110, 0.35, 'sawtooth', 0.08);
    for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (dist(e, p) < 230 + e.r) {
            damageEnemy(e, 6, p);
            if (!e.boss) {
                const a = angleTo(p, e);
                for (let i = 0; i < 12; i++) moveCircle(e, Math.cos(a) * 10, Math.sin(a) * 10);
            }
        }
    }
    enemyBullets = enemyBullets.filter(b => dist(b, p) > 230);
}

// ---------- Q: Полый фиолетовый ----------
function castPurple(p) {
    p.ultMeter -= 50;
    gojoPurples.push({ x: p.x, y: p.y, vx: Math.cos(p.aim) * 7, vy: Math.sin(p.aim) * 7, r: 42, hit: [], owner: p });
    banner('ПОЛЫЙ ФИОЛЕТОВЫЙ', '#c45cff');
    shake = 18;
    sound(80, 0.8, 'sawtooth', 0.1); sound(400, 0.6, 'sine', 0.06);
}

// ---------- Пробел: Расширение территории ----------
function castDomain(p) {
    p.ultMeter = 0;
    gojoDomain = 360;                     // 6 секунд
    gojoDomainOwner = p;
    banner('РАСШИРЕНИЕ ТЕРРИТОРИИ', '#9d7bff');
    enemyBullets = [];
    sound(60, 1.5, 'sine', 0.1); sound(240, 1.2, 'triangle', 0.06);
}
let gojoDomainOwner = null;

// ---------- Игрок 2 (автоприцел): способности сами ----------
function gojoAuto(p) {
    const near = enemies.filter(e => !e.dead && e.spawn <= 0 && dist(e, p) < 200).length;
    const boss = enemies.some(e => e.boss && e.spawn <= 0);
    if (p.redCd <= 0 && near >= 3) castRed(p);
    if (p.ultMeter >= 100 && gojoDomain <= 0 && (boss || enemies.length >= 5)) castDomain(p);
    else if (p.ultMeter >= 50 && p.ultMeter < 100 && nearestEnemy(p)) {
        p.aim = angleTo(p, nearestEnemy(p));
        castPurple(p);
    }
}

// =============================================================
//  Мод: обновление и рисование эффектов
// =============================================================
MODS.push({
    update() {
        // Синий
        for (const h of gojoHoles) {
            if (h.fly > 0) {
                h.fly--;
                h.x += h.vx; h.y += h.vy;
                const touched = enemies.some(e => !e.dead && e.spawn <= 0 && dist(e, h) < e.r + 8);
                if (touched || bulletBlocked(h)) { h.fly = 0; h.x -= h.vx; h.y -= h.vy; }
                continue;
            }
            h.life--;
            for (const e of enemies) {
                if (e.dead || e.spawn > 0) continue;
                const d = dist(e, h);
                if (d < 170 && !e.boss && d > 4) {
                    const a = angleTo(e, h);
                    moveCircle(e, Math.cos(a) * Math.min(4, d / 8), Math.sin(a) * Math.min(4, d / 8));
                }
                if (d < 55 + e.r && h.life % 10 === 0) damageEnemy(e, h.owner.damage, h.owner);
            }
            if (frame % 2 === 0) {
                const a = Math.random() * Math.PI * 2;
                particles.push({ x: h.x + Math.cos(a) * 90, y: h.y + Math.sin(a) * 90,
                                 vx: -Math.cos(a) * 5, vy: -Math.sin(a) * 5, life: 16, size: 2.5, color: GOJO_COLOR });
            }
        }
        gojoHoles = gojoHoles.filter(h => h.fly > 0 || h.life > 0);

        // Красный (картинка)
        for (const r of gojoReds) { r.r += 10; r.life--; }
        gojoReds = gojoReds.filter(r => r.life > 0);

        // Полый фиолетовый
        for (const pu of gojoPurples) {
            pu.x += pu.vx; pu.y += pu.vy;
            for (const e of enemies) {
                if (e.dead || e.spawn > 0 || pu.hit.includes(e)) continue;
                if (dist(e, pu) < pu.r + e.r) { pu.hit.push(e); damageEnemy(e, e.boss ? 25 : 40, pu.owner); }
            }
            enemyBullets = enemyBullets.filter(b => dist(b, pu) > pu.r);
            // Стирает камни на пути
            const c0 = Math.floor((pu.x - pu.r - ROOM_X) / TILE), c1 = Math.floor((pu.x + pu.r - ROOM_X) / TILE);
            const r0 = Math.floor((pu.y - pu.r - ROOM_Y) / TILE), r1 = Math.floor((pu.y + pu.r - ROOM_Y) / TILE);
            for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
                if (rockAt(c, r)) {
                    room.layout[r] = room.layout[r].slice(0, c) + '.' + room.layout[r].slice(c + 1);
                    explode(ROOM_X + c * TILE + TILE / 2, ROOM_Y + r * TILE + TILE / 2, '#c45cff', 25);
                }
            }
            for (let i = 0; i < 3; i++) particles.push({ x: pu.x + rand(-20, 20), y: pu.y + rand(-20, 20),
                vx: -pu.vx * 0.3 + rand(-1, 1), vy: -pu.vy * 0.3 + rand(-1, 1), life: 25, size: 4, color: Math.random() < 0.5 ? '#c45cff' : '#ff4fd8' });
            pu.gone = pu.x < ROOM_X - 80 || pu.x > ROOM_X + ROOM_W + 80 || pu.y < ROOM_Y - 80 || pu.y > ROOM_Y + ROOM_H + 80;
        }
        gojoPurples = gojoPurples.filter(pu => !pu.gone);

        // Расширение территории: враги замерли, получают урон
        if (gojoDomain > 0) {
            gojoDomain--;
            enemyBullets = [];
            for (const e of enemies) {
                e.stun = 2;
                if (gojoDomain % 30 === 0 && gojoDomainOwner) damageEnemy(e, e.boss ? 3 : 2, gojoDomainOwner);
            }
        }
    },

    draw() {
        // Территория: космос поверх комнаты (игроки рисуются сверху)
        if (gojoDomain > 0) {
            const a = Math.min(1, gojoDomain / 40, (360 - gojoDomain) / 20);
            ctx.globalAlpha = 0.78 * a;
            ctx.fillStyle = '#05010f';
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = a;
            for (let i = 0; i < 70; i++) {
                const x = (i * 137.5 + frame * 0.3) % W, y = (i * 89.3 + i * i * 3.1) % H;
                ctx.fillStyle = i % 3 ? '#ffffff' : '#9d7bff';
                ctx.fillRect(x, y, 2, 2);
            }
            ctx.strokeStyle = '#9d7bff'; ctx.lineWidth = 2; ctx.shadowColor = '#9d7bff'; ctx.shadowBlur = 20;
            ctx.beginPath(); ctx.arc(W / 2, H / 2, 260 + Math.sin(frame / 15) * 10, 0, Math.PI * 2); ctx.stroke();
            ctx.shadowBlur = 0;
            glowText('НЕОБЪЯТНАЯ БЕЗДНА', W / 2, ROOM_Y + 36, 26, '#c9b8ff');
            ctx.globalAlpha = 1;
            // Замершие враги видны сквозь бездну
            for (const e of enemies) glowCircle(e.x, e.y, e.r, '#6b5bd6', 8);
        }
        // Бесконечность вокруг Годжо
        for (const p of players) {
            if (!p.gojo || p.dead) continue;
            ctx.strokeStyle = GOJO_COLOR; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.35;
            ctx.setLineDash([6, 10]); ctx.lineDashOffset = -frame;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.infinity || 80, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]); ctx.globalAlpha = 1;
            // Шкала энергии ульт
            const m = p.ultMeter || 0;
            ctx.fillStyle = '#1a1030'; ctx.fillRect(p.x - 22, p.y + 22, 44, 5);
            ctx.fillStyle = m >= 100 ? '#ffffff' : m >= 50 ? '#c45cff' : '#5a3a8a';
            ctx.fillRect(p.x - 22, p.y + 22, 44 * m / 100, 5);
            if (m >= 50) glowText(m >= 100 ? 'Q · ПРОБЕЛ' : 'Q', p.x, p.y + 36, 11, m >= 100 ? '#ffffff' : '#c45cff');
        }
        // Синий
        for (const h of gojoHoles) {
            if (h.fly > 0) { glowCircle(h.x, h.y, 8, GOJO_COLOR); continue; }
            const pulse = 26 + Math.sin(frame / 4) * 4;
            glowCircle(h.x, h.y, pulse, GOJO_COLOR, 30);
            glowCircle(h.x, h.y, pulse * 0.6, '#02030a', 0);
            ctx.strokeStyle = GOJO_COLOR; ctx.globalAlpha = 0.15; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(h.x, h.y, 170, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        }
        // Красный
        for (const r of gojoReds) {
            ctx.globalAlpha = r.life / 25;
            ctx.strokeStyle = '#ff2b2b'; ctx.lineWidth = 8; ctx.shadowColor = '#ff2b2b'; ctx.shadowBlur = 25;
            ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
            ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        }
        // Полый фиолетовый
        for (const pu of gojoPurples) {
            glowCircle(pu.x, pu.y, pu.r, '#c45cff', 40);
            glowCircle(pu.x, pu.y, pu.r * 0.55, '#ffffff', 20);
        }
    },

    // Для игры по сети: что отправить клиентам и как это принять
    save() {
        return {
            h: gojoHoles.map(h => [Math.round(h.x), Math.round(h.y), h.fly, h.life]),
            r: gojoReds.map(r => [Math.round(r.x), Math.round(r.y), r.r, r.life]),
            p: gojoPurples.map(p => [Math.round(p.x), Math.round(p.y), p.r]),
            d: gojoDomain,
        };
    },
    load(s) {
        gojoHoles = s.h.map(([x, y, fly, life]) => ({ x, y, fly, life }));
        gojoReds = s.r.map(([x, y, r, life]) => ({ x, y, r, life }));
        gojoPurples = s.p.map(([x, y, r]) => ({ x, y, r }));
        gojoDomain = s.d;
    },
});
