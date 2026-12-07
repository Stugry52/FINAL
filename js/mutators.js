// =============================================================
//  ВСТАВКА 6. mutators.js — ПРАВИЛА-МОДИФИКАТОРЫ
//  Новый файл js/mutators.js (подключить ПОСЛЕ modes.js, ПЕРЕД net.js)
//
//  Мутатор — это «правило», которое меняет игру в любом режиме:
//  темнота, гиганты, турбо... Их можно включать по несколько сразу.
//  Каждый включённый мутатор: +25% очков за убийства (рискуешь — получаешь).
//  В «Забеге дня» одно правило включается само — «правило дня».
// =============================================================

const MUTATORS = {
    dark:   { icon: '🌑', name: 'Тьма',     desc: 'видно только вокруг героев' },
    giants: { icon: '🦍', name: 'Гиганты',  desc: 'враги больше, крепче и медленнее' },
    glass:  { icon: '💥', name: 'Стекло',   desc: 'урон ×2, но жизней вдвое меньше' },
    turbo:  { icon: '⚡', name: 'Турбо',    desc: 'вся игра в 1,5 раза быстрее' },
    swarm:  { icon: '🐝', name: 'Нашествие', desc: 'каждый враг приводит друга' },
};

let MUT_ON = new Set(JSON.parse(localStorage.getItem('neon-mutators') || '[]'));   // что включил игрок
let RUN_MUTS = new Set();                                                             // что действует в этом забеге
const mut = key => RUN_MUTS.has(key);

// «Правило дня» — выбираем по той же дате, что и карту дня
const DAILY_MUT = Object.keys(MUTATORS)[Math.abs(todaySeed()) % Object.keys(MUTATORS).length];
MODES.daily.desc += ` · правило дня: ${MUTATORS[DAILY_MUT].icon} ${MUTATORS[DAILY_MUT].name}`;
refreshModeBars();

// ---------- 1. Кнопки-переключатели в меню и лобби ----------
const mutStyle = document.createElement('style');
mutStyle.textContent = `
  .mutbar { display:flex; gap:6px; justify-content:center; flex-wrap:wrap; margin:-2px 0 12px; align-items:center; }
  .mutbar span { font-size:13px; color:#8a8ab8; margin-right:4px; }
  .mutbar button { font:inherit; font-size:13px; color:#8a8ab8; background:transparent; border:1px dashed #3a3a6a;
                   border-radius:8px; padding:4px 10px; cursor:pointer; }
  .mutbar button.on { color:#ffd23f; border:1px solid #ffd23f; box-shadow:0 0 10px #ffd23f55; }`;
document.head.append(mutStyle);

const mutBars = [];
function makeMutBar(parent, before) {
    const bar = document.createElement('div');
    bar.className = 'mutbar';
    parent.insertBefore(bar, before);
    mutBars.push(bar);
    refreshMutBars();
}
function refreshMutBars() {
    for (const bar of mutBars) {
        bar.innerHTML = '<span>Правила:</span>';
        for (const [key, m] of Object.entries(MUTATORS)) {
            const b = document.createElement('button');
            b.textContent = `${m.icon} ${m.name}`;
            b.title = m.desc;                                  // подсказка при наведении
            if (MUT_ON.has(key)) b.className = 'on';
            b.onclick = () => {
                MUT_ON.has(key) ? MUT_ON.delete(key) : MUT_ON.add(key);
                localStorage.setItem('neon-mutators', JSON.stringify([...MUT_ON]));
                refreshMutBars();
            };
            bar.append(b);
        }
    }
}
makeMutBar(document.getElementById('menu'), document.querySelector('#menu .cards'));
makeMutBar(document.getElementById('lobby'), document.getElementById('lobby-start'));

// ---------- 2. Начало забега: собрать правила ----------
const startRunNoMuts = startRun;
startRun = function () {
    RUN_MUTS = new Set(MUT_ON);
    if (GAME_MODE === 'daily') RUN_MUTS.add(DAILY_MUT);
    if (typeof arenaMode !== 'undefined' && arenaMode) RUN_MUTS.delete('glass');   // на арене своё здоровье
    startRunNoMuts();
    if (mut('glass')) for (const p of players) { p.maxHp = Math.max(1, Math.ceil(p.maxHp / 2)); p.hp = Math.min(p.hp, p.maxHp); }
    if (RUN_MUTS.size) banner([...RUN_MUTS].map(k => MUTATORS[k].icon + ' ' + MUTATORS[k].name).join('  ·  '), '#ffd23f');
};

// ---------- 3. Гиганты и Нашествие: меняем появление врага ----------
let swarmCopy = false;                                  // флажок: сейчас появляется «друг» — ему друга не надо
const spawnEnemyNoMuts = spawnEnemy;
spawnEnemy = function (char, x, y) {
    const e = spawnEnemyNoMuts(char, x, y);
    if (!e) return e;
    if (mut('giants')) {
        e.r = Math.round(e.r * 1.35);
        e.hp = e.maxHp = Math.ceil(e.hp * 1.6);
        e.speed *= 0.85;
    }
    if (mut('swarm') && !swarmCopy) {
        swarmCopy = true;
        const twin = spawnEnemy(char, x + rand(-30, 30), y + rand(-30, 30));
        swarmCopy = false;
        if (twin) {
            if (blocked(twin)) { twin.x = x; twin.y = y; }   // не застрять в камне
            twin.hp = twin.maxHp = Math.max(1, Math.ceil(twin.hp * 0.6));
        }
    }
    return e;
};

// ---------- 4. Стекло: урон игроков ×2 ----------
const damageEnemyNoMuts = damageEnemy;
damageEnemy = function (e, amount, owner) {
    const fromPlayer = owner && (owner.isPlayer || (owner.owner && owner.owner.isPlayer));
    if (mut('glass') && fromPlayer) amount *= 2;
    damageEnemyNoMuts(e, amount, owner);
};

// ---------- 5. Бонус очков за каждое правило ----------
const killEnemyNoMuts = killEnemy;
killEnemy = function (e, owner) {
    const wasDead = e.dead;
    killEnemyNoMuts(e, owner);
    if (!wasDead && e.dead && RUN_MUTS.size) score += Math.round(e.points * 0.25 * RUN_MUTS.size);
};

// ---------- 6. Турбо: каждый второй кадр — лишний шаг игры ----------
let turboStep = 0;
const updateNoMuts = update;
update = function () {
    updateNoMuts();
    if (!mut('turbo') || NET.role === 'client' || state !== 'play' || paused || picking) return;
    turboStep++;
    if (turboStep % 2 === 0) updateNoMuts();          // 2 кадра + 1 лишний = в 1,5 раза быстрее
};

// ---------- 7. Тьма: чёрный слой с «дырками» света вокруг героев ----------
const darkCanvas = document.createElement('canvas');
const darkCtx = darkCanvas.getContext('2d');

MODS.push({
    draw() {
        if (!mut('dark') || !room) return;
        const pad = 64;
        const w = ROOM_W + pad * 2, h = ROOM_H + pad * 2;
        if (darkCanvas.width !== w || darkCanvas.height !== h) { darkCanvas.width = w; darkCanvas.height = h; }
        const g = darkCtx;
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, w, h);
        g.fillStyle = 'rgba(2, 2, 10, 0.94)';
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'destination-out';            // рисуем — значит СТИРАЕМ тьму
        const hole = (x, y, r) => {
            const gr = g.createRadialGradient(x, y, r * 0.35, x, y, r);
            gr.addColorStop(0, 'rgba(0,0,0,1)');
            gr.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = gr;
            g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        };
        const flicker = Math.sin(frame / 6) * 6;                    // свет чуть дрожит, как факел
        for (const p of players) if (!p.dead) hole(p.x - ROOM_X + pad, p.y - ROOM_Y + pad, 200 + flicker);
        for (const b of bullets) hole(b.x - ROOM_X + pad, b.y - ROOM_Y + pad, 46);   // пули освещают путь
        if (room.portal) hole(room.portal.x - ROOM_X + pad, room.portal.y - ROOM_Y + pad, 120);
        ctx.drawImage(darkCanvas, ROOM_X - pad, ROOM_Y - pad);
    },
    drawHud() {
        if (!RUN_MUTS.size || (state !== 'play' && state !== 'over')) return;
        const text = [...RUN_MUTS].map(k => MUTATORS[k].icon).join(' ');
        glowText(text, W - 20 - text.length * 4, H - 22, 18, '#ffd23f');   // значки правил в углу
    },
    save() { return [...RUN_MUTS]; },
    load(s) { RUN_MUTS = new Set(s); },
});

// ---------- 8. В таблице рекордов — значки правил рядом с героями ----------
const gameOverNoMuts = gameOver;
gameOver = function () {
    gameOverNoMuts();
    if (!RUN_MUTS.size || !lastRecord) return;
    const list = loadRecords();
    const mine = list.find(r => r.time === lastRecord.time);
    if (mine) { mine.heroes += ' ' + [...RUN_MUTS].map(k => MUTATORS[k].icon).join(''); saveRecords(list); showRecords(); }
};
