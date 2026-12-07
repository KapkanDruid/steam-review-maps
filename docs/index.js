fetch('catalog.json',{cache:'no-store'}).then(r=>r.json()).then(({maps})=>{
  for(const m of maps){const li=document.createElement('li');li.append(document.createTextNode(m.game+' ('+m.analysis+') '));
    for(const lang of ['ru','en']){const a=document.createElement('a');a.textContent=lang.toUpperCase();a.href='maps/'+m.key+'/'+lang+'.html';li.append(a,' ')}document.querySelector('#maps').append(li)}
  if(!maps.length)document.querySelector('#empty').textContent='No maps published yet.';
}).catch(()=>document.querySelector('#empty').textContent='Catalog temporarily unavailable.');