'use strict';
const $=id=>document.getElementById(id);
const number=n=>new Intl.NumberFormat('ru-RU').format(n);
const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
const model=id=>String(id||'').replace(/^gpt-/,'GPT-').replace(/-(luna|terra|sol|astra)$/i,(_,family)=>' '+family[0].toUpperCase()+family.slice(1));
const pageSize=30;
let catalog=[], selected, view='topics', rows=[], filtered=[], page=1, generation=0, request;
const datasets=new Map();

function link(parent,label,href,{download,action}={}) {
  const a=node('a',label);a.href=href;
  if(download)a.download=download;
  if(action)a.className='action';
  parent.append(a);return a;
}
function navigation() {
  const query=$('game-search').value.trim().toLocaleLowerCase();
  const groups=new Map();
  for(const m of catalog){
    if(![m.game,m.app_id,m.analysis,m.translation,model(m.analysis),model(m.translation)].join(' ').toLocaleLowerCase().includes(query))continue;
    if(!groups.has(m.app_id))groups.set(m.app_id,[]);
    groups.get(m.app_id).push(m);
  }
  const nav=$('games');nav.replaceChildren();
  if(!groups.size){nav.append(node('p','Игры не найдены.'));return;}
  for(const maps of groups.values()){
    const group=node('div');group.className='game-group';
    const name=node('p',maps[0].game);name.className='game-name';group.append(name);
    for(const m of maps){
      const b=node('button',model(m.analysis)+' · '+m.effort);b.type='button';b.className='run';
      b.setAttribute('aria-label',m.game+' · '+model(m.analysis)+' '+m.effort);
      b.setAttribute('aria-current',String(m.key===selected?.key));
      b.append(node('small',number(m.reviews)+' отзывов'+(m.since?' · с '+m.since:'')));
      if(m.snapshot_date)b.append(node('small','Срез · '+m.snapshot_date+' (UTC)'));
      b.onclick=()=>select(m,view,true);group.append(b);
    }
    nav.append(group);
  }
}
function select(m,nextView,remember=false) {
  if(selected?.key!==m.key)datasets.clear();
  selected=m;view=nextView==='reviews'?'reviews':'topics';
  if(remember){
    const url=new URL(location.href);url.searchParams.set('map',m.key);url.searchParams.set('view',view);
    if(url.href!==location.href)history.pushState(null,'',url);
  }
  navigation();$('game-detail').hidden=false;$('notice').hidden=true;
  $('name').textContent=m.game;document.title=m.game+' · Steam Review Maps';
  $('models').textContent='Анализ — '+model(m.analysis)+' · '+m.effort+'　 Перевод — '+model(m.translation)+'　 AppID '+m.app_id;
  $('snapshot-date').textContent=m.snapshot_date?'Дата среза · '+m.snapshot_date+' (UTC)':'Дата среза не зафиксирована';
  $('review-count').textContent=number(m.reviews);$('claim-count').textContent=number(m.claims);$('topic-count').textContent=number(m.topics);
  $('period').textContent=m.since?'С '+m.since+' включительно (UTC)':'Все отзывы в опубликованном срезе';
  const base='maps/'+m.key+'/';
  $('maps').replaceChildren();$('downloads').replaceChildren();
  const filename=m.game.replace(/[<>:"/\\|?*]/g,'-')+' — '+m.app_id;
  for(const [lang,label] of [['ru','Карта на русском'],['en','Map in English']]){
    link($('maps'),label,base+lang+'.html',{action:true});
    link($('downloads'),'Карта '+lang.toUpperCase()+' (HTML)',base+lang+'.html',{download:filename+' — '+lang+'.html'});
  }
  for(const [file,label] of [['reviews','Отзывы'],['claims','Утверждения'],['topics','Темы']])
    link($('downloads'),label+' (CSV)',base+file+'.csv',{download:filename+' — '+file+'.csv'});
  link($('maps'),'Steam ↗','https://store.steampowered.com/app/'+m.app_id+'/');
  $('topics-tab').setAttribute('aria-pressed',String(view==='topics'));
  $('reviews-tab').setAttribute('aria-pressed',String(view==='reviews'));
  $('table-title').textContent=view==='topics'?'Каталог тем':'Отзывы и анализ';
  $('data-search').value='';$('data-search').placeholder=view==='topics'?'Поиск по названиям и определениям':'Поиск по отзывам, анализу или Steam ID отзыва';
  $('data-label').textContent=$('data-search').placeholder;
  loadData(base);
}

// The writer quotes every field. Read doubled quotes and multi-line reviews as one cell.
function readReviews(csv) {
  const parsed=[];let row=[],value='',quoted=false,headers;
  const add=()=>{
    row.push(value);
    if(!headers)headers=row;
    else {
      if(row.length!==headers.length)throw Error('Неверное число полей CSV');
      // The CSV writer escapes formula-like cells and literal leading apostrophes.
      parsed.push(Object.fromEntries(headers.map((h,i)=>[h,row[i].replace(/^'/,'')])));
    }
    row=[];value='';
  };
  csv=csv.replace(/^\uFEFF/,'');
  for(let i=0;i<csv.length;i++){
    const c=csv[i];
    if(c==='"'){
      if(quoted && csv[i+1]==='"'){value+='"';i++;}else quoted=!quoted;
    }else if(!quoted && c===','){row.push(value);value='';}
    else if(!quoted && (c==='\n'||c==='\r')){if(c==='\r'&&csv[i+1]==='\n')i++;add();}
    else value+=c;
  }
  if(quoted)throw Error('Незакрытое поле CSV');
  if(value||row.length)add();
  return parsed;
}
async function loadData(base) {
  const ticket=++generation;
  request?.abort();request=new AbortController();
  rows=[];filtered=[];page=1;$('topic-rows').replaceChildren();$('review-rows').replaceChildren();
  $('topic-wrap').hidden=true;$('review-rows').hidden=true;$('pager').hidden=true;$('matches').textContent='';
  $('data-status').textContent=view==='topics'?'Загружаем темы…':'Загружаем отзывы…';
  try{
    let data=datasets.get(view);
    if(!data){
      const r=await fetch(base+(view==='topics'?'topics.json':'reviews.csv'),{signal:request.signal});
      if(!r.ok)throw Error();
      data=view==='topics'?await r.json():readReviews(await r.text());
      if(ticket!==generation)return;
      datasets.set(view,data);
    }
    if(ticket!==generation)return;
    rows=data;applyFilter();
  }catch(e){if(ticket===generation)$('data-status').textContent='Не удалось загрузить данные игры. Обновите страницу, чтобы повторить.';}
}
function applyFilter() {
  const q=$('data-search').value.trim().toLocaleLowerCase();
  const keys=view==='topics'?['ru','en','definition_ru','definition_en']:['ID отзыва Steam','Оригинал','Анализ RU','Анализ EN'];
  filtered=q?rows.filter(r=>keys.some(k=>String(r[k]||'').toLocaleLowerCase().includes(q))):rows;page=1;renderRows();
}
function reviewCard(r) {
  const article=node('article');article.className='review';
  const head=node('div',(r['Рекомендует']==='1'?'Рекомендует':'Не рекомендует')+' · '+r['Язык']+' · '+r['ID отзыва Steam']);head.className='review-head';
  const profile=r['Профиль Steam'];
  if(/^https:\/\/steamcommunity\.com\/(?:profiles\/\d+|id\/[\w-]+)\/?$/.test(profile)){
    head.append(' · ');link(head,'Отзыв в Steam ↗',profile.replace(/\/$/,'')+'/recommended/'+selected.app_id+'/');
  }
  article.append(head,node('p',r['Оригинал']));
  if(r['Анализ RU']||r['Анализ EN']){
    const details=node('details');details.append(node('summary','Анализ RU / EN'),node('p',r['Анализ RU']),node('p',r['Анализ EN']));article.append(details);
  }
  return article;
}
function renderRows() {
  $('topic-wrap').hidden=view!=='topics'||!filtered.length;$('review-rows').hidden=view!=='reviews'||!filtered.length;
  $('data-status').textContent=filtered.length?'':'По этому запросу ничего не найдено.';
  $('matches').textContent=number(filtered.length)+' из '+number(rows.length);
  const target=$(view==='topics'?'topic-rows':'review-rows');target.replaceChildren();
  for(const r of filtered.slice((page-1)*pageSize,page*pageSize)){
    if(view==='reviews'){target.append(reviewCard(r));continue;}
    const tr=node('tr'),td=node('td');td.append(node('strong',r.ru),node('p',r.definition_ru),node('p',r.en));
    if(r.definition_en){const en=node('details');en.append(node('summary','English'),node('p',r.definition_en));td.append(en);}
    tr.append(td,...['reviews','positive','negative'].map(k=>node('td',number(r[k]))));target.append(tr);
  }
  const last=Math.max(1,Math.ceil(filtered.length/pageSize));
  $('pager').hidden=last===1;$('prev').disabled=page===1;$('next').disabled=page>=last;
  $('page').textContent=page+' / '+last;
}
function fromUrl() {
  const query=new URLSearchParams(location.search);
  select(catalog.find(m=>m.key===query.get('map'))||catalog[0],query.get('view'));
}
$('game-search').oninput=navigation;$('data-search').oninput=applyFilter;
$('prev').onclick=()=>{page--;renderRows();};$('next').onclick=()=>{page++;renderRows();};
$('topics-tab').onclick=()=>select(selected,'topics',true);$('reviews-tab').onclick=()=>select(selected,'reviews',true);
window.addEventListener('popstate',()=>{if(catalog.length)fromUrl();});
(async()=>{
  try{
    const response=await fetch('catalog.json',{cache:'no-store'});if(!response.ok)throw Error();
    const {maps}=await response.json();catalog=maps.filter(m=>/^[a-f0-9]{24}$/.test(m.key)&&Number.isInteger(m.app_id));
    $('catalog-count').textContent='Игр: '+number(new Set(catalog.map(m=>m.app_id)).size)+' · Анализов: '+number(catalog.length);
    if(catalog.length)fromUrl();
    else $('notice').textContent='Опубликованных карт пока нет.';
  }catch(e){$('notice').textContent='Не удалось загрузить каталог. Обновите страницу, чтобы повторить.';}
})();
