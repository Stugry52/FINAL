// =============================================================
//  ВСТАВКА 6 (бонус). stands.js — ГЕРОИ СО СТЕНДАМИ (по «ДжоДжо»).
//  Стенд — дух-боец, который парит за спиной героя и дерётся за него.
//  Устроено как Годжо: крючки onAttack / onUpdate / onDealDamage
//  у героя + один мод MODS для эффектов и картинки.
//
//  Управление (игрок 1):  ЛКМ — атака · ПКМ — приём · Q — ульта (50%) · Пробел — ульта (100%)
//  Энергия (полоска под героем) копится от урона. Игрок 2 — всё само.
//
//  ⭐ Джотаро  — Star Platinum: ОРА-раш, Звёздный палец, ОРА-финишер, ОСТАНОВКА ВРЕМЕНИ
//  🕐 Дио      — The World: ножи веером, МУДА-раш, ДОРОЖНЫЙ КАТОК, ОСТАНОВКА ВРЕМЕНИ (ножи замирают!)
//  🐞 Джорно   — Gold Experience: МУДА-раш, пули → бабочки, дать жизнь, РЕКВИЕМ
//  👑 Кира     — Killer Queen: касание-бомба, «Клик» — взрыв, Sheer Heart Attack, УКУС ПЫЛИ
// =============================================================

let timeStop = 0;            // сколько кадров ещё стоит время (0 — идёт)
let timeStopOwner = null;
let standFx = [];            // лучи, катки, вспышки — всё, что рисует мод
let kqMarks = [];            // заминированные Кирой враги и точки на полу
let sheerHearts = [];        // самонаводящиеся танчики Киры
let standView = [];          // где сейчас стенды (для картинки и сети)

// ---------- Общие приёмы стендов ----------

// Раш: стенд вылетает к врагу перед героем и молотит кулаками
function standRush(p, damage, radius = 60) {
    let cx = p.x + Math.cos(p.aim) * 55, cy = p.y + Math.sin(p.aim) * 55;
    const t = nearestEnemy(p);
    if (t && dist(p, t) < 170 && angleDiff(angleTo(p, t), p.aim) < 0.7) { cx = t.x; cy = t.y; }
    p.rushAt = { x: cx, y: cy, life: 10 };
    for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (dist(e, { x: cx, y: cy }) < radius + e.r) damageEnemy(e, damage * (p.standPower || 1), p);
    }
    // кулаки стенда отбивают вражеские пули
    enemyBullets = enemyBullets.filter(b => dist(b, { x: cx, y: cy }) > radius);
    if (frame % 3 === 0) sound(rand(180, 260), 0.04, 'square', 0.025);
}

// Остановка времени: враги и их пули замирают
function stopTime(p, frames) {
    p.ultMeter = 0;
    timeStop = frames;
    timeStopOwner = p;
    standFx.push({ type: 'sphere', x: p.x, y: p.y, life: 40 });
    banner('ZA WARUDO!', '#ffe600');
    shake = 15;
    sound(900, 0.25, 'sine', 0.06); sound(300, 0.9, 'sine', 0.07); sound(60, 1.4, 'triangle', 0.08);
}

// Луч от героя: ранит всех на линии
function standBeam(p, length, damage, color) {
    const x2 = p.x + Math.cos(p.aim) * length, y2 = p.y + Math.sin(p.aim) * length;
    for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (distToSegment(e, p, { x: x2, y: y2 }) < e.r + 12) damageEnemy(e, damage, p);
    }
    standFx.push({ type: 'beam', x: p.x, y: p.y, x2, y2, life: 12, color });
    sound(700, 0.12, 'sawtooth', 0.05);
}

function distToSegment(o, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((o.x - a.x) * dx + (o.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(o.x - (a.x + dx * t), o.y - (a.y + dy * t));
}

function boom(x, y, radius, damage, owner, color) {
    for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (dist(e, { x, y }) < radius + e.r) damageEnemy(e, e.boss ? Math.ceil(damage * 0.6) : damage, owner);
    }
    explode(x, y, color, 30, 7);
    standFx.push({ type: 'ring', x, y, r: 10, max: radius, life: 18, color });
    shake = Math.max(shake, 14);
    sound(90, 0.3, 'sawtooth', 0.08);
}

// Общий «скелет» onUpdate: кулдауны, энергия, кнопки, автоигра
function standUpdate(p, moves) {
    p.ultMeter = p.ultMeter || 0;
    p.altCd = Math.max(0, (p.altCd || 0) - 1);
    if (p.rushAt && --p.rushAt.life <= 0) p.rushAt = null;
    const inp = p.input || {}, last = p.lastInput || {};
    const pressed = k => inp[k] && !last[k];
    p.lastInput = { ...inp };

    if (inp.auto) {                                          // игрок 2: всё само
        const near = enemies.filter(e => !e.dead && e.spawn <= 0 && dist(e, p) < 220).length;
        const boss = enemies.some(e => e.boss && e.spawn <= 0);
        if (p.altCd <= 0 && near >= 2) moves.alt(p);
        if (p.ultMeter >= 100 && (boss || enemies.length >= 4)) moves.ult2(p);
        else if (p.ultMeter >= 50 && p.ultMeter < 100 && nearestEnemy(p)) { p.aim = angleTo(p, nearestEnemy(p)); moves.ult1(p); }
        return;
    }
    if ((moves.holdAlt ? inp.alt : pressed('alt')) && p.altCd <= 0) moves.alt(p);
    if (pressed('ult1') && p.ultMeter >= 50) moves.ult1(p);
    if (pressed('ult2') && p.ultMeter >= 100) moves.ult2(p);
}

function gainMeter(p, amount) { p.ultMeter = Math.min(100, (p.ultMeter || 0) + amount * (p.ultGain || 1)); }

// =============================================================
//  ГЕРОИ
// =============================================================

// ⭐ ДЖОТАРО КУДЖО — Star Platinum
HEROES.push({
    name: 'Джотаро', emoji: '🧢', color: '#7b5cff', author: 'класс (по «ДжоДжо»)',
    stand: 'star', standEmoji: '⭐', standName: 'Star Platinum', cry: 'ОРА',
    desc: 'ЛКМ — ОРА-раш, ПКМ — Звёздный палец, Q — ОРА-финишер, Пробел — остановка времени (4 с)',
    hp: 6, speed: 4.3, damage: 1, fireRate: 5, ultGain: 1.2,
    onAttack(p) { standRush(p, p.damage); },
    onUpdate(p) {
        if (p.bigRush > 0) {                                  // ОРАОРАОРА!
            p.bigRush--;
            if (p.bigRush % 4 === 0) standRush(p, 3, 95);
        }
        standUpdate(p, {
            alt(p) { p.altCd = 100; standBeam(p, 300, 8, '#b9a6ff'); },
            ult1(p) { p.ultMeter -= 50; p.bigRush = 90; banner('ОРА ОРА ОРА ОРА!', '#b9a6ff'); },
            ult2(p) { stopTime(p, 240); },
        });
    },
    onDealDamage(p, n) { gainMeter(p, n); },
});

// 🕐 ДИО БРАНДО — The World
HEROES.push({
    name: 'Дио', emoji: '🧛', color: '#ffe600', author: 'класс (по «ДжоДжо»)',
    stand: 'world', standEmoji: '🕐', standName: 'The World', cry: 'МУДА',
    desc: 'ЛКМ — ножи веером, ПКМ (держать) — МУДА-раш, Q — ДОРОЖНЫЙ КАТОК, Пробел — остановка времени (5 с)',
    hp: 6, speed: 4.4, damage: 1, fireRate: 14, ultGain: 1.2,
    // ЛКМ — обычная стрельба героя, только пули — вращающиеся ножи
    shots: 3, spread: 0.16, bulletSpeed: 11, bulletSize: 5, pierce: 0, spin: true,
    onUpdate(p) {
        standUpdate(p, {
            holdAlt: true,                                    // раш, пока держишь ПКМ
            alt(p) { p.altCd = 5; standRush(p, 2); },
            ult1(p) {
                p.ultMeter -= 50;
                const t = nearestEnemy(p);
                const x = t ? t.x : p.x + Math.cos(p.aim) * 200, y = t ? t.y : p.y + Math.sin(p.aim) * 200;
                standFx.push({ type: 'roller', x, y, life: 45, owner: p });
                banner('ДОРОЖНЫЙ КАТОК!', '#ffe600');
            },
            ult2(p) { stopTime(p, 300); },
        });
    },
    onDealDamage(p, n) { gainMeter(p, n); },
});

// 🐞 ДЖОРНО ДЖОВАННА — Gold Experience
HEROES.push({
    name: 'Джорно', emoji: '🌼', color: '#ff8fd8', author: 'класс (по «ДжоДжо»)',
    stand: 'gold', standEmoji: '🐞', standName: 'Gold Experience', cry: 'МУДА',
    desc: 'ЛКМ — МУДА-раш, ПКМ — пули врагов становятся бабочками, Q — дать жизнь, Пробел — РЕКВИЕМ (8 с)',
    hp: 5, speed: 4.4, damage: 1, fireRate: 6, ultGain: 1.3,
    onAttack(p) { standRush(p, p.damage); },
    onUpdate(p) {
        if (p.requiem > 0) {                                  // Реквием: неуязвим, враги тают
            p.requiem--;
            p.invul = Math.max(p.invul, 2);
            if (p.requiem % 20 === 0) for (const e of enemies) if (!e.dead && e.spawn <= 0) damageEnemy(e, e.boss ? 3 : 2, p);
            for (const b of enemyBullets) if (dist(b, p) < 120) { b.dead = true; lifeButterfly(p, b); }
            enemyBullets = enemyBullets.filter(b => !b.dead);
        }
        standUpdate(p, {
            alt(p) {                                          // пули → бабочки, летят во врагов
                p.altCd = 240;
                let n = 0;
                for (const b of enemyBullets) if (dist(b, p) < 230) { b.dead = true; lifeButterfly(p, b); n++; }
                enemyBullets = enemyBullets.filter(b => !b.dead);
                standFx.push({ type: 'ring', x: p.x, y: p.y, r: 10, max: 230, life: 20, color: '#ffd23f' });
                banner(n ? `Жизнь! ${n} 🦋` : 'Жизнь!', '#ff8fd8');
            },
            ult1(p) {                                         // оживить друга или подлечиться
                p.ultMeter -= 50;
                const fallen = players.find(o => o.dead);
                if (fallen) { fallen.dead = false; fallen.hp = 3; fallen.invul = 90; fallen.x = p.x; fallen.y = p.y; banner('Gold Experience: живи!', '#ffd23f'); }
                else { p.hp = Math.min(p.maxHp, p.hp + 2); banner('+2 ❤️', '#ff8fd8'); }
                explode(p.x, p.y, '#ffd23f', 40);
                sound(660, 0.4, 'sine', 0.06);
            },
            ult2(p) {
                p.ultMeter = 0; p.requiem = 480;
                banner('GOLD EXPERIENCE REQUIEM', '#ffd23f');
                sound(220, 1.5, 'sine', 0.07); sound(330, 1.5, 'sine', 0.05);
            },
        });
    },
    onDealDamage(p, n) { gainMeter(p, n); },
});

function lifeButterfly(p, b) {
    const t = nearestEnemy(b);
    const a = t ? angleTo(b, t) : rand(0, Math.PI * 2);
    bullets.push({ x: b.x, y: b.y, r: 6, owner: p, color: '#ffd23f', vx: Math.cos(a) * 8, vy: Math.sin(a) * 8,
                   damage: 2, pierce: 0, bounce: 0, spin: false, rot: a, hit: [] });
}

// 👑 КИРА ЁСИКАГЕ — Killer Queen
HEROES.push({
    name: 'Кира', emoji: '👔', color: '#ff4f7a', author: 'класс (по «ДжоДжо»)',
    stand: 'queen', standEmoji: '👑', standName: 'Killer Queen', cry: '',
    desc: 'ЛКМ — касание делает врага бомбой, ПКМ — «Клик!» взрыв, Q — Sheer Heart Attack, Пробел — УКУС ПЫЛИ',
    hp: 5, speed: 4.2, damage: 1, fireRate: 14, ultGain: 0.8,
    onAttack(p) {                                             // касание: метка-бомба
        let t = null;
        for (const e of enemies) {
            if (e.dead || e.spawn > 0 || kqMarks.some(m => m.e === e)) continue;
            if (dist(e, p) < 330 && angleDiff(angleTo(p, e), p.aim) < 0.35 && (!t || dist(e, p) < dist(t, p))) t = e;
        }
        if (t) { kqMarks.push({ e: t, x: t.x, y: t.y }); damageEnemy(t, 1, p); p.rushAt = { x: t.x, y: t.y, life: 10 }; }
        else if (kqMarks.length < 6) kqMarks.push({ x: p.x + Math.cos(p.aim) * 70, y: p.y + Math.sin(p.aim) * 70 });
        sound(1200, 0.05, 'triangle', 0.03);
    },
    onUpdate(p) {
        standUpdate(p, {
            alt(p) {                                          // «Клик!» — взорвать все метки
                if (!kqMarks.length) return;
                p.altCd = 20;
                for (const m of kqMarks) boom(m.e ? m.e.x : m.x, m.e ? m.e.y : m.y, 95, 10, p, '#ff4f7a');
                kqMarks = [];
                banner('Клик!', '#ff4f7a');
            },
            ult1(p) {
                p.ultMeter -= 50;
                sheerHearts.push({ x: p.x, y: p.y, r: 10, charges: 3, life: 600, owner: p });
                banner('SHEER HEART ATTACK', '#ff4f7a');
            },
            ult2(p) {                                         // время откатывается назад
                p.ultMeter = 0;
                p.hp = p.maxHp;
                for (const e of enemies) if (!e.dead && e.spawn <= 0) boom(e.x, e.y, 40, 18, p, '#ff4f7a');
                kqMarks = [];
                standFx.push({ type: 'dust', life: 70 });
                banner('УКУС ПЫЛИ', '#ff4f7a');
                sound(1000, 0.6, 'sine', 0.05); sound(500, 0.8, 'sine', 0.05); sound(70, 1, 'sawtooth', 0.08);
            },
        });
    },
    onDealDamage(p, n) { gainMeter(p, n); },
});

// Предметы только для героев со стендами
UPGRADES.push(
    { icon: '🏹', name: 'Стрела стенда', desc: 'Стенд бьёт на 50% сильнее',
      apply: p => p.standPower = (p.standPower || 1) * 1.5, req: p => p.stand },
    { icon: '🔥', name: 'Сила духа', desc: 'Энергия для ульт копится в 1.5 раза быстрее',
      apply: p => p.ultGain *= 1.5, req: p => p.stand },
);

// =============================================================
//  Мод: эффекты, остановка времени, картинка, сеть
// =============================================================
MODS.push({
    update() {
        // --- Остановка времени ---
        if (timeStop > 0 && !players.includes(timeStopOwner)) timeStop = 0;   // новый забег
        if (timeStop > 0) {
            timeStop--;
            for (const e of enemies) e.stun = 2;
            for (const b of enemyBullets) if (!b.frozen) { b.frozen = [b.vx, b.vy]; b.vx = b.vy = 0; }
            // ножи Дио, брошенные в остановленном времени, тоже зависают
            for (const b of bullets) if (!b.frozen && b.owner && b.owner.stand === 'world') { b.frozen = [b.vx, b.vy]; b.vx = b.vy = 0; }
            if (timeStop === 0) {                              // время пошло!
                for (const b of [...enemyBullets, ...bullets]) if (b.frozen) { [b.vx, b.vy] = b.frozen; b.frozen = null; }
                banner('Время снова идёт', '#ffffff');
                sound(200, 0.5, 'sine', 0.06);
            }
        }

        // --- Эффекты ---
        for (const f of standFx) {
            f.life--;
            if (f.type === 'ring') f.r += (f.max - f.r) * 0.25;
            if (f.type === 'roller' && f.life === 0) boom(f.x, f.y, 130, 35, f.owner, '#ffe600');
        }
        standFx = standFx.filter(f => f.life > 0);

        // --- Метки Киры: следят за врагом, исчезают с ним ---
        kqMarks = kqMarks.filter(m => !m.e || !m.e.dead);
        for (const m of kqMarks) if (m.e) { m.x = m.e.x; m.y = m.e.y; }
        // мины на полу взрываются, если враг наступил
        for (const m of kqMarks) {
            if (m.e) continue;
            const owner = players.find(p => p.stand === 'queen') || players[0];
            if (enemies.some(e => !e.dead && e.spawn <= 0 && dist(e, m) < e.r + 14)) { m.gone = true; boom(m.x, m.y, 90, 10, owner, '#ff4f7a'); }
        }
        kqMarks = kqMarks.filter(m => !m.gone);

        // --- Sheer Heart Attack: едет к врагу, взрывается, 3 раза ---
        for (const s of sheerHearts) {
            s.life--;
            const t = nearestEnemy(s);
            if (t) {
                const a = angleTo(s, t);
                moveCircle(s, Math.cos(a) * 5, Math.sin(a) * 5);
                if (dist(s, t) < t.r + s.r + 4) { boom(s.x, s.y, 80, 9, s.owner, '#ff4f7a'); s.charges--; moveCircle(s, -Math.cos(a) * 40, -Math.sin(a) * 40); }
            }
        }
        sheerHearts = sheerHearts.filter(s => s.charges > 0 && s.life > 0);

        // --- Где парят стенды ---
        standView = players.filter(p => p.stand && !p.dead).map(p => {
            const r = p.rushAt;
            return r ? { x: r.x, y: r.y, rush: 1, i: p.index }
                     : { x: p.x + Math.cos(p.aim + 2.5) * 26, y: p.y + Math.sin(p.aim + 2.5) * 26 - 6, rush: 0, i: p.index };
        });
        for (const p of players) if (p.requiem > 0 || p.bigRush > 0) { const v = standView.find(v => v.i === p.index); if (v) v.rush = 1; }
    },

    draw() {
        // Остановка времени: весь мир серый, герои цветные
        if (timeStop > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'saturation';
            ctx.fillStyle = '#808080';
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
            ctx.globalAlpha = 0.06; ctx.fillStyle = '#ffe600'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
            glowText(`ВРЕМЯ ОСТАНОВЛЕНО · ${Math.ceil(timeStop / 60)}`, W / 2, ROOM_Y + 36, 24, '#ffe600');
        }
        for (const f of standFx) {
            if (f.type === 'sphere') {                        // волна остановки времени
                ctx.save(); ctx.globalCompositeOperation = 'difference';
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(f.x, f.y, (40 - f.life) * 28, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
            if (f.type === 'beam') {
                ctx.globalAlpha = f.life / 12; ctx.strokeStyle = f.color; ctx.lineWidth = 6; ctx.shadowColor = f.color; ctx.shadowBlur = 20;
                ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x2, f.y2); ctx.stroke();
                ctx.shadowBlur = 0; ctx.globalAlpha = 1;
            }
            if (f.type === 'ring') {
                ctx.globalAlpha = f.life / 18; ctx.strokeStyle = f.color; ctx.lineWidth = 5;
                ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
            }
            if (f.type === 'roller') {                        // тень растёт, каток падает сверху
                ctx.globalAlpha = 0.4; ctx.fillStyle = '#000';
                ctx.beginPath(); ctx.ellipse(f.x, f.y, 130 * (1 - f.life / 45), 60 * (1 - f.life / 45), 0, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = 1;
                drawEmoji('🚜', f.x, f.y - f.life * 9, 90);
            }
            if (f.type === 'dust') {                          // Укус пыли: часы бегут назад
                ctx.globalAlpha = Math.min(1, f.life / 20) * 0.5; ctx.fillStyle = '#2a0010'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
                ctx.strokeStyle = '#ff4f7a'; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(W / 2, H / 2, 120, 0, Math.PI * 2); ctx.stroke();
                const a = -f.life / 4;
                ctx.beginPath(); ctx.moveTo(W / 2, H / 2); ctx.lineTo(W / 2 + Math.cos(a) * 100, H / 2 + Math.sin(a) * 100); ctx.stroke();
            }
        }
        // Мины и метки Киры
        for (const m of kqMarks) drawEmoji('💣', m.x, m.y - (m.e ? 26 : 0), 18);
        for (const s of sheerHearts) { glowCircle(s.x, s.y, s.r, '#ff4f7a', 15); drawEmoji('💀', s.x, s.y, 16); }

        // Стенды и полоски энергии
        for (const v of standView) {
            const p = players.find(o => o.index === v.i);
            const hero = p && HEROES.find(h => h.name === p.name);
            if (!hero) continue;
            ctx.globalAlpha = v.rush ? 0.95 : 0.55;
            glowCircle(v.x, v.y, v.rush ? 18 : 13, hero.color, 25);
            drawEmoji(hero.standEmoji, v.x, v.y, v.rush ? 26 : 18);
            if (v.rush) {                                     // много кулаков!
                for (let k = 0; k < 4; k++) drawEmoji('👊', v.x + rand(-28, 28), v.y + rand(-28, 28), 16);
                if (hero.cry && frame % 12 < 6) glowText(hero.cry, v.x + rand(-20, 20), v.y - 34, 16, hero.color);
            }
            ctx.globalAlpha = 1;
            const m = p.ultMeter || 0;
            ctx.fillStyle = '#1a1030'; ctx.fillRect(p.x - 22, p.y + 22, 44, 5);
            ctx.fillStyle = m >= 100 ? '#ffffff' : m >= 50 ? hero.color : '#555577';
            ctx.fillRect(p.x - 22, p.y + 22, 44 * m / 100, 5);
            if (m >= 50) glowText(m >= 100 ? 'Q · ПРОБЕЛ' : 'Q', p.x, p.y + 36, 11, m >= 100 ? '#ffffff' : hero.color);
        }
        // Реквием: золотое сияние
        for (const p of players) if (p.requiem > 0) {
            ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(p.x, p.y, 120 + Math.sin(frame / 6) * 6, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        }
    },

    // Сеть: что отправить клиентам и как принять
    save() {
        const R = Math.round;
        return {
            t: timeStop,
            v: standView.map(v => [R(v.x), R(v.y), v.rush, v.i]),
            f: standFx.map(f => [f.type, R(f.x || 0), R(f.y || 0), R(f.x2 || 0), R(f.y2 || 0), f.life, R(f.r || 0), f.color || '']),
            k: kqMarks.map(m => [R(m.x), R(m.y), m.e ? 1 : 0]),
            s: sheerHearts.map(s => [R(s.x), R(s.y)]),
            q: players.filter(p => p.requiem > 0).map(p => p.index),
        };
    },
    load(s) {
        timeStop = s.t;
        standView = s.v.map(([x, y, rush, i]) => ({ x, y, rush, i }));
        standFx = s.f.map(([type, x, y, x2, y2, life, r, color]) => ({ type, x, y, x2, y2, life, r, color, max: r }));
        kqMarks = s.k.map(([x, y, e]) => ({ x, y, e: e ? {} : null }));
        sheerHearts = s.s.map(([x, y]) => ({ x, y, r: 10 }));
        for (const p of players) p.requiem = s.q.includes(p.index) ? 1 : 0;
    },
});
