// =============================================================
//  upgrades.js — ПРЕДМЕТЫ. Их выдают пьедесталы в сокровищнице
//  и после босса: игрок выбирает 1 из 3 карточек.
//
//  { icon, name, desc, apply: p => … }   — p это игрок, которому досталось
//  req: p => p.flame                     — (необязательно) карточка только
//                                          для подходящих героев
// =============================================================

const UPGRADES = [
    // ---------- Для всех ----------
    { icon: '💥', name: 'Тяжёлые пули', desc: 'Урон +1',
      apply: p => p.damage += 1, req: p => !p.flame && !p.tank },
    { icon: '⚡', name: 'Скорострельность', desc: 'Атакуешь на 25% чаще',
      apply: p => p.fireRate = Math.max(3, Math.round(p.fireRate * 0.75)), req: p => !p.tank },
    { icon: '👟', name: 'Кроссовки', desc: 'Скорость бега +15%',
      apply: p => p.speed *= 1.15 },
    { icon: '❤', name: 'Сердце', desc: 'Максимум здоровья +1 и лечение',
      apply: p => { p.maxHp += 1; p.hp = p.maxHp; } },
    { icon: '🍀', name: 'Клевер', desc: 'Из комнат чаще выпадают сердечки',
      apply: p => p.luck = (p.luck || 0) + 0.15 },

    // ---------- Стрелки ----------
    { icon: '🔱', name: 'Ещё ствол', desc: '+1 пуля в залпе',
      apply: p => { p.shots += 1; p.spread = Math.max(p.spread, 0.15); }, req: p => isShooter(p) },
    { icon: '🏹', name: 'Бронебойные', desc: 'Пуля пробивает ещё 1 врага',
      apply: p => p.pierce += 1, req: p => isShooter(p) },
    { icon: '✨', name: 'Крупный калибр', desc: 'Пули в 1.5 раза больше',
      apply: p => p.bulletSize *= 1.5, req: p => isShooter(p) },
    { icon: '🔄', name: 'Рикошет', desc: 'Пули отскакивают от стен ещё 1 раз',
      apply: p => p.bounce += 1, req: p => isShooter(p) },

    // ---------- Мечник ----------
    { icon: '🗡', name: 'Длинный клинок', desc: 'Меч достаёт на 25% дальше',
      apply: p => p.reach *= 1.25, req: p => p.sword },
    { icon: '🌀', name: 'Вихрь', desc: 'Меч бьёт во все стороны',
      apply: p => p.whirl = true, req: p => p.sword && !p.whirl },

    // ---------- Огнемётчик (Stugry52) ----------
    { icon: '🔥', name: 'Жарче!', desc: 'Урон горения +1',
      apply: p => p.burnDamage += 1, req: p => p.flame },
    { icon: '🛢', name: 'Большой баллон', desc: 'Топливо +50',
      apply: p => { p.fuelMax += 50; p.fuel += 50; }, req: p => p.flame },
    { icon: '🌊', name: 'Широкий конус', desc: 'Струя на 30% шире',
      apply: p => p.arc *= 1.3, req: p => p.flame },

    // ---------- Танк (Stugry52) ----------
    { icon: '💢', name: 'Шипы', desc: 'Урон тарана +2',
      apply: p => p.contactDamage += 2, req: p => p.tank },
    { icon: '🔰', name: 'Усиленная броня', desc: 'Максимум здоровья +3',
      apply: p => { p.maxHp += 3; p.hp += 3; }, req: p => p.tank },

    // ---------- Призыватель (YatoroGod52) ----------
    { icon: '⏳', name: 'Долгая жизнь', desc: 'Клоны живут на 3 сек дольше',
      apply: p => p.cloneLife += 180, req: p => p.summoner },
    { icon: '✨', name: 'Быстрый призыв', desc: 'Клон на 3 выстрела раньше',
      apply: p => p.summonRate = Math.max(2, p.summonRate - 3), req: p => p.summoner },

    // ---------- Гипнотизёр (YatoroGod52) ----------
    { icon: '🧠', name: 'Глубокий транс', desc: 'Шанс гипноза +15%',
      apply: p => p.hypnoChance = Math.min(0.65, p.hypnoChance + 0.15), req: p => p.mindControl },
    { icon: '💖', name: 'Симбиоз', desc: 'Удачный гипноз лечит 1 сердце',
      apply: p => p.hypnoHeal = true, req: p => p.mindControl && !p.hypnoHeal },

    // ---------- Метатель ----------
    { icon: '🌀', name: 'Веер ножей', desc: '+1 нож в броске',
      apply: p => { p.shots += 1; p.spread = Math.max(p.spread, 0.2); }, req: p => p.spin },
];

// Стреляет ли герой пулями (не меч, не огнемёт, не танк)
function isShooter(p) { return !p.sword && !p.flame && !p.tank; }

// =============================================================
//  РЕДКОСТЬ ПРЕДМЕТОВ (движок, менять не обязательно)
//  У предмета можно указать rarity: 'common' | 'rare' | 'legendary'.
//  Чем больше weight, тем чаще карточка выпадает.
// =============================================================
const RARITY = {
    common:    { label: 'обычный',      color: '#8fd8ff', weight: 10 },
    rare:      { label: 'редкий',       color: '#c77dff', weight: 4 },
    legendary: { label: 'ЛЕГЕНДАРНЫЙ',  color: '#ffd23f', weight: 1 },
};

// Выбрать count разных карточек для игрока p (с учётом редкости).
// filter — необязательное условие, например u => u.rarity === 'legendary'
function rollUpgrades(p, count = 3, filter = null) {
    let pool = UPGRADES.filter(u => (!u.req || u.req(p)) && (!filter || filter(u))
                                    && !(u.once && p.items.some(i => i.name === u.name)));
    const result = [];
    while (result.length < count && pool.length) {
        const weightOf = u => RARITY[u.rarity || 'common'].weight * (u.rarity === 'legendary' ? 1 + (p.luck || 0) * 4 : 1);
        let roll = Math.random() * pool.reduce((sum, u) => sum + weightOf(u), 0);
        const u = pool.find(u => (roll -= weightOf(u)) <= 0) || pool[0];
        result.push(u);
        pool = pool.filter(x => x !== u);
    }
    return result;
}

// Отдать предмет игроку и записать в его список предметов
function takeUpgrade(p, u) {
    u.apply(p);
    p.items.push({ icon: u.icon, name: u.name, rarity: u.rarity || 'common' });
}

// Текст и цвет карточки
function cardInfo(u) {
    const r = RARITY[u.rarity || 'common'];
    return [u.icon, u.name, `${u.desc}<br><i style="color:${r.color}">${r.label}</i>`, r.color];
}
