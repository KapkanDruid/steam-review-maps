(() => {
  const controls = document.getElementById('published-controls');
  const game = document.getElementById('published-game');
  const language = document.getElementById('published-language');
  const key = controls.dataset.key;
  const lang = controls.dataset.lang;
  if (location.protocol === 'file:') {
    const name = game.selectedOptions[0].textContent;
    controls.replaceChildren(document.createTextNode(name+' · '+(lang==='ru'?'Русский':'English')));
    return;
  }
  function navigate() {
    if (/^[a-f0-9]{24}$/.test(game.value) && ['ru','en'].includes(language.value))
      location.assign(new URL('../'+game.value+'/'+language.value+'.html', location.href));
  }
  game.addEventListener('change', navigate);
  language.addEventListener('change', navigate);
  game.disabled = false;
  language.disabled = false;
  fetch('../../catalog.json', {cache:'no-store'}).then(r => {
    if (!r.ok) throw Error();
    return r.json();
  }).then(({maps}) => {
    const choices = maps.filter(m => /^[a-f0-9]{24}$/.test(m.key)).map(m => {
      const versions = maps.filter(x => x.app_id === m.app_id).length;
      const suffix = versions > 1 ? ' · '+m.analysis+' '+m.effort+(m.since?' · '+m.since:'') : '';
      return new Option(m.game+suffix, m.key, false, m.key === key);
    });
    if (!choices.some(o => o.value === key)) choices.unshift(game.options[0]);
    game.replaceChildren(...choices);
    game.value=key;
  }).catch(() => {
    game.title=lang==='ru'?'Список опубликованных игр временно недоступен':'Published game list is temporarily unavailable';
  });
})();
