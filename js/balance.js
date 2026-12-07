// =============================================================
//  ВСТАВКА 3. balance.js — БАЛАНС ГЕРОЕВ и ИМБА-ПРЕДМЕТЫ.
//  1) Таблица BALANCE правит числа героев, не трогая heroes.js.
//  2) У каждого предмета теперь есть редкость: обычный / редкий / ЛЕГЕНДАРНЫЙ.
//  3) Новые предметы для всех + уникальная ЛЕГЕНДАРКА для каждого героя.
//     Легендарки складываются — так собирается ИМБА.
// =============================================================

// ---------- 0. Новый герой: АССАСИН (автор — maloymalish300-prog) ----------
// Числа — ровно как в его игре. В подземелье с камнями скорость 10 неуправляема,
// поэтому чуть ниже, в таблице BALANCE, мы её подправим — вот зачем нужен баланс!
HEROES.push({
    name: 'Ассасин', emoji: '🎲', color: '#179ca5', author: 'maloymalish300-prog',
    desc: 'Быстрый и ловкий, но короткий клинок, мало здоровья и урона. Улучшения дают рывок и удар в спину',
    hp: 3,             // жизни
    speed: 10,         // скорость бега
    damage: 1.2,       // урон одного удара
    fireRate: 5,       // пауза между ударами (меньше = чаще)
    sword: true,       // бьёт клинком, как Мечник
    reach: 40,         // клинок короткий
});

// ---------- 1. Баланс: имя героя → какие числа поменять ----------
const BALANCE = {
    'Маг':          { hp: 5, fireRate: 28 },              // был слишком хрупким
    'Военный':      { damage: 1.3 },                       // автомат почти не ранил толстых
    'Танк':         { speed: 3.6 },                        // был слишком медленным
    'Призыватель':  { hp: 5 },
    'Гипнотизёр':   { hp: 5 },
    'Огнемётчик':   { fuelRegen: 0.18 },
    'Годжо Сатору': { hp: 5 },                             // всё ещё имба, но не бессмертный
    'Дио':          { fireRate: 16 },
    'Ассасин':      { speed: 6.5, hp: 4, reach: 48 },     // скорость 10 в комнатах с камнями — не уследить
};
for (const hero of HEROES) Object.assign(hero, BALANCE[hero.name]);

// Баг-фикс: Годжо, Джотаро, Кира и другие со своей атакой (onAttack) пулями не стреляют,
// а им выпадали «Ещё ствол», «Рикошет»… Теперь стрелок — только тот, у кого обычные пули.
isShooter = p => !p.sword && !p.flame && !p.tank && !p.onAttack;

// ---------- 2. Редкость старых предметов ----------
const RARE_ITEMS = ['Клевер', 'Ещё ствол', 'Вихрь', 'Усиленная броня', 'Быстрый призыв', 'Глубокий транс',
                    'Симбиоз', 'Веер ножей', 'Шесть глаз', 'Безграничность', 'Стрела стенда', 'Сила духа'];
for (const u of UPGRADES) if (RARE_ITEMS.includes(u.name)) u.rarity = 'rare';

// ---------- Помощники ----------
// Добавить герою ещё одну реакцию на событие, не стерев старую (у Годжо и стендов они уже есть!)
function addHook(p, name, fn) {
    const old = p[name];
    p[name] = old ? (...args) => { old(...args); fn(...args); } : fn;
}
// Только что атаковал? (атака ставит паузу fireRate, а мы смотрим в начале следующего кадра)
function justAttacked(p) { return p.cooldown === p.fireRate; }
// Ранить без цепной реакции (чтобы молния не вызывала молнию бесконечно)
function hurtEnemyDirect(e, n, owner) {
    if (e.dead) return;
    e.hp -= n; e.flash = 4;
    if (e.hp <= 0) killEnemy(e, owner);
}

// Всплывающие надписи «КРИТ!», «УВОРОТ» — пригодятся и магазину, и сундукам
let floats = [];
function floatText(x, y, text, color) { floats.push({ x, y, text, color, life: 50 }); }

// ---------- 3. Новые предметы для всех ----------
UPGRADES.push(
    { icon: '🎯', name: 'Меткий глаз', desc: '15% шанс крита: урон ×3', rarity: 'common',
      apply: p => { p.crit = (p.crit || 0) + 0.15; addCritOnce(p); } },
    { icon: '🦇', name: 'Вампиризм', desc: 'Каждые 30 урона лечат 1 сердце', rarity: 'rare',
      apply: p => { p.vampire = (p.vampire || 0) + 1; addVampireOnce(p); } },
    { icon: '💨', name: 'Ловкость', desc: '20% шанс увернуться от удара', rarity: 'rare',
      apply: p => p.dodge = Math.min(0.6, (p.dodge || 0) + 0.2) },
    { icon: '⚡', name: 'Цепная молния', desc: 'Удар с шансом 25% бьёт молнией 3 врагов рядом', rarity: 'legendary',
      apply: p => { p.chain = (p.chain || 0) + 1; addChainOnce(p); } },
    { icon: '💥', name: 'Взрывная смерть', desc: 'Твои жертвы взрываются и ранят соседей', rarity: 'legendary',
      apply: p => { p.boomKill = (p.boomKill || 0) + 1; addBoomOnce(p); } },
    { icon: '👼', name: 'Ангел-хранитель', desc: 'Один раз спасает от смерти и лечит полностью', rarity: 'legendary',
      apply: p => p.angel = (p.angel || 0) + 1 },
);

// Крючки ставим один раз, а сила растёт от числа взятых копий (p.crit, p.chain…)
function addCritOnce(p) {
    if (p.hasCrit) return; p.hasCrit = true;
    addHook(p, 'onDealDamage', (p, n, e) => {
        if (!e || Math.random() >= p.crit) return;
        hurtEnemyDirect(e, n * 2, p);                         // ещё ×2 сверху — итого ×3
        floatText(e.x, e.y - e.r, 'КРИТ!', '#ffd23f');
    });
}
function addVampireOnce(p) {
    if (p.hasVampire) return; p.hasVampire = true;
    addHook(p, 'onDealDamage', (p, n) => {
        p.vampHits = (p.vampHits || 0) + n * p.vampire;
        if (p.vampHits >= 30 && p.hp < p.maxHp) { p.vampHits = 0; p.hp++; floatText(p.x, p.y - 30, '+❤', '#ff2e55'); }
    });
}
function addChainOnce(p) {
    if (p.hasChain) return; p.hasChain = true;
    addHook(p, 'onDealDamage', (p, n, e) => {
        if (!e || Math.random() >= 0.25) return;
        const near = enemies.filter(o => o !== e && !o.dead && o.spawn <= 0 && dist(o, e) < 220)
                            .sort((a, b) => dist(a, e) - dist(b, e)).slice(0, 3);
        for (const o of near) {
            hurtEnemyDirect(o, 2 * p.chain, p);
            for (let k = 0; k <= 6; k++) explode(e.x + (o.x - e.x) * k / 6 + rand(-6, 6), e.y + (o.y - e.y) * k / 6 + rand(-6, 6), '#9ff3ff', 2, 1);
        }
        if (near.length) sound(1400, 0.08, 'sawtooth', 0.03);
    });
}
function addBoomOnce(p) {
    if (p.hasBoom) return; p.hasBoom = true;
    addHook(p, 'onDealDamage', (p, n, e) => {
        if (!e || e.hp > 0 || e.boomed) return;               // взрываемся только при смерти и один раз
        e.boomed = true;
        explode(e.x, e.y, '#ff7a1a', 25, 6);
        for (const o of enemies) if (o !== e && !o.dead && dist(o, e) < 90 + o.r) hurtEnemyDirect(o, 3 * p.boomKill, p);
    });
}

// Уворот и Ангел-хранитель — вмешиваемся в получение урона
const hurtPlayerNoItems = hurtPlayer;
hurtPlayer = function (p, amount = 1) {
    if (p.dead || p.invul > 0) return;
    if (p.dodge && Math.random() < p.dodge) { p.invul = 30; floatText(p.x, p.y - 30, 'УВОРОТ', '#9ff3ff'); return; }
    if (p.angel > 0 && p.hp - amount <= 0) {
        p.angel--; p.hp = p.maxHp; p.invul = 150;
        explode(p.x, p.y, '#ffffff', 60, 9);
        banner('👼 АНГЕЛ СПАС!', '#ffffff');
        return;
    }
    hurtPlayerNoItems(p, amount);
};

// ---------- 4. УНИКАЛЬНЫЕ ЛЕГЕНДАРКИ — у каждого героя своя ----------
const isHero = name => p => p.name === name;
UPGRADES.push(
    { icon: '🌊', name: 'Волна клинка', desc: 'Каждый взмах выпускает режущую волну', rarity: 'legendary', once: true,
      req: isHero('Мечник'), apply: p => addHook(p, 'onUpdate', p => {
          if (p.slash && p.slash.life === 10)                     // взмах случился только что
              bullets.push({ x: p.x, y: p.y, r: 16, owner: p, color: '#ff9f1c', vx: Math.cos(p.aim) * 9, vy: Math.sin(p.aim) * 9,
                             damage: p.damage, pierce: 99, bounce: 0, spin: false, rot: 0, hit: [] });
      }) },
    { icon: '🌟', name: 'Сверхновая', desc: 'Каждый 4-й шар — гигантский, урон ×3', rarity: 'legendary', once: true,
      req: isHero('Маг'), apply: p => addHook(p, 'onUpdate', p => {
          if (!justAttacked(p)) return;
          p.shotNo = (p.shotNo || 0) + 1;
          if (p.shotNo % 4) return;
          const b = bullets.findLast(b => b.owner === p);
          if (b) { b.r *= 2.5; b.damage *= 3; b.color = '#ffffff'; }
      }), },
    { icon: '🚀', name: 'Ракетница', desc: 'Каждый 6-й выстрел — ракета со взрывом', rarity: 'legendary', once: true,
      req: isHero('Военный'), apply: p => addHook(p, 'onUpdate', p => {
          if (!justAttacked(p)) return;
          p.shotNo = (p.shotNo || 0) + 1;
          if (p.shotNo % 6) return;
          const b = bullets.findLast(b => b.owner === p);
          if (b) { b.r = 8; b.color = '#ff7a1a'; b.room = room; rockets.push(b); }
      }) },
    { icon: '🌪', name: 'Буря клинков', desc: 'Раз в 3 секунды — кольцо из 12 ножей', rarity: 'legendary', once: true,
      req: isHero('Метатель'), apply: p => addHook(p, 'onUpdate', p => {
          p.stormTimer = (p.stormTimer || 0) + 1;
          if (p.stormTimer % 180) return;
          for (let i = 0; i < 12; i++) shootBullet(p, p.x, p.y, i * Math.PI / 6);
      }) },
    { icon: '🐉', name: 'Драконье пламя', desc: 'Огонь перекидывается на соседей', rarity: 'legendary', once: true,
      req: isHero('Огнемётчик'), apply: p => addHook(p, 'onUpdate', p => {
          if (frame % 30) return;
          for (const e of enemies) if (e.burn > 0) for (const o of enemies)
              if (!(o.burn > 0) && dist(o, e) < 80) { o.burn = p.burnTime; o.burnDamage = p.burnDamage; o.burnOwner = p; }
      }) },
    { icon: '🦔', name: 'Ёж', desc: 'Когда тебя ранят — во все стороны 16 шипов', rarity: 'legendary', once: true,
      req: isHero('Танк'), apply: p => p.hedgehog = true },
    { icon: '🪖', name: 'Армия клонов', desc: 'Клон каждые 3 выстрела, живут вдвое дольше', rarity: 'legendary', once: true,
      req: isHero('Призыватель'), apply: p => { p.summonRate = 3; p.cloneLife *= 2; } },
    { icon: '👑', name: 'Король разума', desc: 'Гипноз срабатывает ВСЕГДА', rarity: 'legendary', once: true,
      req: isHero('Гипнотизёр'), apply: p => p.hypnoChance = 1 },
    { icon: '🤞', name: 'Сильнейший', desc: 'Энергия ульт копится втрое быстрее', rarity: 'legendary', once: true,
      req: isHero('Годжо Сатору'), apply: p => addHook(p, 'onDealDamage', (p, n) => p.ultMeter = Math.min(100, p.ultMeter + n * 3)) },
    { icon: '🏹', name: 'Стрела Реквиема', desc: 'Стенд бьёт вдвое сильнее, энергия вдвое быстрее', rarity: 'legendary', once: true,
      req: p => p.stand, apply: p => { p.standPower = (p.standPower || 1) * 2; p.ultGain *= 2; } },
);

// ---------- 5. Улучшения Ассасина ----------
UPGRADES.push(
    { icon: '🗡️', name: 'Удар в спину', desc: 'Первый удар по целому (не раненому) врагу — урон ×4', rarity: 'rare', once: true,
      req: isHero('Ассасин'), apply: p => addHook(p, 'onDealDamage', (p, n, e) => {
          if (!e || e.hp + n < e.maxHp) return;              // враг уже был ранен — не в спину
          hurtEnemyDirect(e, n * 3, p);                      // +×3 сверху = ×4
          floatText(e.x, e.y - e.r, 'В СПИНУ!', '#179ca5');
      }) },
    { icon: '🧪', name: 'Яд на клинке', desc: 'Удар отравляет: 1 урон в секунду, 3 секунды', rarity: 'common',
      req: isHero('Ассасин'), apply: p => { p.poison = (p.poison || 0) + 1; if (p.hasPoison) return; p.hasPoison = true;
          addHook(p, 'onDealDamage', (p, n, e) => {             // яд работает на «горении» Огнемётчика
              if (e && !e.dead && !(e.burn > 0)) { e.burn = 180; e.burnDamage = p.poison; e.burnOwner = p; }   // уже отравлен — не продлеваем
          }); } },
    { icon: '🎲', name: 'Кости судьбы', desc: 'Каждый удар наносит случайно от ×1 до ×3 урона', rarity: 'rare', once: true,
      req: isHero('Ассасин'), apply: p => addHook(p, 'onDealDamage', (p, n, e) => {
          const roll = randInt(1, 3);                         // бросаем кубик: 1, 2 или 3
          if (e && roll > 1) { hurtEnemyDirect(e, n * (roll - 1), p); floatText(e.x, e.y - e.r - 14, '🎲×' + roll, '#ffffff'); }
      }) },
    { icon: '💨', name: 'Теневой рывок', desc: 'ПКМ — рывок вперёд сквозь врагов (ранит всех на пути), раз в 2 секунды', rarity: 'rare', once: true,
      req: isHero('Ассасин'), apply: p => addHook(p, 'onUpdate', assassinDash) },
    { icon: '💀', name: 'Танец смерти', desc: 'Убил — мгновенно прыгаешь к следующему врагу, удар готов сразу', rarity: 'legendary', once: true,
      req: isHero('Ассасин'), apply: p => addHook(p, 'onDealDamage', (p, n, e) => {
          if (!e || e.hp > 0 || e.danced) return;              // только когда враг умер, и один раз
          e.danced = true;
          const next = enemies.filter(o => o !== e && !o.dead && o.spawn <= 0 && dist(o, p) < 350)
                              .sort((a, b) => dist(a, p) - dist(b, p))[0];
          if (!next) return;
          const a = angleTo(next, p), ox = p.x, oy = p.y;
          p.x = next.x + Math.cos(a) * (next.r + p.r + 4);     // встаём вплотную к следующему
          p.y = next.y + Math.sin(a) * (next.r + p.r + 4);
          if (blocked(p)) { p.x = ox; p.y = oy; return; }      // там камень — остаёмся
          p.aim = angleTo(p, next);
          p.cooldown = 0;                                      // следующий удар — сразу
          p.invul = Math.max(p.invul, 20);
          for (let k = 0; k <= 6; k++) explode(ox + (p.x - ox) * k / 6, oy + (p.y - oy) * k / 6, '#179ca5', 3, 1);
      }) },
);

// Теневой рывок: 9 шагов по 18 px в сторону прицела, неуязвим, ранит всех, кого задел
function assassinDash(p) {
    p.dashCd = Math.max(0, (p.dashCd || 0) - 1);
    const inp = p.input || {};
    let want = inp.alt;
    if (inp.auto) { const t = nearestEnemy(p); want = t && dist(t, p) < 200; if (want) p.aim = angleTo(p, t); }   // игрок 2 — сам
    if (!want || p.dashCd > 0) return;
    p.dashCd = 120;
    p.invul = Math.max(p.invul, 25);
    const hit = [];
    for (let i = 0; i < 9; i++) {
        moveCircle(p, Math.cos(p.aim) * 18, Math.sin(p.aim) * 18);
        explode(p.x, p.y, '#179ca5', 2, 1);
        for (const e of enemies) if (!e.dead && e.spawn <= 0 && !hit.includes(e) && dist(e, p) < e.r + p.r + 10) {
            hit.push(e);
            damageEnemy(e, p.damage * 2, p);                   // через damageEnemy — сработают и яд, и удар в спину
        }
    }
    sound(500, 0.12, 'triangle', 0.05);
}

// Ёж: шипы при получении урона (обёртка поверх уворота и ангела)
const hurtPlayerNoSpikes = hurtPlayer;
hurtPlayer = function (p, amount = 1) {
    const before = p.hp;
    hurtPlayerNoSpikes(p, amount);
    if (p.hedgehog && p.hp < before)
        for (let i = 0; i < 16; i++) bullets.push({ x: p.x, y: p.y, r: 5, owner: p, color: '#7dff5e',
            vx: Math.cos(i * Math.PI / 8) * 9, vy: Math.sin(i * Math.PI / 8) * 9, damage: 4, pierce: 1, bounce: 0, spin: false, rot: 0, hit: [] });
};

// ---------- Мод: ракеты, всплывающие надписи ----------
let rockets = [];
MODS.push({
    update() {
        for (const b of rockets) {                            // ракета исчезла (попала) — БАХ
            if (!bullets.includes(b) && b.room === room) {
                explode(b.x, b.y, '#ff7a1a', 30, 7); shake = Math.max(shake, 8); sound(90, 0.2, 'sawtooth', 0.06);
                for (const e of enemies) if (!e.dead && dist(e, b) < 80 + e.r) hurtEnemyDirect(e, 5, b.owner);
            }
        }
        rockets = rockets.filter(b => bullets.includes(b));   // оставляем только летящие
        for (const f of floats) { f.y -= 0.7; f.life--; }
        floats = floats.filter(f => f.life > 0);
    },
    draw() {
        for (const f of floats) {
            ctx.globalAlpha = Math.min(1, f.life / 20);
            glowText(f.text, f.x, f.y, 16, f.color);
            ctx.globalAlpha = 1;
        }
    },
    save() { return floats.map(f => [Math.round(f.x), Math.round(f.y), f.text, f.color, f.life]); },
    load(s) { floats = s.map(([x, y, text, color, life]) => ({ x, y, text, color, life })); },
});
