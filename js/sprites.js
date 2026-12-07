// =============================================================
//  ВСТАВКА 1. sprites.js — ДВИЖОК СПРАЙТОВ + ПОЛ, СТЕНЫ, КАМНИ
//  Спрайт (картинка из пикселей) мы рисуем... буквами!
//  Каждая строка — ряд пикселей, каждая буква — цвет из палитры,
//  точка — прозрачный пиксель. Как карты комнат, только для картинок.
//  Движок сам обводит спрайт тёмным контуром и запоминает готовые
//  картинки (кэш), чтобы не рисовать их заново 60 раз в секунду.
// =============================================================

const OUTLINE = '#07070f';                 // цвет обводки

// ---------- Цвета: темнее / светлее / смесь ----------
function hexToRgb(hex) {
    const n = parseInt(hex.slice(1, 7), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
const shade = (hex, k) => rgbToHex(hexToRgb(hex).map(v => v * k));                 // k < 1 темнее, k > 1 светлее
const mix = (a, b, t) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * t)); };

// ---------- Сборка спрайта из строк ----------
// rows — массив строк, pal — { буква: цвет }. Возвращает маленький холст с картинкой.
function makeSprite(rows, pal, outline = true) {
    const h = rows.length, w = Math.max(...rows.map(r => r.length));
    const cv = document.createElement('canvas');
    cv.width = w + 2; cv.height = h + 2;                     // +1 пиксель с каждой стороны для обводки
    const g = cv.getContext('2d');
    const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== undefined && rows[y][x] !== '.' && pal[rows[y][x]];
    if (outline) {
        g.fillStyle = OUTLINE;
        for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++)
            if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) g.fillRect(x + 1, y + 1, 1, 1);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!solid(x, y)) continue;
        g.fillStyle = pal[rows[y][x]];
        g.fillRect(x + 1, y + 1, 1, 1);
    }
    return cv;
}

// Белый силуэт спрайта — для вспышки при попадании
function whiteSprite(cv) {
    const w = document.createElement('canvas');
    w.width = cv.width; w.height = cv.height;
    const g = w.getContext('2d');
    g.drawImage(cv, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w.width, w.height);
    return w;
}

// Кэш: готовые картинки по ключу. Собираем один раз — рисуем сколько угодно
const spriteCache = new Map();
function cachedSprite(key, build) {
    if (!spriteCache.has(key)) spriteCache.set(key, build());
    return spriteCache.get(key);
}

// Нарисовать спрайт: центр в (x, y), увеличение scale, поворот rot, отражение flip
function drawSprite(cv, x, y, scale, opt = {}) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (opt.rot) ctx.rotate(opt.rot);
    ctx.scale(opt.flip ? -scale : scale, opt.flipY ? -scale : scale);
    ctx.imageSmoothingEnabled = false;                        // пиксели остаются чёткими квадратиками
    if (opt.alpha !== undefined) ctx.globalAlpha *= opt.alpha;
    ctx.drawImage(cv, -(opt.ax ?? cv.width / 2), -(opt.ay ?? cv.height / 2));
    ctx.restore();
}

// Неоновая «подсветка» под ногами — чтобы спрайты остались в стиле игры
function underGlow(x, y, w, color) {
    ctx.save();
    ctx.globalAlpha *= 0.45;
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

// Случайное число от координат — одно и то же для одной клетки (камни и плитки не «мигают»)
function cellHash(c, r, k = 0) {
    let h = (c * 374761393 + r * 668265263 + k * 2246822519) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// =============================================================
//  ПОЛ И СТЕНЫ: плитки рисуются один раз в картинку-«холст» комнаты
// =============================================================
const FLOOR_PX = 16;                                          // 16×16 пикселей на клетку (×4 = 64)
let floorCache = { key: '', cv: null };

function buildFloor(color) {
    const pad = 8;                                            // стены: 8 пикселей = 32 px на экране
    const cv = document.createElement('canvas');
    cv.width = COLS * FLOOR_PX + pad * 2; cv.height = ROWS * FLOOR_PX + pad * 2;
    const g = cv.getContext('2d');
    // стены — кирпичи
    const brick = mix('#1a1a2e', color, 0.10), brickDark = shade(brick, 0.6), brickLight = shade(brick, 1.35);
    g.fillStyle = brickDark; g.fillRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < cv.height; y += 4) for (let x = -((y / 4) % 2) * 4; x < cv.width; x += 8) {
        g.fillStyle = cellHash(x, y) < 0.5 ? brick : shade(brick, 1.12);
        g.fillRect(x + 1, y + 1, 7, 3);
        g.fillStyle = brickLight; g.fillRect(x + 1, y + 1, 7, 1);
    }
    // пол — плитки с шумом, трещинами и швами
    const base = mix('#14142a', color, 0.07);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const ox = pad + c * FLOOR_PX, oy = pad + r * FLOOR_PX;
        const tone = 0.9 + cellHash(c, r) * 0.2;              // плитки чуть разного оттенка
        g.fillStyle = shade(base, tone); g.fillRect(ox, oy, FLOOR_PX, FLOOR_PX);
        for (let i = 0; i < 14; i++) {                        // крапинки
            const px = Math.floor(cellHash(c, r, i) * 16), py = Math.floor(cellHash(c, r, i + 50) * 16);
            g.fillStyle = shade(base, cellHash(c, r, i + 99) < 0.5 ? 0.75 : 1.3);
            g.fillRect(ox + px, oy + py, 1, 1);
        }
        if (cellHash(c, r, 7) < 0.18) {                       // трещина
            g.fillStyle = shade(base, 0.55);
            let px = 3 + Math.floor(cellHash(c, r, 8) * 8), py = 2;
            for (let k = 0; k < 9; k++) { g.fillRect(ox + px, oy + py, 1, 1); py++; px += cellHash(c, r, k + 20) < 0.5 ? -1 : 1; px = clamp(px, 1, 14); }
        }
        if (cellHash(c, r, 9) < 0.07) {                       // светящаяся руна в цвет этажа
            g.fillStyle = shade(color, 0.6);
            g.fillRect(ox + 7, oy + 5, 2, 1); g.fillRect(ox + 6, oy + 6, 4, 1);   // ромбик
            g.fillRect(ox + 5, oy + 7, 6, 1); g.fillRect(ox + 6, oy + 8, 4, 1); g.fillRect(ox + 7, oy + 9, 2, 1);
        }
        g.fillStyle = shade(base, 0.6);                       // швы между плитками
        g.fillRect(ox, oy + FLOOR_PX - 1, FLOOR_PX, 1); g.fillRect(ox + FLOOR_PX - 1, oy, 1, FLOOR_PX);
        g.fillStyle = shade(base, 1.25);
        g.fillRect(ox, oy, FLOOR_PX - 1, 1);
    }
    // тень от стен на полу
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(pad, pad, COLS * FLOOR_PX, 2); g.fillRect(pad, pad, 2, ROWS * FLOOR_PX);
    return cv;
}

drawFloor = function (color) {
    const key = `${room.gx},${room.gy},${floorNum},${color},${COLS}x${ROWS}`;
    if (floorCache.key !== key) floorCache = { key, cv: buildFloor(color) };
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(floorCache.cv, ROOM_X - 32, ROOM_Y - 32, ROOM_W + 64, ROOM_H + 64);
};

// =============================================================
//  КАМНИ: два варианта — гладкий и с мхом/трещинами
// =============================================================
const ROCK_ART = [
    [
        '..bbbbbbbbbb..',
        '.baaaaaaaaaabb',
        'baabbbbbbbbbbc',
        'babbbbbbbbbbcc',
        'babbbbbbbdbbcc',
        'babbbbbbdbbbcc',
        'babbbbbbbbbbcc',
        'babbdbbbbbbbcc',
        'babbbdbbbbbbcc',
        'babbbbbbbbbbcc',
        'babbbbbbbbbbcc',
        'bbcccccccccccd',
        '.bccccccccccdd',
        '..dddddddddd..',
    ],
    [
        '..bbbbbbbbbb..',
        '.bammaaaaaaabb',
        'bamMmbbbbbbbbc',
        'bambbbbbbbbbcc',
        'babbbbbdbbbbcc',
        'babbbbdbbbbbcc',
        'babbbbbdbbbbcc',
        'babbbbbbdbbbcc',
        'babbbbbbbbbmcc',
        'babbbbbbbbmMmc',
        'babbbbbbbbbmcc',
        'bbcccccccccccd',
        '.bccccccccccdd',
        '..dddddddddd..',
    ],
];

drawRock = function (c, r, color) {
    const v = cellHash(c, r, 3) < 0.6 ? 0 : 1;
    const cv = cachedSprite(`rock${v}${color}`, () => makeSprite(ROCK_ART[v], {
        a: mix('#6a6a90', color, 0.15), b: mix('#40405e', color, 0.08), c: '#2a2a44', d: '#18182c',
        m: shade(color, 0.55), M: color,                       // мох светится цветом этажа
    }));
    drawSprite(cv, ROOM_X + c * TILE + TILE / 2, ROOM_Y + r * TILE + TILE / 2, 4);
};

// =============================================================
//  ВСТАВКА 2. КОНСТРУКТОР ГЕРОЕВ (в конец sprites.js)
//  Герой собирается из деталей, как кукла:
//    голова (HEADS) + тело (BODIES) + оружие (WEAPONS) + цвета (палитра).
//  Буквы в рисунках — это РОЛИ цвета, а не сами цвета:
//    H/h — шапка или волосы (светлый/тёмный)   S/s — кожа    E — глаза
//    C/c — одежда            A — пояс, отделка   L — штаны    B — обувь
//    W — металл/белое        V — забрало         M — маска    G — очки
//  Поэтому одну и ту же голову можно покрасить для разных героев.
//  Тело смотрит ВПРАВО; если герой целится влево — отражаем.
// =============================================================

// Головы: 6 строк × 12 пикселей
const HEADS = {
    hair:    ['...hHHHHH...', '..hHHHHHHHH.', '..hHHHHHHHH.', '..hHHSSSSSS.', '..hHSSSESSE.', '...hSSSSSSs.'],
    helmet:  ['...hHHHHH...', '..hHHHHHHHH.', '..hHHHHHHHH.', '..hHHVVVVVV.', '..hHHVEVVEV.', '...hHHHHHHh.'],
    hood:    ['....hHHHH...', '...hHHHHHH..', '..hHHHHHHHH.', '..hHHssssSH.', '..hHsSSESEH.', '..hHHsSSSHH.'],
    hat:     ['.......hH...', '.....hHHH...', '....hHHHHH..', '.hHHHHHHHHHH', '..hSSSSESSE.', '...sSSSSSSs.'],
    bandana: ['...hhhhhh...', '..hhhhhhhhh.', 'HHHHHHHHHHH.', 'HHhSSSSSSSS.', '.HhSSSSESSE.', '...sSSSSSSs.'],
    horns:   ['.W.......W..', '.WWhHHHHHWW.', '..hHHHHHHHH.', '..hHHSSSSSS.', '..hHSSSESSE.', '...hSSSSSSs.'],
    mask:    ['....hHHHH...', '...hHHHHHH..', '..hHHHHHHHH.', '..hHSSESSEH.', '..hHMMMMMMH.', '..hHHMMMMHH.'],
    bolts:   ['..hHHHHHHHH.', '..hHHHHHHHH.', '..SSSSSSSSS.', 'WWSSSSSSSSS.', '..SsSSSESSE.', '...SSSSSSSs.'],
    goggles: ['...hHHHHH...', '..hHHHHHHHH.', '..hHGGGGGGG.', '..hHGEGGEGG.', '..hHSSSSSSS.', '...hSSSSSSs.'],
    tophat:  ['....hHHHH...', '....hHHHH...', '....hAAAA...', '..hHHHHHHHH.', '..hSSSSESSE.', '...sSSSSSSs.'],
    cap:     ['...hHHHHH...', '..hHHHHHHHHH', '..hHHHHHHHHH', '..hhSSSSSSS.', '..hSSSSESSE.', '...sSSSSSSs.'],
};

// Тела: 8 строк × 12 пикселей
const BODIES = {
    normal: ['....cCCCc...', '...cCCCCCc..', '..SCCCACCCS.', '..ScCCACCcS.', '...AAAAAAA..', '...LLL.LLL..', '...LLL.LLL..', '..BBB..BBB..'],
    robe:   ['....cCCCc...', '...cCCACCc..', '..SCCCACCCS.', '..ScCCACCcS.', '..cCCCACCCc.', '..cCCCCCCCc.', '.cCCCCCCCCCc', '.cccccccccc.'],
    armor:  ['..WWcCCCcWW.', '.WWWCCCCCWWW', '.SWCCCACCCWS', '..SCCCACCCS.', '...AAAAAAA..', '...LLL.LLL..', '..LLLL.LLLL.', '..BBBB.BBBB.'],
    big:    ['...cCCCCCc..', '.SSCCCCCCCSS', '.SScCCCCCcSS', '..ScCCCCCcS.', '...AAAAAAA..', '...LLLLLLL..', '...LLL.LLL..', '..BBB..BBB..'],
    suit:   ['....cWAWc...', '...cCWAWCc..', '..SCCCACCCS.', '..ScCCCCCcS.', '...cCCCCCc..', '...LLL.LLL..', '...LLL.LLL..', '..BBB..BBB..'],
};

// Оружие: рисуется ВПРАВО, держится за левый край (там рука). Поворачивается за прицелом
const WEAPONS = {
    sword:    ['..A..........', 'HHAWWWWWWWWWw', '..A..........'],
    axe:      ['.......WW..', '......WWWW.', 'HHHHHHHWWWW', '......WWWW.', '.......WW..'],
    staff:    ['...........OO.', '..........OwOO', 'HHHHHHHHHHOOOO', '..........OOOO', '...........OO.'],
    rifle:    ['..WWWWWWWWWWW', 'HHHWWWAWW....', 'HH..W........'],
    knife:    ['.......', 'HHWWWWw', '.......'],
    flamer:   ['....AAAA....', 'HHHWWWWWWWWO', 'HH.WWWWWWWW.', '....A.......'],
    book:     ['.CCCCC.', 'CWWWWWC', 'CWAAAWC', 'CWWWWWC', 'CWAAAWC', '.CCCCC.'],
    pendulum: ['......AA.', 'WWWWWAOOA', '......AA.'],
    flask:    ['..WW..', '..WW..', '.WOOW.', 'WOOOOW', 'WOOOOW', '.WWWW.'],
    wand:     ['........O.', '.......OwO', 'HHHHHHHHO.'],
    sunstaff: ['..........O.', '.........OAO', 'HHHHHHHHHOAO', '.........OAO', '..........O.'],
    orb:      ['.OOO.', 'OOwOO', 'OwwwO', 'OOwOO', '.OOO.'],
    dagger:   ['.A......', 'HAWWWWWw', '.A......'],
    fist:     ['WWW.', 'WWWW', 'WWWW', 'WWW.'],
    shield:   ['.WWWW.', 'WCCCCW', 'WCAACW', 'WCAACW', 'WCCCCW', 'WCCCCW', 'WCAACW', 'WCCCCW', '.WCCW.', '..WW..'],
};

// Внешность каждого героя: какая голова, тело, оружие и цвета
//  Нет героя в таблице (например, вашего нового) — соберётся из его цвета автоматически
const HERO_LOOKS = {
    'Мечник':       { head: 'hair',    body: 'normal', weapon: 'sword',    H: '#c8823c', C: '#2e6bff', A: '#ffd23f' },
    'Маг':          { head: 'hat',     body: 'robe',   weapon: 'staff',    H: '#6a2cff', C: '#7a3cff', A: '#ffd23f' },
    'Военный':      { head: 'helmet',  body: 'normal', weapon: 'rifle',    H: '#5a6b2a', C: '#6b7d33', A: '#2a2a2a', V: '#1c2410', E: '#3dff8a' },
    'Метатель':     { head: 'bandana', body: 'normal', weapon: 'knife',    H: '#e0303a', h: '#2a1a14', C: '#3a3a48', A: '#e0303a' },
    'Огнемётчик':   { head: 'helmet',  body: 'armor',  weapon: 'flamer',   H: '#ff6a00', C: '#a8430c', A: '#ffd23f', V: '#301000', E: '#ffb020' },
    'Танк':         { head: 'helmet',  body: 'armor',  weapon: 'shield',   H: '#8a93a6', C: '#56607a', A: '#7dff5e', E: '#7dff5e' },
    'Призыватель':  { head: 'hood',    body: 'robe',   weapon: 'book',     H: '#1aa39a', C: '#137a73', A: '#9ff3ff' },
    'Гипнотизёр':   { head: 'tophat',  body: 'suit',   weapon: 'pendulum', H: '#1a1a24', C: '#b0208a', A: '#ff00ff' },
    'Годжо Сатору': { head: 'hood',    body: 'robe',   weapon: 'orb',      H: '#24245a', C: '#1d1d48', A: '#00e5ff' },
    'Джотаро':      { head: 'hair',    body: 'normal', weapon: 'fist',     H: '#202028', C: '#3b2f6b', A: '#ffd23f' },
    'Дио':          { head: 'hood',    body: 'robe',   weapon: 'knife',    H: '#8a6a10', C: '#5a1a1a', A: '#ffe600' },
    'Джорно':       { head: 'hood',    body: 'robe',   weapon: 'fist',     H: '#e8e8f0', C: '#2a7a4a', A: '#ffcc33' },
    'Кира':         { head: 'hair',    body: 'suit',   weapon: 'fist',     H: '#c9c9d4', C: '#4a4a58', A: '#ff4f7a' },
    'Ассасин':      { head: 'mask',    body: 'normal', weapon: 'dagger',   H: '#16323a', C: '#1d4048', A: '#179ca5', M: '#0d1c20' },
    'Франкенштейн': { head: 'bolts',   body: 'big',    weapon: 'fist',     H: '#1a2a1a', S: '#7fbf5a', s: '#5a8f3e', C: '#4a3a2a', A: '#9dff3d' },
    'Берсерк':      { head: 'horns',   body: 'big',    weapon: 'axe',      H: '#7a2a1a', C: '#8a2020', A: '#3a2a1a', S: '#e8a07a' },
    'Алхимик':      { head: 'goggles', body: 'normal', weapon: 'flask',    H: '#6b4a2b', C: '#7a9a1a', A: '#c6ff00', G: '#4a5a6a', E: '#c6ff00' },
    'Жрец':         { head: 'hood',    body: 'robe',   weapon: 'sunstaff', H: '#f0ead0', C: '#e8e2c8', A: '#ffd23f' },
    'Колдун':       { head: 'hat',     body: 'robe',   weapon: 'wand',     H: '#2a5aa8', C: '#3a72c8', A: '#bff6ff' },
};

// Палитра героя: общие цвета + цвета из HERO_LOOKS + неоновый цвет героя (O — свечение оружия)
function heroPalette(p, look) {
    const C = look.C || shade(p.color, 0.7), H = look.H || shade(p.color, 0.5);
    return {
        H, h: look.h || shade(H, 0.65), S: look.S || '#f2c39b', s: look.s || '#c98f6a', E: look.E || '#14141f',
        C, c: shade(C, 0.65), A: look.A || p.color, L: look.L || '#2b2b44', B: look.B || '#16161f',
        W: look.W || '#d9e2ef', w: '#ffffff', V: look.V || '#202040', M: look.M || '#1a1a22', G: look.G || '#6b7a99',
        O: p.color,
    };
}
const lookOf = p => HERO_LOOKS[p.name] || { head: 'hair', body: 'normal', weapon: 'sword' };

function heroBodySprite(p) {
    const look = lookOf(p);
    return cachedSprite(`hero|${p.name}|${p.color}`, () =>
        makeSprite([...HEADS[look.head], ...BODIES[look.body]], heroPalette(p, look)));
}
function weaponSprite(p) {
    const look = lookOf(p);
    if (!WEAPONS[look.weapon]) return null;
    return cachedSprite(`weapon|${p.name}|${p.color}`, () => makeSprite(WEAPONS[look.weapon], heroPalette(p, look)));
}

const HERO_SCALE = 3;                                         // 1 пиксель спрайта = 3 пикселя экрана

// Подменяем «розетку» движка: как рисовать героя
drawHero = function (p) {
    const cv = heroBodySprite(p);
    const left = Math.cos(p.aim) < 0;                         // смотрит влево — отражаем
    const bob = p.moving ? Math.abs(Math.sin(frame / 4)) * -3 : Math.sin(frame / 20) * 1;   // шаги / дыхание
    underGlow(p.x, p.y + 18, 15, p.color);
    drawSprite(cv, p.x, p.y + bob - 2, HERO_SCALE, { flip: left });
};

// Вместо палочки-прицела — оружие в руке, повёрнутое за прицелом
drawHeroAim = function (p) {
    const look = lookOf(p);
    if (look.weapon === 'shield') {                           // Танк держит щит перед собой, в сторону движения
        const a = p.moveAngle;
        drawSprite(weaponSprite(p), p.x + Math.cos(a) * 18, p.y + Math.sin(a) * 18 + 2, 2.4, { rot: a });
        return;
    }
    const w = weaponSprite(p);
    if (!w) return;
    const left = Math.cos(p.aim) < 0;
    let a = p.aim;
    if (p.slash) a = p.slash.angle + (p.slash.life / 10 - 0.5) * 2.2;   // взмах меча — оружие описывает дугу
    const hx = p.x + (left ? -8 : 8), hy = p.y + 7;           // рука
    const floating = look.weapon === 'book' || look.weapon === 'orb';   // книга и сфера парят рядом
    if (floating) {
        drawSprite(w, p.x + Math.cos(a) * 24, p.y + Math.sin(a) * 24 + Math.sin(frame / 10) * 3, 2.5, { alpha: 0.95 });
        return;
    }
    drawSprite(w, hx, hy, 2.5, { rot: a, flipY: left, ax: 1, ay: w.height / 2 });
};

// Клон Призывателя — полупрозрачная копия хозяина (прозрачность уже задана движком)
drawClone = function (c) {
    const owner = c.owner && c.owner.name ? c.owner : null;
    if (!owner) { glowCircle(c.x, c.y, c.r, c.owner.color); return; }
    drawSprite(heroBodySprite(owner), c.x, c.y - 2, 2.4, { flip: Math.cos(owner.aim || 0) < 0 });
};

// =============================================================
//  ВСТАВКА 3. ВРАГИ, БОССЫ И ПРЕДМЕТЫ (в конец sprites.js)
//  Роли цветов у врагов:
//    P — основной цвет врага (берётся из его color: розовый Рой, жёлтый Бегун...)
//    p — тёмный оттенок      l — светлый оттенок
//    E — белок глаза  e — зрачок  W — белое/кость  k — почти чёрный
//    y — золото       R — рубин
//  Раз основной цвет подставляется, вспышка и горение работают сами:
//  движок передаёт color = белый при попадании и оранжевый при горении.
// =============================================================

const ENEMY_ART = {
    '1': [ // Рой — жук с крылышками
        '.ll......ll.',
        'lWWl....lWWl',
        'lWWlpPPplWWl',
        '.llPPPPPPll.',
        '..PPEePEePP.',
        '..PPEePEePP.',
        '..pPPPPPPPp.',
        '...pPkkPPp..',
        '..p.pPPp.p..',
        '.p...pp...p.',
    ],
    '2': [ // Бегун — маленький и быстрый
        '...PPPP...',
        '..PlllPP..',
        '.PPEePEeP.',
        '.PPPPPPPP.',
        '..PkWkWP..',
        '...PPPP...',
        '..pP..Pp..',
        '.pp....pp.',
    ],
    '3': [ // Громила — огромный и злой
        '.....pPPPPp.....',
        '....pPllllPp....',
        '...pPEePPEePp...',
        '...pPPPPPPPPp...',
        '...pPkWkkWkPp...',
        '..ppPPPPPPPPpp..',
        '.pPPPpPPPPpPPPp.',
        'pPPlPPpPPpPPlPPp',
        'pPPlPPPPPPPPlPPp',
        'pPPPpPPPPPPpPPPp',
        '.pp.pPPPPPPp.pp.',
        '....pPPppPPp....',
        '....pPp..pPp....',
        '...kkkk..kkkk...',
    ],
    '4': [ // Стрелок — летающий глаз с пушкой
        '....pPPp....',
        '..pPPPPPPp..',
        '.pPlllPPPPp.',
        'pPlEEEEPPPPp',
        'pPEEeeEPPPWW',
        'pPEEeeEPPPWW',
        'pPPEEEEPPPPp',
        '.pPPPPPPPPp.',
        '..pPPPPPPp..',
        '...k.kk.k...',
        '..k..kk..k..',
    ],
    '5': [ // Снайпер — в капюшоне, длинная винтовка
        '....pppp....',
        '...pPPPPp...',
        '..pPPPPPPp..',
        '..pPkkkkPp..',
        '..pPklkkPp..',
        '..ppPPPPpp..',
        '.pPPPPPPPPp.',
        '.pPPWWWWWWWW',
        '.pPPPPPPPPp.',
        '..pPPPPPPp..',
        '..pPPPPPPp..',
        '..pPp..pPp..',
        '..kk....kk..',
    ],
    '6': [ // Прыгун — лягушка
        '..EE....EE..',
        '.EeeE..EeeE.',
        '.PEEPPPPEEP.',
        'PPPPPPPPPPPP',
        'PlPPPPPPPPlP',
        'PPkkkkkkkkPP',
        '.PPlllllPPP.',
        'pPPPPPPPPPPp',
        'pp.pPPPPp.pp',
        'ppp......ppp',
    ],
    '7': [ // Зигзаг — живая молния
        '.....lP.....',
        '....lPP.....',
        '...lPPp.....',
        '..lPPpPPPP..',
        '..PPEePEeP..',
        '.PPPPPPPPp..',
        '.....PPPp...',
        '....PPPp....',
        '...PPPp.....',
        '..PPPp......',
        '..Pp........',
        '..p.........',
    ],
    '8': [ // Призрак
        '...llllll...',
        '..lPPPPPPl..',
        '.lPPPPPPPPl.',
        '.lPkkPPkkPl.',
        '.lPkkPPkkPl.',
        '.lPPPPPPPPl.',
        '.lPPPkkPPPl.',
        '.lPPPPPPPPl.',
        '.lPPPPPPPPl.',
        '.lPPPPPPPPl.',
        '.lPlPPlPPlP.',
        '.l.l.ll.l.l.',
    ],
    'a': [ // Слизень
        '......llll......',
        '....llPPPPll....',
        '...lPPPPPPPPp...',
        '..lPWPPPPPPPPp..',
        '..lWPPPPPPPPPp..',
        '.lPPPEePPEePPPp.',
        '.lPPPEePPEePPPp.',
        '.PPPPPPkkPPPPPp.',
        'pPPPPPPPPPPPPPpp',
        'pppPPPPPPPPPPppp',
        '.pppppppppppppp.',
    ],
    'b': [ // Камикадзе — бомба на ножках
        '.......Wy...',
        '......W.y...',
        '.....kk.....',
        '...pPPPPp...',
        '..pPllPPPp..',
        '.pPlPPPPPPp.',
        '.pPEePPEePp.',
        '.pPPPPPPPPp.',
        '.pPPkkkkPPp.',
        '..pPPPPPPp..',
        '...pPPPPp...',
        '....pppp....',
    ],
    'c': [ // Лекарь — медуза с крестом
        '...llllll...',
        '..l......l..',
        '...pPPPPp...',
        '..pPPWWPPp..',
        '.pPPPWWPPPp.',
        '.pPWWWWWWPp.',
        '.pPWWWWWWPp.',
        '.pPPPWWPPPp.',
        '.pPEePPEePp.',
        '..pppppppp..',
        '..P.P..P.P..',
        '.P..P..P..P.',
    ],
    'd': [ // Турель
        '.....pPPp.....',
        '....pPllPp....',
        '...pPEeePPWWWW',
        '...pPEeePPWWWW',
        '....pPPPPp....',
        '...kkkkkkkk...',
        '..kPPPPPPPPk..',
        '..kPlPPPPPPk..',
        '..kPPPPPPPPk..',
        '.kkkkkkkkkkkk.',
    ],
};

// Боссы — 16×16. Ищем по эмодзи босса (BOSS.emoji)
const BOSS_ART = {
    '👑': [ // Королева Роя
        '....y..yy..y....',
        '....yyyyyyyy....',
        '....yRyyyyRy....',
        '.ll.pPPPPPPp.ll.',
        'lWWlPPPPPPPPlWWl',
        'lWWPPEePPEePPWWl',
        'lWWPPEePPEePPWWl',
        '.llPPPPPPPPPPll.',
        '...pPPkWWkPPp...',
        '....pPPPPPPp....',
        '...pPlPPPPlPp...',
        '..pPPPlPPlPPPp..',
        '..pPPPPPPPPPPp..',
        '...pPPPPPPPPp...',
        '..p.pPPPPPPp.p..',
        '.p...pp..pp...p.',
    ],
    '🐙': [ // Кракен
        '.....pPPPPp.....',
        '....pPllPPPp....',
        '...pPlPPPPPPp...',
        '...pPPPPPPPPp...',
        '..pPEEePPEEePp..',
        '..pPEekPPEekPp..',
        '..pPPPPPPPPPPp..',
        '...pPPkkkkPPp...',
        '...pPPPPPPPPp...',
        '..pPpPpPPpPpPp..',
        '.pPp.pP..Pp.pPp.',
        '.Pp.pP....Pp.pP.',
        'pP..Pp....pP..Pp',
        'Pl.pP......Pp.lP',
        'l..Pl......lP..l',
        '...l........l...',
    ],
    '💀': [ // Король-скелет
        '....y.y..y.y....',
        '....yyyyyyyy....',
        '...yyRyyyyRyy...',
        '...WWWWWWWWWW...',
        '..WWWWWWWWWWWW..',
        '..WWkkkWWkkkWW..',
        '..WWkPkWWkPkWW..',
        '..WWkkkWWkkkWW..',
        '..WWWWWkkWWWWW..',
        '...WWWWWWWWWW...',
        '....WkWkWkWkW...',
        '....WWWWWWWWW...',
        '.....pPPPPPp....',
        '...WpPWWWWPpW...',
        '..W.pPWWWWPp.W..',
        '.....pp..pp.....',
    ],
    '🐉': [ // Дракон
        '..l.........l...',
        '..ll.......ll...',
        '...lP.....Pl....',
        '...pPPPPPPPPp...',
        '..pPPPPPPPPPPp..',
        '.pPPyePPPPyePPp.',
        '.pPPyyPPPPyyPPp.',
        'pPPPPPPPPPPPPPPp',
        'pPPlllPPPPlllPPp',
        '.pPPPPPPPPPPPPp.',
        '..pPWPWPPWPWPp..',
        '..pPkkkkkkkkPp..',
        '..pPWPWPPWPWPp..',
        '...pPPPPPPPPp...',
        '....pPlllPPp....',
        '.....pppppp.....',
    ],
};

function enemyPalette(color) {
    return {
        P: color, p: shade(color, 0.55), l: mix(color, '#ffffff', 0.45),
        E: '#ffffff', e: '#101018', W: '#eeeae0', k: '#14141f', y: '#ffd23f', R: '#ff3355',
    };
}

// Готовая картинка врага (и её белая копия для вспышки)
function enemySprite(art, artKey, color) {
    if (color === '#ffffff') {                                // попадание — белый силуэт
        const normal = cachedSprite(`en|${artKey}|${'#9999aa'}`, () => makeSprite(art, enemyPalette('#9999aa')));
        return cachedSprite(`enW|${artKey}`, () => whiteSprite(normal));
    }
    return cachedSprite(`en|${artKey}|${color}`, () => makeSprite(art, enemyPalette(color)));
}

// Запоминаем старое рисование: пригодится для врагов без картинки и для «двойников» арены
const drawEnemyBodyOld = drawEnemyBody;

drawEnemyBody = function (e, x, y, color) {
    if (e.proxyOf || e.color === 'rgba(0,0,0,0)') return drawEnemyBodyOld(e, x, y, color);   // двойник арены
    let art, key;
    if (e.boss && BOSS_ART[BOSS.emoji]) { art = BOSS_ART[BOSS.emoji]; key = 'boss' + BOSS.emoji; }
    else if (ENEMY_ART[e.char]) { art = ENEMY_ART[e.char]; key = e.char; }
    else return drawEnemyBodyOld(e, x, y, color);             // новый враг без рисунка — по-старому

    const cv = enemySprite(art, key, color);
    const w = art[0].length;
    const scale = e.boss ? Math.max(5, Math.round(2.3 * e.r / w)) : Math.max(2, Math.round(2.6 * e.r / w));
    const target = nearestPlayer(e);
    const left = target ? target.x < e.x : false;             // смотрит на ближайшего игрока
    const bob = Math.sin(frame / 8 + e.r) * (e.boss ? 3 : 2);
    underGlow(x, y + e.r * 0.9, e.r * 0.9, e.color);
    drawSprite(cv, x, y + bob, scale, { flip: left });
};

// Загипнотизированный союзник — тот же монстр, но в розовой рамке
drawAlly = function (a) {
    const art = ENEMY_ART[a.char];
    if (!art) { glowCircle(a.x, a.y, a.r, a.color); }
    else drawSprite(enemySprite(art, a.char, a.color), a.x, a.y, Math.max(2, Math.round(2.6 * a.r / art[0].length)));
    ctx.save();
    ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -frame;
    ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
};

// =============================================================
//  ПРЕДМЕТЫ: подменяем некоторые эмодзи пиксельными картинками
//  Всё, чего нет в таблице, рисуется эмодзи как раньше
// =============================================================
const ITEM_ART = {
    '🪙': { rows: ['..yyyy..', '.yYYYYy.', 'yYYyyYYy', 'yYyYYYYy', 'yYyYYYYy', 'yYYyyYYy', '.yYYYYy.', '..yyyy..'] },
    '❤️': { rows: ['.RR..RR..', 'RWRRRRRR.', 'RWRRRRRRr', 'RRRRRRRRr', '.RRRRRRr.', '..RRRRr..', '...RRr...', '....r....'] },
    '💣': { rows: ['......Wy', '.....W.y', '....kk..', '..kkkkk.', '.kWkkkkk', '.kWkkkkk', '.kkkkkkk', '..kkkkk.'] },
    '🧪': { rows: ['..WW..', '..WW..', '.WGGW.', 'WGGGGW', 'WGgGGW', 'WGGGgW', '.WWWW.'] },
    '📦': { rows: [
        '.bbbbbbbbbbbb.', 'bBBBBByyBBBBBb', 'bBBBBByyBBBBBb', 'bbbbbbyybbbbbb',
        'bBBBBByyBBBBBb', 'bBBBByYYyBBBBb', 'bBBBByYYyBBBBb', 'bBBBBByyBBBBBb', 'bBBBBBBBBBBBBb', '.bbbbbbbbbbbb.'] },
    '🎁': { rows: [
        '..yy..yy..', '...yyyy...', 'GGGGyyGGGG', 'GgGGyyGGgG', 'GGGGyyGGGG',
        'gGGGyyGGGg', 'gGGGyyGGGg', 'gGGGyyGGGg', 'gggggggggg'] },
};
const ITEM_PAL = {
    y: '#c9900a', Y: '#ffd23f', R: '#ff2e55', r: '#a8102e', W: '#ffffff', k: '#24243a',
    G: '#3dffb0', g: '#1f9e6a', b: '#6b3f1a', B: '#a8662b',
};
// подарок 🎁 — в цвет неона, а не зелёный: перекрашиваем
const ITEM_PAL_GIFT = { ...ITEM_PAL, G: '#ff2e88', g: '#a81a5a' };

const drawEmojiOld = drawEmoji;
drawEmoji = function (emoji, x, y, size) {
    const item = ITEM_ART[emoji];
    if (!item) return drawEmojiOld(emoji, x, y, size);
    const cv = cachedSprite('item' + emoji, () => makeSprite(item.rows, emoji === '🎁' ? ITEM_PAL_GIFT : ITEM_PAL));
    drawSprite(cv, x, y, Math.max(2, Math.round(size / item.rows[0].length * 1.4)));
};
