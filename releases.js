'use strict';
const releaseStages={release:'Выпуск',test:'Стендовая сборка',archive:'Архивная поставка'};
let releaseView='current';
const releaseDate=r=>r.released_on?date(r.released_on,true):'Дата не указана';
const releaseId=r=>r.area+'/'+r.product.trim().toLowerCase();
const releaseLines=r=>r.changes.split('\n').map(x=>x.trim()).filter(Boolean);
const versionOrder=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
function releaseList(){
  return [...(db.releases||[])].sort((a,b)=>
    (b.released_on||'').localeCompare(a.released_on||'')||
    versionOrder.compare(b.version,a.version)||a.product.localeCompare(b.product,'ru'));
}
function releaseChanges(r,limit=Infinity){
  return '<ul class="change-list">'+releaseLines(r).slice(0,limit).map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>';
}
function releaseHeading(r){
  return `<div class="rel-meta">${topic(r.area)}<span>${releaseDate(r)}</span></div>
    <div class="rel-title"><h2>${esc(r.product)}</h2><strong>${esc(r.version)}</strong></div>
    <small>${releaseStages[r.stage]}${r.platform?' · '+esc(r.platform):''}</small>`;
}
function releasePage(){
  const all=releaseList(), seen=new Set(), journal=releaseView==='changes';
  const rows=all.filter(r=>{
    if(area&&r.area!==area)return false;
    if(journal)return !!releaseLines(r).length;
    if(seen.has(releaseId(r)))return false;
    seen.add(releaseId(r));return true;
  });
  // Prefer packaged software over test builds when several products share a date.
  rows.sort((a,b)=>(b.released_on||'').localeCompare(a.released_on||'')||
    Number(a.stage==='test')-Number(b.stage==='test')||
    a.product.localeCompare(b.product,'ru'));
  const switcher=(options,action,value)=>Object.entries(options).map(([k,label])=>
    `<button data-act="${action}:${k}" aria-pressed="${k===value}">${action==='area'&&k?icon(k,16):''}${label}</button>`).join('');
  return `<div class="rel-tools">
    <div class="switch priority-tabs">${switcher({'':'Все направления',...areas},'area',area)}</div>
    <div class="switch rel-switch">${switcher({current:'Текущие версии',changes:'Последние доработки'},'rel-view',releaseView)}</div>
  </div>
  <div class="rel-count">${journal?'Записей с изменениями':'Программ и сборок'} · ${rows.length}</div>
  ${!rows.length?empty('Для этого направления пока нет записей.'):journal?
    '<section class="rel-journal">'+rows.map(r=>`<article class="rel-entry ${r.area}">
      <div>${topic(r.area)}<small>${releaseDate(r)}</small></div>
      <div><button class="rel-link" data-act="release:${r.id}">${esc(r.product)} · ${esc(r.version)} ${icon('arrow',15)}</button>
      ${releaseChanges(r)}<small>${releaseStages[r.stage]}</small></div></article>`).join('')+'</section>':
    '<div class="rel-grid">'+rows.map(r=>`<section class="rel-card ${r.area}">
      <div class="rel-head">${releaseHeading(r)}</div>
      <div class="rel-body"><p>${esc(r.summary)}</p>
      ${r.changes?'<h3>Что изменилось</h3>'+releaseChanges(r,2):''}</div>
      <button class="rel-link" data-act="release:${r.id}">Подробнее о версии ${icon('arrow',16)}</button>
    </section>`).join('')+'</div>'}`;
}
function releaseInfo(id){
  const r=db.releases.find(x=>x.id===id);
  if(!r)return;
  const history=releaseList().filter(x=>releaseId(x)===releaseId(r));
  show('О версии',`<div class="rel-info ${r.area}">${releaseHeading(r)}
    <p>${esc(r.summary)}</p>
    ${r.changes?'<h3>Что изменилось</h3>'+releaseChanges(r):''}
    ${r.notes?'<h3>Проверка и ограничения</h3><p>'+esc(r.notes)+'</p>':''}
    <small>Источник · ${esc(r.source)}</small>
    ${history.length>1?'<h3>История версий</h3><div class="history">'+history.map(x=>`<button class="border" data-act="release:${x.id}" ${r===x?'disabled':''}>${esc(x.version)}</button>`).join('')+'</div>':''}
    ${staff()?`<footer><button class="border" data-act="edit-release:${r.id}">Изменить</button>
      <button class="primary" data-act="next-release:${r.id}">Новая версия</button></footer>`:''}</div>`);
}
function releaseForm(id,next=false){
  if(!staff())return;
  const from=db.releases.find(r=>r.id===id), original=next?null:from;
  const field=(k,title,max,required=false)=>`<label>${title}<textarea rows="3" name="${k}" maxlength="${max}" ${required?'required':''}>${esc((next&&k==='summary'?from:original)?.[k])}</textarea></label>`;
  show(original?'Изменить сведения о версии':'Добавить версию',`<form class="release-form">
    <div class="pair">${select('Направление','area',areas,from?.area||area||'cloud')}${select('Вид поставки','stage',releaseStages,from?.stage||'release')}</div>
    ${input('Программа','product',from?.product,90)}
    <div class="pair">${input('Версия или название сборки','version',original?.version,60)}
    <label>Дата выпуска<input type="date" name="released_on" min="2000-01-01" max="${iso(localDay())}" value="${original?original.released_on||'':iso(localDay())}"></label></div>
    ${input('Платформа или тип данных','platform',from?.platform,120)}
    ${field('summary','Назначение программы',1200,true)}
    ${field('changes','Внесённые доработки · каждая с новой строки',4000)}
    ${field('notes','Что проверено и какие есть ограничения',1500)}
    ${input('Источник сведений','source',original?.source,300)}
    <small>Карточку увидят все участники с доступом. Не указывайте пароли и внутренние адреса.</small>
    ${actions(original?'Сохранить':'Добавить версию')}</form>`,async data=>{
      if(!data.summary)throw Error('Опишите назначение программы.');
      data.released_on||=null;
      data.changes=releaseLines(data).join('\n');
      if(!data.released_on&&!original&&db.releases.some(x=>releaseId(x)===releaseId(data)))throw Error('Для следующей версии укажите дату выпуска.');
      if(db.releases.some(x=>x.id!==original?.id&&releaseId(x)===releaseId(data)&&x.version.toLowerCase()===data.version.toLowerCase()))throw Error('Такая версия уже есть. Откройте её карточку для редактирования.');
      if(await save('releases',data,original)){
        area=data.area;releaseView='current';render();
      }
    });
}
