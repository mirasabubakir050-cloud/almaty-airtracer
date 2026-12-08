// Получает границы 8 районов Алматы из OpenStreetMap (Nominatim) и пишет public/districts.geojson.
// Запуск: npm run fetch-districts   (нужен интернет, Node 18+). Данные © OpenStreetMap contributors (ODbL).
const fs = require('fs'), path = require('path');
const NAMES = ['Алмалинский', 'Медеуский', 'Бостандыкский', 'Ауэзовский', 'Турксибский', 'Жетысуский', 'Алатауский', 'Наурызбайский'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const features = [], missing = [];
  for (const name of NAMES) {
    const url = 'https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&polygon_threshold=0.0005&limit=1&accept-language=ru&q=' + encodeURIComponent(name + ' район, Алматы');
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'EcoTrackerAlmaty-hackathon/1.0' } });
      const j = await r.json();
      const g = j[0] && j[0].geojson;
      if (g && /Polygon/.test(g.type)) { features.push({ type: 'Feature', properties: { name, osm: j[0].display_name, src: 'OpenStreetMap contributors (ODbL)' }, geometry: g }); console.log('OK  ', name, '->', j[0].display_name); }
      else { missing.push(name); console.log('НЕТ ', name); }
    } catch (e) { missing.push(name); console.log('ОШИБКА', name, e.message); }
    await sleep(1100); // лимит Nominatim: 1 запрос в секунду
  }
  fs.mkdirSync(path.join(__dirname, '..', 'public'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'public', 'districts.geojson'), JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(`Готово: ${features.length}/8 районов.` + (missing.length ? ' Не найдены: ' + missing.join(', ') : ''));
})();
