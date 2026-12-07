// =============================================================
//  ВСТАВКА 4. heroes2.js — ГЕРОИ ВЛАДИСЛАВА, ЧАСТЬ 1
//  🧟 Франкенштейн — аура тока, вампиризм, сам себя бьёт током
//  🪓 Берсерк — чем меньше сердец, тем злее
//  ⚗️ Алхимик — бросает колбы, лужи зелья ранят и замедляют
//  У каждого: особенность, ульта на Q и свои предметы.
// =============================================================

// ---------- Общее: замедление врагов (пригодится и Колдуну) ----------
// slowT — сколько кадров ещё замедлен, slowMul — во сколько раз (0.7 = на 30% медленнее)
function applySlow(e, mul, frames) {
    if (e.dead) return;
    e.slowT = Math.max(e.slowT || 0, frames);
    e.slowMul = Math.min(e.slowMul || 1, mul);
}
let slowView = [];                               // кого рисовать замедленным / замороженным
MODS.push({
    update() {
        for (const e of enemies) {
            if (e.baseSpeed === undefined) e.baseSpeed = e.speed;    // запоминаем настоящую скорость
            if (e.slowT > 0) { e.slowT--; e.speed = e.baseSpeed * e.slowMul; }
            else { e.slowMul = 1; e.speed = e.baseSpeed; }
        }
        slowView = enemies.filter(e => !e.dead && (e.slowT > 0 || e.stun > 0))
                          .map(e => [Math.round(e.x), Math.round(e.y), e.r, e.stun > 0 ? 1 : 0]);
    },
    draw() {
        for (const [x, y, r, frozen] of slowView) {
            ctx.strokeStyle = frozen ? '#ffffff' : '#7ad7ff'; ctx.lineWidth = frozen ? 4 : 2;
            ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke();
            if (frozen) drawEmoji('❄️', x, y - r - 10, 14);
        }
    },
    save() { return slowView; },
    load(s) { slowView = s; },
});

// =============================================================
//  🧟 ФРАНКЕНШТЕЙН
// =============================================================
HEROES.push({
    name: 'Франкенштейн', emoji: '🧟', color: '#9dff3d', author: 'Владислав',
    desc: 'Живучий монстр: бьёт кулаком, вокруг — аура тока',
    hp: 12, speed: 3.5, damage: 2, fireRate: 26,
    sword: true, reach: 55,                     // ЛКМ — удар кулаком
    auraRadius: 90, auraDamage: 1,              // аура: урон всем рядом раз в полсекунды
    onUpdate(p) {
        p.auraTick = (p.auraTick || 0) + 1;
        if (p.auraTick % 30 === 0) {
            for (const e of enemiesNear(p.x, p.y, p.auraRadius)) damageEnemy(e, p.auraDamage, p);
            standFx.push({ type: 'ring', x: p.x, y: p.y, r: p.auraRadius - 20, max: p.auraRadius, life: 12, color: '#9dff3d' });
        }
        // Сам себя бьёт током: в бою раз в 5 секунд −1 сердце (но не до смерти)
        const fighting = enemies.some(e => !e.dead && !e.proxyOf);
        if (fighting && p.auraTick % 300 === 0 && p.hp > 1) {
            p.hp--;
            floatText(p.x, p.y - 34, '⚡ −1', '#9dff3d');
            explode(p.x, p.y, '#9dff3d', 15, 4);
        }
    },
    onDealDamage(p, n) {                        // вампиризм: каждые 12 урона — +1 сердце
        p.drain = (p.drain || 0) + n;
        if (p.drain >= 12) { p.drain = 0; if (p.hp < p.maxHp) { p.hp++; floatText(p.x, p.y - 34, '+❤', '#ff2e55'); } }
    },
});

ULTS['Франкенштейн'] = {
    icon: '⚡', name: 'Разряд', passive: 'Вампиризм и аура тока, но в бою сам себя бьёт током',
    onHurt(p, amount) {                         // легендарка «Второе рождение»
        if (!p.rebirth || p.hp - amount > 0) return;
        p.rebirth = false;
        p.hp = p.maxHp; p.invul = 120;
        boom(p.x, p.y, 300, 15, p, '#9dff3d');
        banner('🌩 ВТОРОЕ РОЖДЕНИЕ', '#9dff3d');
        return false;
    },
    run(p) {
        boom(p.x, p.y, 230, 10, p, '#9dff3d');
        p.hp = Math.min(p.maxHp, p.hp + 2);
    },
};

// =============================================================
//  🪓 БЕРСЕРК
// =============================================================
HEROES.push({
    name: 'Берсерк', emoji: '🪓', color: '#ff3b3b', author: 'Владислав',
    desc: 'Топор. При 4 сердцах и меньше — ЯРОСТЬ: сильнее и быстрее',
    hp: 7, speed: 4.4, damage: 2.2, fireRate: 22,
    sword: true, reach: 75,
    rageAt: 4,                                  // с какого здоровья начинается ярость
    onUpdate(p) {
        p.raging = p.hp <= p.rageAt || p.frenzy > 0;
        if (p.frenzy > 0) p.frenzy--;
        if (!p.raging) return;
        if (p.cooldown > 0) p.cooldown -= 0.4;                     // бьёт чаще
        if (frame % 20 === 0) explode(p.x, p.y, '#ff3b3b', 4, 2);  // красный пар
    },
    onDealDamage(p, n, e) {
        if (!e || e.dead || !p.raging) return;
        hurtEnemyDirect(e, n * (p.frenzy > 0 ? 1.6 : 0.6), p);     // ярость: +60%, бешенство: +160%
        if (p.frenzy > 0) {                                        // в бешенстве лечится от урона
            p.frenzyDrain = (p.frenzyDrain || 0) + n;
            if (p.frenzyDrain >= 8 && p.hp < p.maxHp) { p.frenzyDrain = 0; p.hp++; }
        }
    },
});

ULTS['Берсерк'] = {
    icon: '😡', name: 'Бешенство', passive: 'Ярость при 4 сердцах и меньше: +60% урона, бьёт чаще',
    run(p) { p.frenzy = 300; explode(p.x, p.y, '#ff3b3b', 50, 8); },   // 5 секунд: ярость ×2.6 и лечение от урона
};

// =============================================================
//  ⚗️ АЛХИМИК
// =============================================================
let flasks = [];                                // летящие колбы
let pools = [];                                 // лужи зелья на полу

HEROES.push({
    name: 'Алхимик', emoji: '⚗️', color: '#c6ff00', author: 'Владислав',
    desc: 'Бросает колбы: лужа зелья ранит врагов и замедляет их пули',
    hp: 5, speed: 4.2, damage: 1.5, fireRate: 36,
    poolRadius: 65, poolLife: 180, poolDamage: 0.6, maxPools: 3,   // лужа бьёт слабее удара, луж не больше трёх
    onAttack(p) {                               // колба летит 15 кадров и разбивается
        flasks.push({ x: p.x, y: p.y, vx: Math.cos(p.aim) * 15, vy: Math.sin(p.aim) * 15, left: 15, owner: p });
        sound(500, 0.06, 'triangle', 0.03);
    },
});

// В новой комнате старые колбы и лужи исчезают
const enterRoomNoPools = enterRoom;
enterRoom = function (r, cameFrom) { flasks = []; pools = []; enterRoomNoPools(r, cameFrom); };

function makePool(x, y, owner, radius, life, heal = false) {
    // Баланс: у одного Алхимика не больше maxPools обычных луж — самая старая исчезает
    const mine = pools.filter(l => l.owner === owner && !l.heal);
    if (!heal && mine.length >= owner.maxPools) mine[0].life = 0;
    pools.push({ x, y, r: radius, life, owner, heal });
    explode(x, y, '#c6ff00', 15, 4);
    sound(260, 0.12, 'square', 0.03);
}

ULTS['Алхимик'] = {
    icon: '🧪', name: 'Великое зелье', passive: 'Лужи замедляют врагов и их пули',
    run(p) { makePool(p.x, p.y, p, 170, 420, true); },          // огромная лужа на 7 секунд, лечит своих
};

MODS.push({
    update() {
        // колбы летят, разбиваются о врага, стену или через 15 кадров
        for (const f of flasks) {
            f.x += f.vx; f.y += f.vy; f.left--;
            const hitEnemy = enemies.some(e => !e.dead && e.spawn <= 0 && e.proxyOf !== f.owner && dist(e, f) < e.r + 6);
            if (f.left <= 0 || hitEnemy || bulletBlocked(f)) {
                f.dead = true;
                makePool(f.x, f.y, f.owner, f.owner.poolRadius, f.owner.poolLife);
            }
        }
        flasks = flasks.filter(f => !f.dead);
        // лужи: раз в полсекунды ранят, замедляют врагов, тормозят вражеские пули
        for (const l of pools) {
            l.life--;
            for (const b of enemyBullets) if (!b.slowed && dist(b, l) < l.r) { b.vx *= 0.45; b.vy *= 0.45; b.slowed = true; }
            if (l.life % 30) continue;
            for (const e of enemiesNear(l.x, l.y, l.r)) { damageEnemy(e, l.owner.damage * l.owner.poolDamage, l.owner); applySlow(e, 0.6, 40); }
            if (l.heal && l.life % 90 === 0) for (const p of livingPlayers())
                if (dist(p, l) < l.r && p.hp < p.maxHp && !(arenaFoe(p, l.owner))) p.hp++;
        }
        pools = pools.filter(l => l.life > 0);
    },
    draw() {
        for (const l of pools) {
            ctx.globalAlpha = Math.min(0.35, l.life / 60);
            glowCircle(l.x, l.y, l.r, l.heal ? '#7dffb0' : '#c6ff00', 30);
            ctx.globalAlpha = 1;
        }
        for (const f of flasks) drawEmoji('🧪', f.x, f.y, 18);
    },
    save() { return { f: flasks.map(f => [Math.round(f.x), Math.round(f.y)]), l: pools.map(l => [Math.round(l.x), Math.round(l.y), l.r, l.life, l.heal ? 1 : 0]) }; },
    load(s) {
        flasks = s.f.map(([x, y]) => ({ x, y }));
        pools = s.l.map(([x, y, r, life, heal]) => ({ x, y, r, life, heal }));
    },
});

// На арене лужа лечит только хозяина. До вставки 6 арены нет — тогда все свои
function arenaFoe(p, owner) { return typeof arenaMode !== 'undefined' && arenaMode && p !== owner; }

// =============================================================
//  ПРЕДМЕТЫ НОВЫХ ГЕРОЕВ
// =============================================================
UPGRADES.push(
    // Франкенштейн
    { icon: '🔋', name: 'Сильнее ток', desc: 'Аура: урон +0.5', rarity: 'uncommon',
      req: isHero('Франкенштейн'), apply: p => p.auraDamage += 0.5 },
    { icon: '📡', name: 'Шире поле', desc: 'Аура: радиус +25', rarity: 'uncommon',
      req: isHero('Франкенштейн'), apply: p => p.auraRadius += 25 },
    { icon: '🌩', name: 'Второе рождение', desc: 'Один раз воскресает и бьёт током всех в огромном радиусе', rarity: 'legendary',
      req: isHero('Франкенштейн'), apply: p => p.rebirth = true },
    // Берсерк
    { icon: '🩸', name: 'Порог ярости', desc: 'Ярость начинается на 1 сердце раньше', rarity: 'rare',
      req: isHero('Берсерк'), apply: p => p.rageAt++ },
    { icon: '🪓', name: 'Тяжёлый топор', desc: 'Урон +0.6', rarity: 'common',
      req: isHero('Берсерк'), apply: p => p.damage += 0.6 },
    { icon: '📜', name: 'Кровавый договор', desc: 'Сердец вдвое меньше, потерянные сердца — в урон. Ярость навсегда', rarity: 'legendary',
      req: isHero('Берсерк'), apply: p => {
          const lost = p.maxHp - Math.ceil(p.maxHp / 2);
          p.maxHp -= lost; p.hp = Math.min(p.hp, p.maxHp);
          p.damage += lost * 0.4;                      // каждое потерянное сердце: +0.4 урона
          p.rageAt = 99;                               // ярость всегда
      } },
    // Алхимик
    { icon: '🫙', name: 'Большие колбы', desc: 'Лужи шире на 15', rarity: 'uncommon',
      req: isHero('Алхимик'), apply: p => p.poolRadius += 15 },
    { icon: '⏳', name: 'Стойкое зелье', desc: 'Лужи держатся на секунду дольше', rarity: 'uncommon',
      req: isHero('Алхимик'), apply: p => p.poolLife += 60 },
    { icon: '🧪', name: 'Ещё колба', desc: 'Можно держать на 1 лужу больше', rarity: 'rare',
      req: isHero('Алхимик'), apply: p => p.maxPools++ },
    { icon: '🧬', name: 'Катализатор', desc: 'Попадания по врагу копят заряд: урон по нему растёт до ×4', rarity: 'legendary',
      req: isHero('Алхимик'), apply: p => addHook(p, 'onDealDamage', (p, n, e) => {
          if (!e || e.dead) return;
          e.catalyst = Math.min(4, (e.catalyst || 1) + 0.25);   // 4 попадания = +1 к множителю, потолок ×4
          hurtEnemyDirect(e, n * (e.catalyst - 1), p);
          if (e.catalyst >= 3 && frame % 20 === 0) floatText(e.x, e.y - e.r, `×${e.catalyst.toFixed(1)}`, '#c6ff00');
      }) },
);

// =============================================================
//  ВСТАВКА 5. ГЕРОИ ВЛАДИСЛАВА, ЧАСТЬ 2 — ЛУЧЕВЫЕ
//  (вставляется в КОНЕЦ файла heroes2.js)
//  🙏 Жрец — тонкий луч, лечит союзников лучом, ульта лечит всю команду
//  🪄 Колдун — ледяной луч: замедляет, иногда замораживает
//  Любой лучевой герой бьёт С ЗАДЕРЖКОЙ: сначала прицел, потом луч.
// =============================================================

let beams = [];                                  // лучи и линии прицела — для картинки

// Где кончается луч: идём шагами по 8 px, пока не упрёмся в камень или в длину
function beamEnd(p, length) {
    const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
    let d = 0;
    while (d < length && !bulletBlocked({ x: p.x + dx * d, y: p.y + dy * d, r: 2 })) d += 8;
    return { x: p.x + dx * d, y: p.y + dy * d };
}

// Луч: ранит всех, кто ближе ширины к отрезку «герой → конец луча»
function fireBeam(p, onHit) {
    const end = beamEnd(p, p.beamLength);
    for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (distToSegment(e, p, end) < p.beamWidth / 2 + e.r) { damageEnemy(e, p.damage, p); if (onHit) onHit(e); }
    }
    beams.push({ x: p.x, y: p.y, x2: end.x, y2: end.y, w: p.beamWidth, color: p.color, life: 10 });
    sound(900, 0.08, 'sawtooth', 0.03);
    return end;
}

// Атака с задержкой: ЛКМ запускает «зарядку», через beamDelay кадров — луч
function beamAttack(p) { p.windup = p.beamDelay; }
function beamWindup(p, onFire) {
    if (!(p.windup > 0)) return;
    p.windup--;
    const end = beamEnd(p, p.beamLength);                          // тонкая линия прицела
    beams.push({ x: p.x, y: p.y, x2: end.x, y2: end.y, w: 1, color: p.color, life: 1 });
    if (p.windup === 0) onFire(p);
}

// =============================================================
//  🙏 ЖРЕЦ
// =============================================================
HEROES.push({
    name: 'Жрец', emoji: '🙏', color: '#fff3b0', author: 'Владислав',
    desc: 'Тонкий луч. Луч лечит союзников. Главное — помогать команде',
    hp: 5, speed: 4.2, damage: 1, fireRate: 22,
    beamLength: 260, beamWidth: 6, beamDelay: 10, healCdMax: 150,
    onAttack: beamAttack,
    onUpdate(p) {
        beamWindup(p, p => {
            const end = fireBeam(p);
            for (const o of livingPlayers()) {                        // союзники на луче — лечим
                if (o === p || (o.healCd || 0) > 0 || o.hp >= o.maxHp || arenaFoe(o, p)) continue;
                if (distToSegment(o, p, end) < p.beamWidth / 2 + o.r) {
                    o.hp++; o.healCd = p.healCdMax;
                    floatText(o.x, o.y - 34, '+❤', '#fff3b0');
                }
            }
        });
        for (const o of players) if (o.healCd > 0) o.healCd--;
    },
});

ULTS['Жрец'] = {
    icon: '✨', name: 'Божественный свет', gain: 0.15,
    passive: 'Ульта копится от зачистки комнат: 10 комнат или убийство босса',
    run(p) {                                                       // лечит и оживляет всю команду
        for (const o of players) {
            if (arenaFoe(o, p)) continue;
            if (o.dead) { o.dead = false; o.hp = 0; o.x = p.x + rand(-30, 30); o.y = p.y + rand(-30, 30); }
            o.hp = Math.min(o.maxHp, o.hp + 4);
            o.invul = Math.max(o.invul, 120);
            explode(o.x, o.y, '#fff3b0', 30, 6);
        }
        standFx.push({ type: 'ring', x: p.x, y: p.y, r: 30, max: 500, life: 30, color: '#fff3b0' });
    },
};

// Заряд ульты Жреца: +10% за зачищенную комнату, полная — за босса
const checkRoomClearNoPriest = checkRoomClear;
checkRoomClear = function () {
    const before = room.cleared;
    checkRoomClearNoPriest();
    if (before || !room.cleared) return;
    for (const p of players) if (p.name === 'Жрец') p.ultMeter = Math.min(100, p.ultMeter + 10 * (p.blessed ? 2 : 1));
};
const bossDefeatedNoPriest = bossDefeated;
bossDefeated = function (b) {
    bossDefeatedNoPriest(b);
    for (const p of players) if (p.name === 'Жрец') p.ultMeter = 100;
};

// =============================================================
//  🪄 КОЛДУН
// =============================================================
HEROES.push({
    name: 'Колдун', emoji: '🪄', color: '#7ad7ff', author: 'Владислав',
    desc: 'Ледяной луч: замедляет на 30% (босса на 15%), иногда замораживает',
    hp: 4, speed: 4.3, damage: 1.6, fireRate: 30,
    beamLength: 330, beamWidth: 12, beamDelay: 16,
    frost: 1, freezeChance: 0.1,
    onAttack: beamAttack,
    onUpdate(p) {
        beamWindup(p, p => fireBeam(p, e => {
            const slow = (e.boss ? 0.15 : 0.3) * p.frost;           // на сколько медленнее
            applySlow(e, 1 - slow, 90);
            if (!e.boss && Math.random() < p.freezeChance) {          // заморозка на полсекунды
                e.stun = Math.max(e.stun || 0, 30);
                floatText(e.x, e.y - e.r, '❄', '#ffffff');
            }
        }));
    },
});

ULTS['Колдун'] = {
    icon: '🌨', name: 'Ледяная буря', passive: 'Луч замедляет, 10% шанс заморозить',
    run(p) {
        for (const e of enemies) {
            if (e.dead || e.proxyOf === p) continue;
            if (e.boss) applySlow(e, 0.5, 180);
            else e.stun = Math.max(e.stun || 0, 120);
            damageEnemy(e, 3, p);
        }
        standFx.push({ type: 'ring', x: p.x, y: p.y, r: 30, max: 450, life: 30, color: '#7ad7ff' });
        explode(p.x, p.y, '#ffffff', 60, 9);
    },
};

UPGRADES.push(
    // Жрец
    { icon: '📏', name: 'Длинный луч', desc: 'Луч длиннее на 90', rarity: 'uncommon',
      req: p => p.beamLength !== undefined, apply: p => p.beamLength += 90 },
    { icon: '↔️', name: 'Широкий луч', desc: 'Луч шире на 6', rarity: 'uncommon',
      req: p => p.beamLength !== undefined, apply: p => p.beamWidth += 6 },
    { icon: '💞', name: 'Свет исцеления', desc: 'Луч лечит одного союзника почти вдвое чаще', rarity: 'rare',
      req: isHero('Жрец'), apply: p => p.healCdMax = Math.max(40, p.healCdMax - 60) },
    { icon: '🕊', name: 'Благословение', desc: 'Ульта копится вдвое быстрее (5 комнат)', rarity: 'legendary',
      req: isHero('Жрец'), apply: p => { p.blessed = true; p.ultBoost = 2; } },
    // Колдун
    { icon: '🧊', name: 'Хрупкий лёд', desc: 'Шанс заморозки +8%', rarity: 'rare',
      req: isHero('Колдун'), apply: p => p.freezeChance += 0.08 },
    { icon: '⚡', name: 'Быстрое заклинание', desc: 'Луч заряжается вдвое быстрее', rarity: 'rare',
      req: p => p.beamDelay !== undefined, apply: p => p.beamDelay = Math.max(4, Math.round(p.beamDelay / 2)) },
    { icon: '🏔', name: 'Вечная мерзлота', desc: 'Замедление вдвое сильнее: 60%, босса 30%', rarity: 'legendary',
      req: isHero('Колдун'), apply: p => p.frost = 2 },
);

// Картинка лучей (у хоста и у клиентов)
MODS.push({
    update() {
        for (const b of beams) b.life--;
        beams = beams.filter(b => b.life > 0);
    },
    draw() {
        for (const b of beams) {
            ctx.globalAlpha = b.w <= 1 ? 0.5 : Math.min(1, b.life / 6);
            ctx.strokeStyle = b.color; ctx.lineWidth = b.w; ctx.lineCap = 'round';
            ctx.shadowColor = b.color; ctx.shadowBlur = b.w <= 1 ? 0 : 20;
            if (b.w <= 1) ctx.setLineDash([6, 6]);
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x2, b.y2); ctx.stroke();
            ctx.setLineDash([]); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        }
    },
    save() { return beams.map(b => [Math.round(b.x), Math.round(b.y), Math.round(b.x2), Math.round(b.y2), b.w, b.color, b.life]); },
    load(s) { beams = s.map(([x, y, x2, y2, w, color, life]) => ({ x, y, x2, y2, w, color, life })); },
});
