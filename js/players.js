// =============================================================
//  players.js — ИГРОКИ: управление и как бьёт каждый герой.
//
//  Игрок 1: WASD — ходить, мышь — целиться, зажать кнопку — атака.
//  Игрок 2: стрелки — ходить, атакует САМ ближайшего врага.
//  Геймпад (если есть): левый стик — ходить, правый — целиться и бить.
// =============================================================

let players = [];
let bullets = [];          // пули игроков
let clones = [];           // клоны Призывателя
let allies = [];           // загипнотизированные враги

const CONTROLS = [
    { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', mouse: true },
    { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', mouse: false },
];
const PLAYER_MARK = ['#00f0ff', '#ff2e88', '#ffe600', '#3dff8a'];   // цвет метки «1»…«4» над головой

function createPlayer(index, hero) {
    const p = { ...DEFAULT_STATS, ...hero, hero, index, isPlayer: true,
                x: W / 2, y: H / 2, r: 14, cooldown: 0, invul: 60, dead: false,
                aim: 0, moveAngle: 0, moving: false, summonCounter: 0, slash: null, kills: 0, luck: 0,
                items: [], coins: 0 };
    p.maxHp = p.hp;
    p.fuel = p.fuelMax;
    return p;
}

// Какой геймпад у игрока: 2 игрока и 1 геймпад — он у второго
function padFor(p) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (!pads.length) return null;
    if (players.length === 2 && pads.length === 1) return p.index === 1 ? readPad(pads[0].index) : null;
    return pads[p.index] ? readPad(pads[p.index].index) : null;
}

function livingPlayers() { return players.filter(p => !p.dead); }

function nearestPlayer(o) {
    let best = null, bestD = Infinity;
    for (const p of livingPlayers()) { if (p.invisible) continue; const d = dist(o, p); if (d < bestD) { bestD = d; best = p; } }   // невидимых не видят
    return best || players[0];
}

function nearestEnemy(o) {
    let best = null, bestD = Infinity;
    for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (e.proxyOf && (e.proxyOf === o || e.proxyOf === o.owner)) continue;   // арена: себя не считаем врагом
        const d = dist(o, e); if (d < bestD) { bestD = d; best = e; }
    }
    return best;
}

// ---------- Управление (каждый кадр) ----------
function updatePlayer(p) {
    if (p.dead) return;
    if (p.invul > 0) p.invul--;
    // Игрок по сети: клавиши и мышь пришли с его компьютера (net.js)
    if (p.net) {
        const n = p.netInput || {};
        moveBy(p, n.mx || 0, n.my || 0);
        if (typeof n.aim === 'number') p.aim = n.aim;
        p.wantsAttack = !!n.atk;
        p.input = { alt: !!n.alt, ult1: !!n.ult1, ult2: !!n.ult2, auto: false };
        if (p.onUpdate) p.onUpdate(p);
        attack(p);
        return;
    }

    const c = CONTROLS[p.index];
    const pad = padFor(p);

    // Ходьба
    let mx = (keys[c.right] ? 1 : 0) - (keys[c.left] ? 1 : 0);
    let my = (keys[c.down] ? 1 : 0) - (keys[c.up] ? 1 : 0);
    if (pad && (pad.mx || pad.my)) { mx = pad.mx; my = pad.my; }
    moveBy(p, mx, my);

    // Прицел и желание атаковать
    let wants = false;
    if (pad && (pad.ax || pad.ay)) {
        p.aim = Math.atan2(pad.ay, pad.ax);
        wants = true;
    } else if (c.mouse) {
        const wm = worldMouse();
        p.aim = Math.atan2(wm.y - p.y, wm.x - p.x);
        wants = mouse.down;
    } else {
        const t = nearestEnemy(p);                           // автоприцел
        if (t) {
            p.aim = angleTo(p, t);
            const range = p.sword ? p.reach + t.r + 30 : p.flame ? p.reach + t.r : 2000;
            wants = dist(p, t) < range;
        } else if (p.moving) {
            p.aim = p.moveAngle;
        }
    }
    p.wantsAttack = wants;

    // Особые кнопки: ПКМ / Q / Пробел у игрока 1, геймпад; у игрока 2 — автоматически
    p.input = c.mouse
        ? { alt: mouse.right || !!(pad && pad.alt), ult1: !!keys.KeyQ || !!(pad && pad.ult1), ult2: !!keys.Space || !!(pad && pad.ult2), auto: false }
        : pad ? { alt: pad.alt, ult1: pad.ult1, ult2: pad.ult2, auto: false } : { auto: true };
    if (p.onUpdate) p.onUpdate(p);       // у героя может быть своя логика (см. gojo.js)
    attack(p);
}

// Шаг в направлении (mx, my): по диагонали не быстрее
function moveBy(p, mx, my) {
    const len = Math.hypot(mx, my);
    p.moving = len > 0.1;
    if (!p.moving) return;
    mx /= Math.max(1, len); my /= Math.max(1, len);
    p.moveAngle = Math.atan2(my, mx);
    moveCircle(p, mx * p.speed, my * p.speed);
}

// ---------- Атака: у каждого героя своя ----------
function attack(p) {
    p.cooldown--;
    if (p.slash) { p.slash.life--; if (p.slash.life <= 0) p.slash = null; }
    if (p.flame && p.fuel < p.fuelMax) p.fuel = Math.min(p.fuelMax, p.fuel + p.fuelRegen);
    if (p.tank || !p.wantsAttack || p.cooldown > 0) return;

    if (p.sword) {
        swing(p);
    } else if (p.flame) {
        if (p.fuel < p.fuelCost) return;                     // баллон пуст
        p.fuel -= p.fuelCost;
        flame(p);
    } else if (p.onAttack) {
        p.onAttack(p);                       // своя атака героя (см. gojo.js)
    } else {
        for (let i = 0; i < p.shots; i++) {
            shootBullet(p, p.x, p.y, p.aim + (i - (p.shots - 1) / 2) * p.spread);
        }
        sound(p.spin ? 640 : 880, 0.05, 'square', 0.025);
        if (p.summoner) summonTick(p);
    }
    p.cooldown = p.fireRate;
}

function shootBullet(owner, x, y, angle) {
    bullets.push({
        x, y, r: owner.bulletSize, owner, color: owner.color,
        vx: Math.cos(angle) * owner.bulletSpeed, vy: Math.sin(angle) * owner.bulletSpeed,
        damage: owner.damage, pierce: owner.pierce, bounce: owner.bounce,
        spin: owner.spin, rot: angle, hit: [],
    });
}

// ⚔ Мечник: удар дугой. Заодно отбивает вражеские пули!
function swing(p) {
    p.slash = { angle: p.aim, life: 10 };
    const inArc = o => dist(o, p) < p.reach + (o.r || 0) && (p.whirl || angleDiff(angleTo(p, o), p.aim) < 1.05);
    for (const e of enemies) if (!e.dead && e.spawn <= 0 && inArc(e)) damageEnemy(e, p.damage, p);
    enemyBullets = enemyBullets.filter(b => !inArc(b));
    sound(220, 0.08, 'triangle', 0.05);
}

// 🔥 Огнемётчик (Stugry52): конус пламени поджигает врагов
function flame(p) {
    for (let i = 0; i < 6; i++) {
        const a = p.aim + (Math.random() - 0.5) * p.arc * 2, s = 6 + Math.random() * 8;
        particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
                         life: 18 + Math.random() * 12, size: 4, color: Math.random() < 0.5 ? '#ff6a00' : '#ffe600' });
    }
    for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (dist(e, p) < p.reach + e.r && angleDiff(angleTo(p, e), p.aim) < p.arc) {
            e.burn = Math.max(e.burn, p.burnTime);
            e.burnDamage = p.burnDamage;
            e.burnOwner = p;
        }
    }
    if (Math.random() < 0.25) sound(90 + Math.random() * 60, 0.08, 'sawtooth', 0.02);
}

// Горение: раз в 20 кадров горящие враги теряют жизнь
let burnTimer = 0;
function updateBurn() {
    if (++burnTimer % 20 !== 0) return;
    for (const e of enemies) {
        if (e.burn > 0 && !e.dead) {
            e.burn -= 20;
            damageEnemy(e, e.burnDamage, e.burnOwner);
            particles.push({ x: e.x + rand(-e.r, e.r) / 2, y: e.y, vx: rand(-1, 1), vy: -1 - Math.random() * 2,
                             life: 15, size: 3, color: '#ff6a00' });
        }
    }
}

// 👥 Призыватель (YatoroGod52): клон каждые summonRate выстрелов
function summonTick(p) {
    p.summonCounter++;
    if (p.summonCounter < p.summonRate) return;
    p.summonCounter = 0;
    clones.push({ x: p.x + rand(-40, 40), y: p.y + rand(-40, 40), r: 12, owner: p, life: p.cloneLife, cooldown: 0 });
    sound(600, 0.2, 'sine', 0.05);
}

function updateClones() {
    for (const c of clones) {
        c.life--;
        const t = nearestEnemy(c);
        if (t) {
            if (dist(t, c) < t.r + c.r) c.life = 0;           // враг задел — клон лопнул
            if (--c.cooldown <= 0) { shootBullet(c.owner, c.x, c.y, angleTo(c, t)); c.cooldown = c.owner.fireRate * 1.5; }
        }
        if (c.life <= 0) explode(c.x, c.y, c.owner.color, 10);
    }
    clones = clones.filter(c => c.life > 0);
}

// 🧠 Гипнотизёр (YatoroGod52): союзник охотится на врагов
function hypnotize(e, owner) {
    allies.push({ x: e.x, y: e.y, r: Math.min(e.r, 18), color: e.color, char: e.char, owner, life: 360, target: null,
                  speed: Math.max(3, e.speed * 2.5), hitsLeft: (e.r > 24 ? 5 : 1) + owner.allyHits - 1 });
    sound(600, 0.15, 'sine', 0.05);
    if (owner.hypnoHeal) owner.hp = Math.min(owner.maxHp, owner.hp + 1);
}

function updateAllies() {
    for (const a of allies) {
        a.life--;
        if (!a.target || a.target.dead) a.target = nearestEnemy(a);
        if (!a.target) continue;
        const ang = angleTo(a, a.target);
        a.x += Math.cos(ang) * a.speed; a.y += Math.sin(ang) * a.speed;
        if (dist(a, a.target) < a.r + a.target.r) {
            damageEnemy(a.target, a.target.boss ? 4 : a.target.hp, a.owner);
            explode(a.x, a.y, '#ff00ff', 15);
            a.target = null;
            if (--a.hitsLeft <= 0) a.life = 0;
        }
    }
    allies = allies.filter(a => a.life > 0);
}

// ---------- Урон игрокам ----------
function hurtPlayer(p, amount = 1) {
    if (p.dead || p.invul > 0) return;
    p.hp -= amount;
    p.invul = 70;
    shake = 12;
    explode(p.x, p.y, p.color, 20);
    sound(70, 0.35, 'sawtooth', 0.08);
    if (p.hp <= 0) {
        p.dead = true;
        explode(p.x, p.y, p.color, 50, 8);
        banner(`Игрок ${p.index + 1} пал!`, p.color);
        if (livingPlayers().length === 0) gameOver();
    }
}

// Касания врагов и игроков. У Танка (Stugry52) — таран и лобовая броня
function enemyContacts() {
    for (const e of enemies) {
        if (e.dead || e.spawn > 0 || e.proxyOf) continue;     // арена: «двойники» игроков не толкаются
        if (e.ramCd > 0) e.ramCd--;
        for (const p of livingPlayers()) {
            if (dist(e, p) >= e.r + p.r) continue;
            const a = angleTo(p, e);
            if (p.tank) {
                if (!(e.ramCd > 0)) { damageEnemy(e, p.contactDamage, p); e.ramCd = 15; shake = Math.max(shake, 3); }
                const shielded = p.moving && angleDiff(a, p.moveAngle) < p.shieldArc;
                if (!shielded) hurtPlayer(p);
            } else {
                hurtPlayer(p);
            }
            if (!e.boss) moveCircle(e, Math.cos(a) * 8, Math.sin(a) * 8);    // отталкиваем
        }
    }
}

// ---------- Рисование игроков, клонов, союзников, пуль ----------
// ---------- «Розетки» рисования: их можно подменить (вставки с графикой) ----------
function drawHero(p) {                                   // сам герой
    glowCircle(p.x, p.y, p.r, p.color);
    drawEmoji(p.emoji, p.x, p.y, 16);
}
function drawHeroAim(p) {                                // прицел или щит Танка
    if (p.tank) {
        // Лобовая броня — дуга в сторону движения
        ctx.strokeStyle = p.color; ctx.lineWidth = 5; ctx.shadowColor = p.color; ctx.shadowBlur = 15;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 9, p.moveAngle - p.shieldArc / 1.6, p.moveAngle + p.shieldArc / 1.6); ctx.stroke();
        ctx.shadowBlur = 0;
    } else {
        ctx.strokeStyle = p.color; ctx.lineWidth = 6; ctx.shadowColor = p.color; ctx.shadowBlur = 15;
        ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(p.aim) * 28, p.y + Math.sin(p.aim) * 28); ctx.stroke();
        ctx.shadowBlur = 0;
    }
}
function drawClone(c) {                                  // клон Призывателя
    glowCircle(c.x, c.y, c.r, c.owner.color);
    drawEmoji('👤', c.x, c.y, 13);
}
function drawAlly(a) {                                   // загипнотизированный союзник
    glowCircle(a.x, a.y, a.r, a.color);
    ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 5, 0, Math.PI * 2); ctx.stroke();
}

function drawPlayers() {
    for (const c of clones) {
        ctx.globalAlpha = c.life < 90 && c.life % 10 < 5 ? 0.2 : 0.6;
        drawClone(c);
        ctx.globalAlpha = 1;
    }
    for (const a of allies) drawAlly(a);
    for (const p of players) {
        if (p.dead) {
            ctx.globalAlpha = 0.35; drawEmoji('👻', p.x, p.y, 24); ctx.globalAlpha = 1;
            continue;
        }
        if (p.invul > 0 && p.invul % 10 < 5) continue;
        drawHeroAim(p);
        drawHero(p);
        if (players.length > 1) glowText(String(p.index + 1), p.x, p.y - 26, 13, PLAYER_MARK[p.index]);
        if (p.slash) {
            ctx.globalAlpha = p.slash.life / 10;
            ctx.strokeStyle = p.color; ctx.lineWidth = 10; ctx.shadowColor = p.color; ctx.shadowBlur = 25;
            ctx.beginPath();
            if (p.whirl) ctx.arc(p.x, p.y, p.reach, 0, Math.PI * 2);
            else ctx.arc(p.x, p.y, p.reach, p.slash.angle - 1.05, p.slash.angle + 1.05);
            ctx.stroke();
            ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        }
        if (p.flame) {                                      // полоска топлива
            ctx.fillStyle = '#222'; ctx.fillRect(p.x - 18, p.y + 20, 36, 4);
            ctx.fillStyle = p.fuel < 20 ? '#ff2e88' : '#ff6a00';
            ctx.fillRect(p.x - 18, p.y + 20, 36 * p.fuel / p.fuelMax, 4);
        }
    }
}

function drawBullets() {
    for (const b of bullets) {
        if (b.spin) {                                       // вращающийся нож
            ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
            ctx.strokeStyle = b.color; ctx.lineWidth = 3; ctx.shadowColor = b.color; ctx.shadowBlur = 15;
            ctx.beginPath(); ctx.moveTo(-b.r * 1.6, 0); ctx.lineTo(b.r * 1.6, 0);
            ctx.moveTo(0, -b.r * 0.5); ctx.lineTo(0, b.r * 0.5); ctx.stroke();
            ctx.restore(); ctx.shadowBlur = 0;
        } else {
            glowCircle(b.x, b.y, b.r, b.color);
        }
    }
    for (const b of enemyBullets) {
        glowCircle(b.x, b.y, b.r, b.color);
        glowCircle(b.x, b.y, b.r * 0.45, '#ffffff', 0);
    }
}
