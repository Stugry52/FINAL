// =============================================================
//  heroes.js — ГЕРОИ. Этот файл можно и нужно менять!
//  Каждый герой — объект с числами. Добавить героя = дописать
//  ещё один { … } в список. Карточка на экране выбора появится сама.
//
//  Каким оружием бьёт герой:
//    ничего не указано  — стреляет пулями (shots, spread, bulletSpeed…)
//    sword: true        — рубит мечом (reach — длина меча)
//    flame: true        — огнемёт: поджигает врагов в конусе
//    tank: true         — таран: враги ранятся, врезаясь в героя
//  Особые способности (можно добавить любому герою):
//    bounce: 3          — пули отскакивают от стен и камней
//    spin: true         — пули-ножи вращаются в полёте
//    summoner: true     — каждые summonRate выстрелов создаёт клона
//    mindControl: true  — убитый враг с шансом hypnoChance становится союзником
// =============================================================

const HEROES = [
    {
        name: 'Мечник', emoji: '⚔️', color: '#ff9f1c', author: 'класс',
        desc: 'Рубит всех вокруг мечом. Живучий, но бьёт вблизи',
        hp: 7,            // жизни (сердечки)
        speed: 4.2,       // скорость бега
        damage: 3,        // урон удара
        fireRate: 22,     // пауза между атаками в кадрах (60 = секунда)
        sword: true,
        reach: 85,        // длина меча
    },
    {
        name: 'Маг', emoji: '🔮', color: '#b14cff', author: 'класс',
        desc: 'Огромный медленный шар прожигает всех на пути',
        hp: 4, speed: 4, damage: 3, fireRate: 32,
        shots: 1, spread: 0, bulletSpeed: 6, bulletSize: 12, pierce: 99,
    },
    {
        name: 'Военный', emoji: '🪖', color: '#3dff8a', author: 'класс',
        desc: 'Автомат: очередь без остановки',
        hp: 5, speed: 4, damage: 1, fireRate: 6,
        shots: 1, spread: 0, bulletSpeed: 13, bulletSize: 3, pierce: 0,
    },
    {
        name: 'Метатель', emoji: '🗡️', color: '#ffd23f', author: 'ученик',
        desc: 'Вращающиеся ножи рикошетят от стен и камней',
        hp: 5, speed: 4.2, damage: 1, fireRate: 14,
        shots: 1, spread: 0.25, bulletSpeed: 9, bulletSize: 5, pierce: 1,
        bounce: 3, spin: true,
    },
    {
        name: 'Огнемётчик', emoji: '🔥', color: '#ff6a00', author: 'Stugry52',
        desc: 'Струя пламени поджигает всех в конусе. Топливо восстанавливается',
        hp: 6, speed: 3.6, damage: 0, fireRate: 3,
        flame: true,
        reach: 210,       // длина струи
        arc: 0.40,        // ширина конуса
        burnDamage: 1,    // урон горения за тик (3 тика в секунду)
        burnTime: 150,    // сколько кадров враг горит
        fuelMax: 100, fuelCost: 1, fuelRegen: 0.12,
    },
    {
        name: 'Танк', emoji: '🛡️', color: '#7dff5e', author: 'Stugry52',
        desc: 'Таран: враги ранятся о броню. Спереди почти неуязвим',
        hp: 10, speed: 3.2, damage: 0, fireRate: 99,
        tank: true,
        contactDamage: 3,   // урон врагу при столкновении
        shieldArc: 1.6,     // ширина лобовой брони (в радианах)
    },
    {
        name: 'Призыватель', emoji: '👥', color: '#00ffcc', author: 'YatoroGod52',
        desc: 'Каждые 10 выстрелов создаёт стреляющего клона на 8 секунд',
        hp: 4, speed: 4, damage: 1, fireRate: 12,
        shots: 1, spread: 0, bulletSpeed: 10, bulletSize: 4, pierce: 0,
        summoner: true, summonRate: 10, cloneLife: 480,
    },
    {
        name: 'Гипнотизёр', emoji: '🧠', color: '#ff00ff', author: 'YatoroGod52',
        desc: '33% шанс переманить убитого врага — он охотится за своими',
        hp: 4, speed: 4.2, damage: 1, fireRate: 8,
        shots: 1, spread: 0, bulletSpeed: 12, bulletSize: 4, pierce: 0,
        mindControl: true, hypnoChance: 0.33,
    },
];

// Значения по умолчанию: если у героя чего-то нет, берётся отсюда
const DEFAULT_STATS = {
    hp: 5, speed: 4, damage: 1, fireRate: 12,
    shots: 1, spread: 0.2, bulletSpeed: 10, bulletSize: 4, pierce: 0, bounce: 0,
    reach: 85, arc: 0.4, burnDamage: 1, burnTime: 120,
    fuelMax: 0, fuelCost: 1, fuelRegen: 0.1,
    contactDamage: 3, shieldArc: 1.6,
    summonRate: 10, cloneLife: 480, hypnoChance: 0.33, allyHits: 1,
};
