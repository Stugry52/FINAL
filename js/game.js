// =============================================================
//  game.js — ГЛАВНЫЙ ЦИКЛ: меню, враги, урон, предметы, табло.
// =============================================================

let enemies = [];
let score = 0;
let state = 'menu';          // menu → play → over
let paused = false;          // пауза (P или Esc)
let picking = false;         // открыт выбор предмета
let transition = 0;          // затемнение при входе в комнату
let bannerMsg = null;
let frame = 0;
let best = Number(localStorage.getItem('neon-dungeon-best')) || 0;

// Моды: свои фичи можно подключать, не трогая этот файл.
// MODS.push({ update() { … }, draw() { … } }) — игра будет вызывать их каждый кадр
const MODS = [];

// Сеть (заполняет net.js): role = null | 'host' | 'client'
const NET = { role: null };
let waitText = null;         // «Игрок 2 выбирает предмет…» поверх игры

// =============================================================
//  МЕНЮ: сколько игроков → выбор героев
// =============================================================
let pickQueue = [];          // кто ещё выбирает героя

function show(id) { document.getElementById(id).hidden = false; }
function hide(id) { document.getElementById(id).hidden = true; }

function makeCard(icon, title, text, color, onPick) {
    const card = document.createElement('button');
    card.className = 'card';
    card.style.borderColor = color;
    card.innerHTML = `<div class="icon">${icon}</div><b>${title}</b><small>${text}</small>`;
    card.onclick = ev => { card.blur(); onPick(ev); };   // blur — чтобы Пробел потом не «нажимал» карточку
    return card;
}

function openMenu() {
    state = 'menu';
    hide('over'); hide('pick'); hide('cards-wrap'); picking = false;
    show('menu');
    document.getElementById('best').textContent = best;
}

function chooseMode(count) {
    hide('menu');
    players = [];
    pickQueue = count === 2 ? [0, 1] : [0];
    showHeroPick();
}

function showHeroPick() {
    const index = pickQueue[0];
    const title = document.getElementById('pick-title');
    title.textContent = `ИГРОК ${index + 1} — ВЫБЕРИ ГЕРОЯ`;
    title.style.color = PLAYER_MARK[index];
    const box = document.getElementById('heroes');
    box.innerHTML = '';
    for (const h of HEROES) {
        const stats = `${h.desc}<br>❤ ${h.hp} · 👟 ${h.speed}<br><i>автор: ${h.author || '—'}</i>`;
        box.append(makeCard(h.emoji, h.name, stats, h.color, () => {
            players.push(createPlayer(index, h));
            pickQueue.shift();
            if (pickQueue.length) showHeroPick();
            else if (NET.role === 'host') showLobby();
            else startRun();
        }));
    }
    show('pick');
}

function startRun() {
    hide('pick');
    score = 0;
    floorNum = 1;
    particles = [];
    generateFloor();
    enterRoom(getRoom(4, 4), null);
    state = 'play';
    paused = false;
    banner('ЭТАЖ 1', floorColor());
}

// =============================================================
//  УРОН ВРАГАМ (пуля, меч, огонь, таран, союзник — всё сюда)
// =============================================================
function damageEnemy(e, amount, owner) {
    if (e.dead || amount <= 0) return;
    if (e.proxyOf && (e.proxyOf === owner || (owner && e.proxyOf === owner.owner))) return;   // арена: себя не бьём
    e.hp -= amount;
    e.flash = 4;
    if (owner && owner.onDealDamage) owner.onDealDamage(owner, amount, e);   // e — кого ранили
    if (e.hp <= 0) killEnemy(e, owner);
    else if (Math.random() < 0.5) sound(300, 0.04, 'triangle', 0.03);
}

function killEnemy(e, owner) {
    if (e.dead) return;                          // уже убит (например, критом в тот же миг)
    e.dead = true;
    score += e.points;
    if (owner && owner.isPlayer) owner.kills++;
    explode(e.x, e.y, e.color, e.boss ? 80 : 18, e.boss ? 10 : 5);
    shake = Math.max(shake, e.boss ? 25 : 5);
    sound(140, 0.15, 'sawtooth', 0.05);
    if (e.onDeath) e.onDeath(e, owner);               // у врага может быть своя «смерть» (вставка 1)
    if (e.boss) { bossDefeated(e); return; }
    if (owner && owner.isPlayer && owner.mindControl && !owner.dead && Math.random() < owner.hypnoChance) {
        hypnotize(e, owner);
    }
}

function bossDefeated(b) {
    banner(`${BOSS.name}: ПОБЕДА!`, '#ffe600');
    sound(220, 0.6, 'square', 0.06); sound(330, 0.8, 'square', 0.06); sound(440, 1, 'square', 0.06);
    enemyBullets = [];
    for (const e of enemies) if (!e.boss) e.dead = true;          // свита исчезает
    const cx = ROOM_X + ROOM_W / 2, cy = ROOM_Y + ROOM_H / 2;
    room.portal = { x: cx, y: cy + 60 };
    players.forEach((p, i) => room.pedestals.push({ x: cx + (i - (players.length - 1) / 2) * 140, y: cy - 70, taken: false }));
}

// =============================================================
//  ОБНОВЛЕНИЕ
// =============================================================
function updateEnemies() {
    for (const e of enemies) {
        if (e.dead) continue;
        if (e.spawn > 0) { e.spawn--; continue; }      // ещё «появляется»
        if (e.stun > 0) { e.stun--; if (e.flash > 0) e.flash--; continue; }   // оглушён — стоит
        if (e.flash > 0) e.flash--;
        e.wobble = 0;
        const target = nearestPlayer(e);
        if (e.boss) updateBoss(e);
        else if (BEHAVIORS[e.behavior]) BEHAVIORS[e.behavior](e, target);
        // страховка: враг никогда не вылетает за стены
        e.x = clamp(e.x, ROOM_X + e.r, ROOM_X + ROOM_W - e.r);
        e.y = clamp(e.y, ROOM_Y + e.r, ROOM_Y + ROOM_H - e.r);
    }
    enemies = enemies.filter(e => !e.dead);
}

function updateBullets() {
    for (const b of bullets) {
        const ox = b.x, oy = b.y;
        b.x += b.vx; b.y += b.vy;
        if (b.spin) b.rot += 0.35;
        if (bulletBlocked(b)) {
            if (b.bounce > 0) {                            // рикошет (идея Метателя)
                b.bounce--;
                const hitX = bulletBlocked({ x: b.x, y: oy }), hitY = bulletBlocked({ x: ox, y: b.y });
                if (hitX || !hitY) b.vx = -b.vx;
                if (hitY || !hitX) b.vy = -b.vy;
                b.x = ox; b.y = oy;
                b.hit = [];
            } else {
                b.dead = true;
                explode(b.x, b.y, b.color, 3, 2);
                continue;
            }
        }
        for (const e of enemies) {
            if (b.dead || e.dead || e.spawn > 0 || b.hit.includes(e)) continue;
            if (e.proxyOf && e.proxyOf === b.owner) continue;          // арена: своя пуля сквозь себя
            if (dist(b, e) < b.r + e.r) {
                b.hit.push(e);
                if (b.pierce > 0) b.pierce--; else b.dead = true;
                damageEnemy(e, b.damage, b.owner);
            }
        }
    }
    bullets = bullets.filter(b => !b.dead);
}

function updateEnemyBullets() {
    for (const b of enemyBullets) {
        b.x += b.vx; b.y += b.vy;
        if (bulletBlocked(b)) { b.dead = true; continue; }
        for (const p of livingPlayers()) {
            if (dist(b, p) < b.r + p.r - 3) { b.dead = true; hurtPlayer(p); }
        }
    }
    enemyBullets = enemyBullets.filter(b => !b.dead);
}

// Комната зачищена: открываем двери, оживляем павших, иногда сердечко
function checkRoomClear() {
    if (room.cleared || enemies.length > 0) return;
    room.cleared = true;
    sound(520, 0.15, 'triangle', 0.06); sound(780, 0.25, 'triangle', 0.06);
    for (const p of players) {
        if (p.dead) { p.dead = false; p.hp = 2; p.invul = 90; explode(p.x, p.y, p.color, 30); }
    }
    const luck = Math.max(...players.map(p => p.luck));
    if (room.type === 'normal' && Math.random() < 0.3 + luck) {
        room.pickups.push({ type: 'heart', x: ROOM_X + ROOM_W / 2, y: ROOM_Y + ROOM_H / 2 });
    }
}

// Сердечки, пьедесталы с предметами, портал на следующий этаж
function updatePickups() {
    for (const p of livingPlayers()) {
        for (const h of room.pickups) {
            if (!h.taken && p.hp < p.maxHp && dist(p, h) < p.r + 14) {
                h.taken = true; p.hp++;
                explode(h.x, h.y, '#ff2e55', 15); sound(880, 0.15, 'sine', 0.06);
            }
        }
        for (const s of room.pedestals) {
            if (!s.taken && dist(p, s) < p.r + 24) { s.taken = true; openItemPick(p); return; }
        }
        if (room.portal && dist(p, room.portal) < p.r + 30) { nextFloor(); return; }
    }
    room.pickups = room.pickups.filter(h => !h.taken);
}

function openItemPick(p, filter = null) {
    const choice = rollUpgrades(p, 3, filter);
    if (!choice.length) return;
    picking = true;
    mouse.down = false;
    const title = document.getElementById('cards-title');
    title.textContent = `ИГРОК ${p.index + 1} — ВЫБЕРИ ПРЕДМЕТ`;
    title.style.color = p.color;
    const box = document.getElementById('cards');
    box.innerHTML = '';
    for (const u of choice) {
        box.append(makeCard(...cardInfo(u), () => {
            takeUpgrade(p, u);
            hide('cards-wrap');
            picking = false;
            sound(660, 0.12, 'sine', 0.08); sound(990, 0.2, 'sine', 0.08);
        }));
    }
    show('cards-wrap');
    sound(520, 0.3, 'triangle', 0.07);
}

function nextFloor() {
    floorNum++;
    for (const p of players) {
        if (p.dead) { p.dead = false; p.hp = 2; }
        else p.hp = Math.min(p.maxHp, p.hp + 1);
    }
    generateFloor();
    enterRoom(getRoom(4, 4), null);
    banner(`ЭТАЖ ${floorNum}`, floorColor());
    sound(330, 0.3, 'triangle', 0.07); sound(660, 0.5, 'triangle', 0.07);
}

function gameOver() {
    state = 'over';
    if (floorNum > best) { best = floorNum; localStorage.setItem('neon-dungeon-best', best); }
    document.getElementById('over-floor').textContent = floorNum;
    document.getElementById('over-score').textContent = score;
    document.getElementById('over-kills').textContent = players.map(p => `${p.emoji} ${p.kills}`).join('   ');
    show('over');
    sound(220, 0.6, 'square', 0.06); sound(110, 0.9, 'square', 0.06);
}

function banner(text, color) { bannerMsg = { text, color, life: 120 }; }

function update() {
    if (NET.role === 'client') return;           // у клиента мир считает хост
    if (state !== 'play' || paused || picking) return;
    frame++;
    if (transition > 0) transition--;
    for (const p of players) updatePlayer(p);
    updateBullets();
    updateEnemies();
    updateEnemyBullets();
    updateClones();
    updateAllies();
    updateBurn();
    enemyContacts();
    checkRoomClear();
    updatePickups();
    if (state === 'play') checkDoors();
    for (const m of MODS) if (m.update) m.update();
    updateParticles();
    if (bannerMsg && --bannerMsg.life <= 0) bannerMsg = null;
}

// =============================================================
//  РИСОВАНИЕ
// =============================================================
// «Розетка» рисования врага: color — уже с учётом вспышки и горения
function drawEnemyBody(e, x, y, color) {
    glowCircle(x, y, e.r, color);
    glowCircle(x, y, e.r * 0.55, '#06060f', 0);
    if (e.boss) drawEmoji(BOSS.emoji, x, y, 40);
    if (e.behavior === 'shooter') glowCircle(x, y, 3, '#ffffff', 0);
}

function draw() {
    if (!room) { ctx.fillStyle = '#05050d'; ctx.fillRect(0, 0, W, H); return; }
    for (const m of MODS) if (m.camera) m.camera();          // мод может двигать камеру (арена)
    ctx.fillStyle = '#0b0b1f'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.translate(camera.ox, camera.oy);
    ctx.scale(camera.zoom, camera.zoom);
    drawRoom();

    // Сердечки, пьедесталы, портал
    for (const h of room.pickups) drawEmoji('❤️', h.x, h.y + Math.sin(frame / 10) * 3, 24);
    for (const s of room.pedestals) {
        if (s.taken) continue;
        ctx.fillStyle = '#1b1b3a'; ctx.fillRect(s.x - 22, s.y + 6, 44, 18);
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.strokeRect(s.x - 22, s.y + 6, 44, 18);
        drawEmoji('🎁', s.x, s.y - 8 + Math.sin(frame / 12) * 4, 30);
    }
    if (room.portal) {
        const pr = 30 + Math.sin(frame / 8) * 4;
        ctx.strokeStyle = '#3dff8a'; ctx.lineWidth = 4; ctx.shadowColor = '#3dff8a'; ctx.shadowBlur = 25;
        ctx.beginPath(); ctx.arc(room.portal.x, room.portal.y, pr, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(room.portal.x, room.portal.y, pr * 0.55, frame / 10, frame / 10 + 4); ctx.stroke();
        ctx.shadowBlur = 0;
    }

    // Враги
    for (const e of enemies) {
        const wob = e.wobble ? rand(-e.wobble, e.wobble) : 0;
        if (e.spawn > 0) {                                   // появляются из вспышки
            ctx.globalAlpha = 1 - e.spawn / 60;
            glowCircle(e.x, e.y, e.r * (1 - e.spawn / 70), e.color);
            ctx.globalAlpha = 1;
            continue;
        }
        const color = e.flash > 0 ? '#ffffff' : e.burn > 0 && frame % 10 < 5 ? '#ff6a00' : e.color;
        drawEnemyBody(e, e.x + wob, e.y + wob, color);
    }

    for (const m of MODS) if (m.draw) m.draw();
    drawBullets();
    drawPlayers();
    drawParticles();
    ctx.restore();

    drawHud();
    for (const m of MODS) if (m.drawHud) m.drawHud();       // надписи модов поверх, без камеры
    const boss = enemies.find(e => e.boss);
    if (boss && boss.spawn <= 0) drawBossBar(boss);

    if (bannerMsg) {
        ctx.globalAlpha = Math.min(1, bannerMsg.life / 30);
        glowText(bannerMsg.text, W / 2, H / 2 - 40, 56, bannerMsg.color);
        ctx.globalAlpha = 1;
    }
    if (transition > 0) {
        ctx.fillStyle = `rgba(0,0,0,${transition / 18})`;
        ctx.fillRect(0, 0, W, H);
    }
    if (waitText) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, H / 2 - 40, W, 80);
        glowText(waitText, W / 2, H / 2, 30, '#ffd23f');
    }
    if (paused) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
        glowText('ПАУЗА', W / 2, H / 2, 64, '#ffffff');
        glowText('P или Esc — продолжить', W / 2, H / 2 + 50, 20, '#9a9ad0');
    }
}

// Табло: сердечки игроков, этаж, очки, мини-карта
function drawHud() {
    const rowH = players.length > 2 ? 17 : 30, size = players.length > 2 ? 14 : 18;
    players.forEach((p, i) => {
        const y = (players.length > 2 ? 12 : 22) + i * rowH;
        drawEmoji(p.emoji, 22, y, size);
        ctx.font = size + 'px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        if (players.length > 1) { ctx.fillStyle = PLAYER_MARK[p.index]; ctx.fillText(String(p.index + 1), 4, y + 1); }
        for (let h = 0; h < p.maxHp; h++) {
            ctx.fillStyle = h < p.hp ? '#ff2e55' : '#3a2030';
            ctx.fillText('♥', 40 + h * (size - 1), y + 1);
        }
        ctx.textBaseline = 'alphabetic';
        const isMe = (NET.role === 'client' && p.netId === NET.myId) || (NET.role === 'host' && !p.net);
        if (isMe) glowText('ты', 40 + p.maxHp * (size - 1) + 6, y, 12, PLAYER_MARK[p.index], 'left');
        if (p.dead) glowText('пал — оживёт после зачистки', 70 + p.maxHp * (size - 1), y, 12, '#9a9ad0', 'left');
    });
    glowText(`ЭТАЖ ${floorNum}  ·  очки ${score}`, W / 2, 20, 20, floorColor());
    drawMinimap();
}

// =============================================================
//  ЗАПУСК
// =============================================================
addEventListener('keydown', e => {
    if ((e.code === 'KeyP' || e.code === 'Escape') && state === 'play' && !picking) paused = !paused;
});
document.getElementById('mode1').onclick = () => chooseMode(1);
document.getElementById('mode2').onclick = () => chooseMode(2);
document.getElementById('again').onclick = openMenu;
// Кнопки онлайна оживут, когда подключим js/net.js (вставка 5)
document.getElementById('mode3').onclick = document.getElementById('mode4').onclick =
    () => alert('Игра по сети появится после вставки 5 (файл js/net.js)');

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}
openMenu();
loop();
