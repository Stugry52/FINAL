// =============================================================
//  ВСТАВКА 5. net.js — ИГРА ПО СЕТИ (одна Wi-Fi сеть, до 4 игроков).
//
//  Хост: считает весь мир, как в обычной игре, и 30 раз в секунду
//        рассылает «снимок мира» (где кто стоит, пули, враги…).
//  Клиент: ничего не считает — только рисует снимок и отправляет
//        хосту свои клавиши и мышь.
//  Почтальон между ними — server.py (запуск START_ONLINE.bat).
// =============================================================

Object.assign(NET, {
    ws: null, myId: null, myHero: null,
    sounds: [],          // звуки хоста — их повторяют клиенты
    pending: null,       // кто из сетевых игроков сейчас выбирает предмет
    lobbyTimer: 0,
});

// ---------- Подключение ----------
function netConnect(role) {
    if (!location.protocol.startsWith('http')) {
        alert('Онлайн работает, только если игра открыта через сервер.\n\n' +
              '1) Запустите START_ONLINE.bat\n2) Откройте адрес, который он покажет (http://…:8000)');
        return;
    }
    NET.role = role;
    const ws = new WebSocket(`ws://${location.host}/ws`);
    NET.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', role }));
    ws.onmessage = ev => {
        const msg = JSON.parse(ev.data);
        if (role === 'host') hostReceive(msg); else clientReceive(msg);
    };
    ws.onclose = () => {
        if (NET.role) netMessage('Связь с сервером потеряна. Проверьте, что окно START_ONLINE.bat открыто.');
        NET.role = null;
    };
}

function netSend(obj) {
    if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(obj));
}

// Хост пишет через сервер: «кому\nсообщение» (кому = all или номер)
function hostSend(to, obj) {
    if (NET.ws && NET.ws.readyState === 1) NET.ws.send(to + '\n' + JSON.stringify(obj));
}

function netMessage(text) {
    hide('pick'); hide('cards-wrap'); hide('over');
    document.getElementById('lobby-title').textContent = 'СЕТЬ';
    document.getElementById('lobby-addr').textContent = text;
    document.getElementById('lobby-list').innerHTML = '';
    document.getElementById('lobby-start').hidden = true;
    document.getElementById('lobby-hint').textContent = 'Обновите страницу (F5), чтобы начать заново';
    show('lobby');
}

// =============================================================
//  ХОСТ
// =============================================================
function hostReceive(msg) {
    if (msg.t === 'hostbusy') {
        NET.role = null;
        alert('В этой сети уже есть хост. Нажмите «Онлайн: войти».');
        return;
    }
    if (msg.t === 'welcome') {                 // сервер принял — выбираем своего героя
        hide('menu');
        players = [];
        pickQueue = [0];
        showHeroPick();
        return;
    }
    const p = players.find(q => q.net && q.netId === msg.id);
    if (msg.t === 'hero') {
        const hero = HEROES[msg.hero];
        if (!hero) return;
        if (p) {                                     // передумал — меняем героя
            Object.assign(p, createPlayer(p.index, hero), { net: true, netId: msg.id });
        } else {
            const used = players.map(q => q.index);
            const index = [1, 2, 3].find(i => !used.includes(i));
            if (index === undefined) { hostSend(msg.id, { t: 'full' }); return; }
            const np = createPlayer(index, hero);
            np.net = true;
            np.netId = msg.id;
            if (state === 'play' && room) { np.x = ROOM_X + ROOM_W / 2; np.y = ROOM_Y + ROOM_H / 2; np.invul = 120; }
            players.push(np);
            if (state === 'play') banner(`Игрок ${index + 1} присоединился!`, PLAYER_MARK[index]);
        }
        hostLobby();
    }
    if (msg.t === 'in' && p) p.netInput = msg;
    if (msg.t === 'pick' && p && NET.pending && NET.pending.p === p) {
        const u = NET.pending.choice[msg.choice];
        if (u) takeUpgrade(p, u);
        NET.pending = null;
        picking = false;
        sound(660, 0.12, 'sine', 0.08); sound(990, 0.2, 'sine', 0.08);
    }
    if (msg.t === 'leave' && p) {
        players = players.filter(q => q !== p);
        if (NET.pending && NET.pending.p === p) { NET.pending = null; picking = false; }
        if (state === 'play') banner(`Игрок ${p.index + 1} вышел`, '#9a9ad0');
        hostLobby();
    }
}

// Экран лобби у хоста: кто подключился + кнопка «Начать»
function showLobby() {
    hide('pick');
    document.getElementById('lobby-title').textContent = 'ЛОББИ — ВЫ ХОСТ';
    document.getElementById('lobby-start').hidden = false;
    document.getElementById('lobby-hint').textContent = 'Можно начинать одному — друзья смогут зайти и во время забега';
    fetch('/info').then(r => r.json()).then(info => {
        const addr = info.ips.map(ip => `http://${ip}:${info.port}`).join('  или  ');
        document.getElementById('lobby-addr').textContent = `Друзья открывают в браузере: ${addr || 'адрес из окна сервера'}`;
    }).catch(() => {});
    hostLobby();
    show('lobby');
}

function lobbyList() {
    return players.map(p => ({ index: p.index, emoji: p.emoji, name: p.name, color: p.color, host: !p.net }));
}

function renderLobby(list) {
    const box = document.getElementById('lobby-list');
    box.innerHTML = '';
    for (const p of list) {
        box.append(makeCard(p.emoji, `Игрок ${p.index + 1}`, `${p.name}${p.host ? '<br><i>хост</i>' : ''}`, PLAYER_MARK[p.index], () => {}));
    }
}

function hostLobby() {
    const list = lobbyList();
    renderLobby(list);
    hostSend('all', { t: 'lobby', list });
}

document.getElementById('lobby-start').onclick = () => {
    if (NET.role !== 'host') return;
    hide('lobby');
    startRun();
};

// Предмет выбирает сетевой игрок — карточки улетают ему
const localOpenItemPick = openItemPick;
openItemPick = function (p, filter = null) {
    if (NET.role !== 'host') return localOpenItemPick(p, filter);
    waitText = `Игрок ${p.index + 1} выбирает предмет…`;
    if (!p.net) return localOpenItemPick(p, filter);
    const choice = rollUpgrades(p, 3, filter);
    if (!choice.length) return;
    picking = true;
    NET.pending = { p, choice };
    hostSend(p.netId, { t: 'pick', choices: choice.map(cardInfo) });
};

// Звуки хоста записываем, чтобы клиенты их тоже услышали
const playSound = sound;
sound = function (...args) {
    playSound(...args);
    if (NET.role === 'host' && NET.sounds.length < 40) NET.sounds.push(args);
};

// Конец забега у хоста: «В меню» → обратно в лобби с теми же игроками
const localAgain = document.getElementById('again').onclick;
document.getElementById('again').onclick = () => {
    if (NET.role === 'client') return;
    if (NET.role !== 'host') return localAgain();
    players = players.map(p => Object.assign(createPlayer(p.index, p.hero), p.net ? { net: true, netId: p.netId } : {}));
    state = 'menu';
    room = null;
    hide('over');
    showLobby();
};

// «Снимок мира» — всё, что нужно клиенту, чтобы нарисовать кадр
const R = v => Math.round(v);
const F = v => Math.round(v * 100) / 100;
function makeSnapshot() {
    return {
        t: 's', state, paused, floor: floorNum, score, frame, shake: R(shake), tr: transition, wait: waitText,
        banner: bannerMsg && [bannerMsg.text, bannerMsg.color, bannerMsg.life],
        rooms: [...rooms.values()].map(r => [r.gx, r.gy, r.type, r.visited ? 1 : 0]),
        room: room && {
            gx: room.gx, gy: room.gy, layout: room.layout, cleared: room.cleared,
            pickups: room.pickups.map(h => [R(h.x), R(h.y)]),
            pedestals: room.pedestals.filter(s => !s.taken).map(s => [R(s.x), R(s.y)]),
            portal: room.portal && [R(room.portal.x), R(room.portal.y)],
        },
        players: players.map(p => [p.index, R(p.x), R(p.y), F(p.aim), F(p.moveAngle), p.moving ? 1 : 0, p.emoji, p.color,
            p.hp, p.maxHp, p.dead ? 1 : 0, p.invul, p.slash ? [F(p.slash.angle), p.slash.life] : 0, p.whirl ? 1 : 0,
            R(p.reach), p.tank ? 1 : 0, F(p.shieldArc), p.flame ? 1 : 0, R(p.fuel), p.fuelMax, p.net ? p.netId : 0, p.kills, p.name,
            R(p.ultMeter || 0), p.gojo ? 1 : 0, R(p.infinity || 0)]),
        enemies: enemies.map(e => [R(e.x), R(e.y), e.r, e.color, e.flash, e.burn > 0 ? 1 : 0, e.spawn, e.boss ? 1 : 0,
            R(e.wobble || 0), e.behavior === 'shooter' ? 1 : 0, Math.ceil(e.hp), e.maxHp, e.char || '', e.elite ? 1 : 0]),
        bullets: bullets.map(b => [R(b.x), R(b.y), R(b.r), b.color, b.spin ? 1 : 0, F(b.rot)]),
        eb: enemyBullets.map(b => [R(b.x), R(b.y), b.r, b.color]),
        clones: clones.map(c => [R(c.x), R(c.y), c.r, c.life, c.owner.color, c.owner.index]),
        allies: allies.map(a => [R(a.x), R(a.y), a.r, a.color, a.char || '']),
        parts: particles.slice(-220).map(p => [R(p.x), R(p.y), p.color, R(p.life), p.size]),
        sounds: NET.sounds.splice(0),
        mods: MODS.map(m => (m.save ? m.save() : 0)),      // эффекты модов (Годжо, бомбы…)
        over: state === 'over' ? { floor: floorNum, score, kills: players.map(p => `${p.emoji} ${p.kills}`).join('   ') } : null,
    };
}

setInterval(() => {
    if (NET.role !== 'host') return;
    if (!picking) waitText = null;
    if (state === 'play' || state === 'over') {
        hostSend('all', makeSnapshot());
    } else if (++NET.lobbyTimer % 30 === 0) {
        hostSend('all', { t: 'lobby', list: lobbyList() });
    }
}, 33);

// =============================================================
//  КЛИЕНТ
// =============================================================
function clientReceive(msg) {
    if (msg.t === 'welcome') {
        NET.myId = msg.id;
        hide('menu');
        showClientHeroPick();
    }
    if (msg.t === 'hostready' && NET.myHero !== null) netSend({ t: 'hero', hero: NET.myHero });
    if (msg.t === 'full') netMessage('В игре уже 4 игрока — мест нет.');
    if (msg.t === 'hostgone') netMessage('Хост вышел из игры.');
    if (msg.t === 'lobby' && state !== 'play') {
        state = 'menu';
        hide('over');
        if (NET.myHero === null) return;             // ещё выбирает героя
        document.getElementById('lobby-title').textContent = 'ЛОББИ';
        document.getElementById('lobby-addr').textContent = 'Вы подключены!';
        document.getElementById('lobby-start').hidden = true;
        document.getElementById('lobby-hint').textContent = 'Ждём, когда хост начнёт забег…';
        renderLobby(msg.list);
        show('lobby');
    }
    if (msg.t === 'pick') {                          // мне выпал пьедестал
        const title = document.getElementById('cards-title');
        title.textContent = 'ВЫБЕРИ ПРЕДМЕТ';
        title.style.color = '#ffd23f';
        const box = document.getElementById('cards');
        box.innerHTML = '';
        msg.choices.forEach(([icon, name, desc, color], i) => {
            box.append(makeCard(icon, name, desc, color || '#ffd23f', () => {
                netSend({ t: 'pick', choice: i });
                hide('cards-wrap');
            }));
        });
        show('cards-wrap');
    }
    if (msg.t === 's' && NET.myHero !== null) applySnapshot(msg);   // пока выбираем героя — не мешаем
}

function showClientHeroPick() {
    const title = document.getElementById('pick-title');
    title.textContent = 'ВЫБЕРИ ГЕРОЯ — ИГРА ПО СЕТИ';
    title.style.color = '#ffd23f';
    const box = document.getElementById('heroes');
    box.innerHTML = '';
    HEROES.forEach((h, i) => {
        const stats = `${h.desc}<br>❤ ${h.hp} · 👟 ${h.speed}<br><i>автор: ${h.author || '—'}</i>`;
        box.append(makeCard(h.emoji, h.name, stats, h.color, () => {
            NET.myHero = i;
            netSend({ t: 'hero', hero: i });
            hide('pick');
            document.getElementById('lobby-title').textContent = 'ЛОББИ';
            document.getElementById('lobby-addr').textContent = 'Вы подключены!';
            document.getElementById('lobby-list').innerHTML = '';
            document.getElementById('lobby-start').hidden = true;
            document.getElementById('lobby-hint').textContent = 'Ждём, когда хост начнёт забег…';
            show('lobby');
        }));
    });
    show('pick');
}

// Разворачиваем снимок обратно в обычные переменные игры — и draw() рисует как у хоста
function applySnapshot(s) {
    const wasPlaying = state === 'play';
    state = s.state; paused = s.paused; floorNum = s.floor; score = s.score; frame = s.frame;
    shake = s.shake; transition = s.tr; waitText = s.wait;
    bannerMsg = s.banner ? { text: s.banner[0], color: s.banner[1], life: s.banner[2] } : null;

    rooms = new Map();
    for (const [gx, gy, type, visited] of s.rooms) {
        rooms.set(roomKey(gx, gy), { gx, gy, type, visited: !!visited, cleared: true,
                                     layout: EMPTY_LAYOUT, pickups: [], pedestals: [], portal: null });
    }
    if (s.room) {
        setRoomSize(s.room.layout[0].length, s.room.layout.length);   // арена бывает больше обычной комнаты
        room = rooms.get(roomKey(s.room.gx, s.room.gy));
        Object.assign(room, {
            layout: s.room.layout, cleared: s.room.cleared,
            pickups: s.room.pickups.map(([x, y]) => ({ x, y })),
            pedestals: s.room.pedestals.map(([x, y]) => ({ x, y, taken: false })),
            portal: s.room.portal && { x: s.room.portal[0], y: s.room.portal[1] },
        });
    }
    players = s.players.map(a => ({
        index: a[0], x: a[1], y: a[2], aim: a[3], moveAngle: a[4], moving: !!a[5], emoji: a[6], color: a[7],
        hp: a[8], maxHp: a[9], dead: !!a[10], invul: a[11], slash: a[12] ? { angle: a[12][0], life: a[12][1] } : null,
        whirl: !!a[13], reach: a[14], tank: !!a[15], shieldArc: a[16], flame: !!a[17], fuel: a[18], fuelMax: a[19],
        netId: a[20], kills: a[21], name: a[22], r: 14, ultMeter: a[23], gojo: !!a[24], infinity: a[25],
    }));
    enemies = s.enemies.map(a => ({ x: a[0], y: a[1], r: a[2], color: a[3], flash: a[4], burn: a[5], spawn: a[6],
        boss: !!a[7], wobble: a[8], behavior: a[9] ? 'shooter' : '', hp: a[10], maxHp: a[11], char: a[12], elite: !!a[13] }));
    bullets = s.bullets.map(a => ({ x: a[0], y: a[1], r: a[2], color: a[3], spin: !!a[4], rot: a[5] }));
    enemyBullets = s.eb.map(a => ({ x: a[0], y: a[1], r: a[2], color: a[3] }));
    clones = s.clones.map(a => ({ x: a[0], y: a[1], r: a[2], life: a[3], owner: players.find(p => p.index === a[5]) || { color: a[4] } }));
    allies = s.allies.map(a => ({ x: a[0], y: a[1], r: a[2], color: a[3], char: a[4] }));
    particles = s.parts.map(a => ({ x: a[0], y: a[1], color: a[2], life: a[3], size: a[4] }));
    for (const args of s.sounds) playSound(...args);
    (s.mods || []).forEach((data, i) => { if (data && MODS[i] && MODS[i].load) MODS[i].load(data); });

    if (state === 'play' && !wasPlaying) { hide('lobby'); hide('over'); hide('pick'); hide('menu'); }
    if (state === 'over' && s.over) {
        document.getElementById('over-floor').textContent = s.over.floor;
        document.getElementById('over-score').textContent = s.over.score;
        document.getElementById('over-kills').textContent = s.over.kills;
        document.getElementById('again').hidden = true;
        show('over');
    }
}

// Короткие нажатия (клик, Q, Пробел) запоминаем до отправки, чтобы не потерялись между кадрами
const latch = { alt: false, ult1: false, ult2: false };
canvas.addEventListener('mousedown', e => { if (e.button === 2) latch.alt = true; });
addEventListener('keydown', e => { if (e.code === 'KeyQ') latch.ult1 = true; if (e.code === 'Space') latch.ult2 = true; });

// Клиент 30 раз в секунду отправляет хосту свои клавиши и мышь
setInterval(() => {
    if (NET.role !== 'client' || state !== 'play') return;
    let mx = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0);
    let my = ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0);
    const me = players.find(p => p.netId === NET.myId);
    const wm = worldMouse();
    let aim = me ? Math.atan2(wm.y - me.y, wm.x - me.x) : 0;
    let atk = mouse.down;
    let alt = mouse.right || latch.alt, ult1 = !!keys.KeyQ || latch.ult1, ult2 = !!keys.Space || latch.ult2;
    latch.alt = latch.ult1 = latch.ult2 = false;
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const pad = pads.length ? readPad(pads[0].index) : null;
    if (pad) {
        if (pad.mx || pad.my) { mx = pad.mx; my = pad.my; }
        if (pad.ax || pad.ay) { aim = Math.atan2(pad.ay, pad.ax); atk = true; }
        alt = alt || pad.alt; ult1 = ult1 || pad.ult1; ult2 = ult2 || pad.ult2;
    }
    netSend({ t: 'in', mx, my, aim: Math.round(aim * 100) / 100, atk, alt, ult1, ult2 });
}, 33);

// Кнопки меню
document.getElementById('mode3').onclick = () => netConnect('host');
document.getElementById('mode4').onclick = () => netConnect('client');
