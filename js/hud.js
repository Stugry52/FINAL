// =============================================================
//  ВСТАВКА 6. hud.js — ПАНЕЛЬ АБИЛОК и БОЛЬШАЯ КАРТА.
//  Слева: каждый игрок — сердца, монеты и все взятые предметы
//         (цвет = редкость, ×2 = взят дважды, наведи мышь — описание).
//  Справа сверху: большая карта этажа с иконками комнат.
//  Это обычные HTML-элементы поверх страницы — их создаёт JavaScript.
// =============================================================

// ---------- 1. Стили для новых элементов ----------
const hudStyle = document.createElement('style');
hudStyle.textContent = `
  .side { position: fixed; top: 12px; width: 230px; max-height: calc(100vh - 24px); overflow-y: auto;
          background: rgba(10,10,30,.88); border: 2px solid #2b2b55; border-radius: 14px; padding: 10px;
          font-size: 13px; text-align: left; z-index: 5; }
  .side[hidden] { display: none; }
  #items-panel { left: 12px; }
  #map-panel { right: 12px; text-align: center; }
  .side h3 { margin: 0 0 6px; font-size: 13px; letter-spacing: .2em; color: #8888b8; }
  .who { margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid #2b2b55; }
  .who-top { font-size: 15px; font-weight: 800; margin-bottom: 3px; }
  .who-stats { color: #c8c8f0; margin-bottom: 5px; }
  .item { display: flex; gap: 6px; align-items: center; padding: 2px 4px; border-radius: 6px; cursor: help; }
  .item:hover { background: rgba(255,255,255,.07); }
  .item b { margin-left: auto; color: #fff; }
  .legendary { color: #ffd23f; text-shadow: 0 0 8px #ffd23f; font-weight: 700; }
  .rare { color: #c77dff; }
  .uncommon { color: #3dff8a; }
  .common { color: #8fd8ff; }
  .empty { color: #55557a; font-style: italic; }
`;
document.head.append(hudStyle);

// ---------- 2. Сами панели ----------
const itemsPanel = document.createElement('div');
itemsPanel.id = 'items-panel';
itemsPanel.className = 'side';
itemsPanel.hidden = true;

const mapPanel = document.createElement('div');
mapPanel.id = 'map-panel';
mapPanel.className = 'side';
mapPanel.hidden = true;
mapPanel.innerHTML = '<h3 id="map-title">КАРТА</h3>';
const mapCanvas = document.createElement('canvas');
mapCanvas.width = 206; mapCanvas.height = 170;
mapCanvas.style.cssText = 'width:206px;height:170px;border:0;border-radius:8px;cursor:default';
mapPanel.append(mapCanvas);
mapPanel.insertAdjacentHTML('beforeend',
    '<div class="who-stats" style="margin-top:6px">💀 босс · 👑 сокровища · 🛒 магазин</div>');

document.body.append(itemsPanel, mapPanel);

// Старая маленькая мини-карта на холсте больше не нужна — «выключаем» её
drawMinimap = function () {};

// ---------- 3. Список предметов игрока ----------
const descOf = name => (UPGRADES.find(u => u.name === name) || {}).desc || '';

function playerBlock(p) {
    // одинаковые предметы собираем в одну строку: «🎯 Меткий глаз ×2»
    const groups = new Map();
    for (const it of p.items || []) {
        if (!groups.has(it.name)) groups.set(it.name, { ...it, count: 0 });
        groups.get(it.name).count++;
    }
    const order = { legendary: 0, rare: 1, uncommon: 2, common: 3 };        // сначала легендарки
    const list = [...groups.values()].sort((a, b) => order[a.rarity] - order[b.rarity]);
    const rows = list.map(g => `<div class="item ${g.rarity}" title="${descOf(g.name)}">
        <span>${g.icon}</span><span>${g.name}</span>${g.count > 1 ? `<b>×${g.count}</b>` : ''}</div>`).join('');
    const legends = list.filter(g => g.rarity === 'legendary').length;
    return `<div class="who">
        <div class="who-top" style="color:${PLAYER_MARK[p.index]}">${p.emoji} ${p.name || ''}${players.length > 1 ? ` · ${p.index + 1}` : ''}</div>
        <div class="who-stats">❤ ${Math.max(0, p.hp)}/${p.maxHp} · 🪙 ${p.coins || 0}${legends ? ` · <span class="legendary">⭐ ${legends}</span>` : ''}</div>
        ${rows || '<div class="empty">предметов пока нет</div>'}
    </div>`;
}

// ---------- 4. Большая карта ----------
const ROOM_ICONS = { boss: ['💀', '#ff2e88'], treasure: ['👑', '#ffd23f'], shop: ['🛒', '#3dff8a'] };

function drawBigMap() {
    const m = mapCanvas.getContext('2d');
    m.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    const known = [...rooms.values()].filter(r =>
        r.visited || Object.keys(DIRS).some(d => { const n = neighbor(r, d); return n && n.visited; }));
    if (!known.length) return;
    // рисуем только ту часть сетки 9×9, где есть известные комнаты — так клетки крупнее
    const minX = Math.min(...known.map(r => r.gx)), maxX = Math.max(...known.map(r => r.gx));
    const minY = Math.min(...known.map(r => r.gy)), maxY = Math.max(...known.map(r => r.gy));
    const cols = maxX - minX + 1, rowsN = maxY - minY + 1;
    const cell = Math.min(36, Math.floor(mapCanvas.width / cols), Math.floor(mapCanvas.height / rowsN * 1.4));
    const cw = cell - 4, ch = Math.round(cell * 0.7) - 4;
    const ox = (mapCanvas.width - cols * cell) / 2, oy = (mapCanvas.height - rowsN * Math.round(cell * 0.7)) / 2;
    for (const r of known) {
        const x = ox + (r.gx - minX) * cell, y = oy + (r.gy - minY) * Math.round(cell * 0.7);
        const icon = ROOM_ICONS[r.type];
        m.fillStyle = r === room ? '#ffffff' : r.visited ? '#4a4a8a' : '#1c1c3c';
        m.fillRect(x, y, cw, ch);
        m.strokeStyle = icon ? icon[1] : '#2b2b55'; m.lineWidth = 2;
        m.strokeRect(x, y, cw, ch);
        if (icon) {
            m.font = `${Math.round(ch * 0.75)}px sans-serif`; m.textAlign = 'center'; m.textBaseline = 'middle';
            m.fillText(icon[0], x + cw / 2, y + ch / 2 + 1);
        }
    }
    document.getElementById('map-title').textContent = `КАРТА · ЭТАЖ ${floorNum}`;
}

// ---------- 5. Обновляем панели 6 раз в секунду ----------
let lastPanelHtml = '';
setInterval(() => {
    const show = (state === 'play' || state === 'over') && room;
    itemsPanel.hidden = mapPanel.hidden = !show;
    if (!show) return;
    const html = '<h3>ГЕРОИ И ПРЕДМЕТЫ</h3>' + players.map(playerBlock).join('');
    if (html !== lastPanelHtml) { itemsPanel.innerHTML = html; lastPanelHtml = html; }   // перерисовываем, только если что-то изменилось
    drawBigMap();
}, 160);

// ---------- 6. Сеть: клиенту нужны списки предметов ----------
MODS.push({
    save() { return players.map(p => p.items.map(i => [i.icon, i.name, i.rarity])); },
    load(s) { players.forEach((p, i) => p.items = (s[i] || []).map(([icon, name, rarity]) => ({ icon, name, rarity }))); },
});
