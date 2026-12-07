// =============================================================
//  ВСТАВКА 3. balance2.js — БАЛАНС 2.0 (идеи Владислава)
//  1) Новая редкость «необычный» — между обычным и редким.
//  2) Лимиты: легендарку можно взять 1 раз, редкий — 3, необычный — 5, обычный — 10.
//  3) Шансы зависят от этажа: на 1-м этаже легендарок нет совсем.
//  4) Предметов меньше: реже сундуки, магазин дороже, легендарки в магазине — с 3-го этажа.
//  5) Новые правки героев.
// =============================================================

// ---------- 1. Необычная редкость ----------
RARITY.uncommon = { label: 'необычный', color: '#3dff8a', weight: 6 };

const UNCOMMON_ITEMS = ['Скорострельность', 'Кроссовки', 'Рикошет', 'Широкий конус', 'Долгая жизнь',
                        'Длинный клинок', 'Жарче', 'Меткий глаз', 'Яд на клинке', 'Шипы', 'Большой баллон'];
for (const u of UPGRADES) if (UNCOMMON_ITEMS.includes(u.name)) u.rarity = 'uncommon';

// ---------- 2. Лимиты ----------
const RARITY_LIMIT = { common: 10, uncommon: 5, rare: 3, legendary: 1 };
const timesTaken = (p, u) => p.items.filter(i => i.name === u.name).length;

// ---------- 3. Шансы по этажам (вес каждой редкости) ----------
//  строка = этаж; дальше последней строки — как последняя
const FLOOR_ODDS = [
    { common: 10, uncommon: 4, rare: 1,   legendary: 0 },      // этаж 1 — легендарок нет
    { common: 9,  uncommon: 5, rare: 2.5, legendary: 0.4 },    // этаж 2
    { common: 8,  uncommon: 5, rare: 3.5, legendary: 1 },      // этаж 3
    { common: 7,  uncommon: 5, rare: 4,   legendary: 1.6 },    // этаж 4 и дальше
];

// Обёртка выбора карточек: ставим веса этажа и убираем предметы, взятые до лимита
const rollUpgradesFree = rollUpgrades;
rollUpgrades = function (p, count = 3, filter = null) {
    const odds = FLOOR_ODDS[Math.min(floorNum, FLOOR_ODDS.length) - 1];
    for (const r in odds) RARITY[r].weight = odds[r];
    return rollUpgradesFree(p, count, u =>
        (!filter || filter(u)) &&
        timesTaken(p, u) < RARITY_LIMIT[u.rarity || 'common'] &&
        RARITY[u.rarity || 'common'].weight > 0);              // вес 0 — такие сейчас не выпадают
};

// ---------- 4. Предметов меньше ----------
CHEST_CHANCE = 0.25;                                            // было 0.45
for (const item of SHOP_ITEMS) item.price = Math.round(item.price * 1.4);   // магазин дороже на 40%

const shopLegend = SHOP_ITEMS.find(i => i.name === 'Легендарка');
const shopLegendCan = shopLegend.can;
shopLegend.can = p => floorNum >= 3 && shopLegendCan(p);       // легендарка в магазине — с 3-го этажа

CHEST_LOOT[0].give = p => openItemPick(p, floorNum >= 3 ? isLegend : null);   // в сундуке тоже

// ---------- 5. Правки героев ----------
const BALANCE2 = {
    'Годжо Сатору': { damage: 1.6 },                             // Синий слишком быстро чистил комнаты
    'Дио':          { hp: 5 },
    'Гипнотизёр':   { speed: 4.4 },
    'Метатель':     { hp: 5, damage: 1.2 },
    'Огнемётчик':   { hp: 7 },
    'Ассасин':      { hp: 5 },
};
for (const hero of HEROES) Object.assign(hero, BALANCE2[hero.name]);

// В панели героя показываем лимит: «×2/3»
const playerBlockNoLimit = playerBlock;
playerBlock = function (p) {
    let html = playerBlockNoLimit(p);
    const names = new Set((p.items || []).map(it => it.name));       // каждое имя — один раз
    for (const it of p.items || []) {
        if (!names.delete(it.name)) continue;
        const lim = RARITY_LIMIT[it.rarity] || 10;
        if (timesTaken(p, it) >= lim) html = html.replace(`<span>${it.name}</span>`, `<span>${it.name}</span><b>MAX</b>`);
    }
    return html;
};
