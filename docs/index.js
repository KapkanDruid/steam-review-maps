const list = document.getElementById('maps');
const message = document.getElementById('empty');

async function loadCatalog() {
  const response = await fetch('catalog.json', {cache:'no-store'});
  if (!response.ok) throw Error();
  const {maps} = await response.json();
  for (const map of maps) {
    const row = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = map.game;
    row.append(title, ' · ');
    for (const [lang,label] of [['ru','Русский'],['en','English']]) {
      const link = document.createElement('a');
      link.href = 'maps/'+map.key+'/'+lang+'.html';
      link.textContent = label;
      row.append(link, ' ');
    }
    const detail = document.createElement('p');
    detail.textContent = 'Анализ / Analysis — '+map.analysis+' ('+map.effort+'). Перевод / Translation — '+map.translation+'.';
    row.append(detail);
    list.append(row);
  }
  if (!maps.length) message.textContent = 'Опубликованных карт пока нет. / No maps published yet.';
}
loadCatalog().catch(() => {message.textContent='Не удалось загрузить каталог. / Catalog temporarily unavailable.';});
