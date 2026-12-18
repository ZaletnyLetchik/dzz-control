'use strict';
const $=s=>document.querySelector(s);
const app=$('#app'), modal=$('#modal');
const paths={
  chart:'M3 4v16h18 M7 6h7v2H7z M11 12h9v2h-9z',
  chat:'M20 14a4 4 0 0 1-4 4H9l-6 4V7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4z M7 9h9 M7 13h6',
  releases:'M3 4v7l10 10 8-8L11 3H4a1 1 0 0 0-1 1z M8 8h.1',
  team:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4a4 4 0 0 1 0 7 M22 21v-2a5 5 0 0 0-4-5',
  down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',
  plus:'M12 5v14 M5 12h14',close:'M6 6l12 12M18 6 6 18',
  cloud:'M7.5 19h10a5 5 0 1 0-.3-10A7 7 0 1 0 7.5 19Z',
  geo:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 2v4 M12 18v4 M2 12h4 M18 12h4 M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  defect:'M3 8V5a2 2 0 0 1 2-2h3 M16 3h3a2 2 0 0 1 2 2v3 M21 16v3a2 2 0 0 1-2 2h-3 M8 21H5a2 2 0 0 1-2-2v-3 M8 8h3v3H8z M15 9h.2 M14 14h2v2h-2z M9 15h.2',
  list:'M4 6h.5M4 12h.5M4 18h.5 M9 6h12M9 12h12M9 18h12',
  filter:'M3 7h3m4 0h11M3 17h11m4 0h3 M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  refresh:'M20 10a8 8 0 1 0-1.6 7 M20 4v6h-6',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4',
  exit:'M10 4H4v16h6 M9 12h12m-5-5 5 5-5 5',
  edit:'M4 15 16 3l5 5L9 20l-6 1z M13 6l5 5',
  tick:'m5 12 4 4L19 6',arrow:'M3 12h17m-6-6 6 6-6 6'
};
const icon=(key,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const areas={cloud:'Облачность',geo:'Привязка',defect:'Дефекты'};
const roles={user:'Пользователь', editor:'Разработчик',admin:'Администратор',pending:'Ожидает доступа',blocked:'Заблокирован'};
const states={planned:'В плане',active:'В работе',check:'На проверке',done:'Готово'};
const reviewStates={new:'Новый',review:'На рассмотрении',declined:'Отклонён'};
const pages={plan:'План доработок',feedback:'Отзывы',priorities:'Приоритеты',releases:'Релизы',team:'Команда'};
const months='Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь'.split(' ');
const firstDay=d=>new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(),1));
const date=(v,year=false)=>new Date(v).toLocaleDateString('ru-RU',{timeZone:'UTC',day:'2-digit',month:'short',...(year?{year:'numeric'}:{})}).replace(' г.','');
const plural=(n,one,two,many)=>n+' '+(n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?two:many);
const qty=n=>plural(n,'доработка','доработки','доработок');
const reviews=n=>plural(n,'отзыв','отзыва','отзывов');
let api, db, me, page='plan', view='gantt', month=firstDay(localDay()), collapsed=new Set();
let kindFilter='', area='', component='', status='', owner='', query='', overdue=false, searchOpen=false, timer, epoch=0;
const late=t=>t.status!=='done' && t.ends<iso(localDay());
const staff=()=>managers.includes(me.role);
const member=id=>db.members.find(m=>m.id===id);
const people=()=>db.members.filter(m=>managers.includes(m.role));
const linked=f=>db.tasks.find(t=>t.feedback_id===f.id);
const stateOf=f=>linked(f)?.status || f.state;
const pill=s=>`<span class="pill ${s}">${states[s]||reviewStates[s]||roles[s]}</span>`;
const logo='<div class="brand"><img src="mark.svg" width="38" height="38" alt="">Геоконтроль</div>';
const button=(act,ic,title,cls='plain')=>`<button type="button" class="${cls} square" data-act="${act}" aria-label="${title}" title="${title}">${icon(ic)}</button>`;
function avatar(id,big=false){
  const name=member(id)?.name;
  if(!name) return '<span class="muted" title="Исполнитель не назначен">—</span>';
  const letters=name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
  return `<span class="avatar a${id.charCodeAt(id.length-1)%5} ${big?'big':''}" title="${esc(name)}" aria-label="${esc(name)}">${esc(letters)}</span>`;
}
function toast(msg){
  clearTimeout(timer);
  $('#toast').textContent=msg;
  timer=setTimeout(()=>$('#toast').textContent='',3800);
}
function clearFilters(){kindFilter=area=component=status=owner=query=''; overdue=searchOpen=false;collapsed.clear()}
function header(){
  const unread=db.feedback.filter(f=>stateOf(f)==='new').length;
  return `<header><div class="wrap top">${logo}<nav>
  ${Object.entries(pages).filter(([k])=>k!=='team'||me.role==='admin').map(([k,label],i)=>
    `<button data-act="page:${k}" class="${page===k?'current':''}">${icon(['chart','chat','list','releases','team'][i])}${label}${k==='feedback'&&unread?`<span class="count">${unread}</span>`:''}</button>`).join('')}
  </nav><div class="account">
  ${demo?'<button class="demo" data-act="profile" title="Вымышленные данные хранятся в этом браузере">Демо</button>':''}
  ${button('sync','refresh','Обновить данные')}
  <button data-act="profile" class="profile">${avatar(me.id,true)}<span>${esc(me.name)}<small>${roles[me.role]}</small></span>${icon('down',16)}</button>
  </div></div></header>`;
}
function metrics(){
  return '<div class="metrics">'+Object.entries(areas).map(([k,label])=>{
    const tasks=db.tasks.filter(t=>t.area===k);
    const count=db.feedback.filter(f=>f.area===k).length;
    const percent=tasks.length?Math.round(tasks.reduce((a,t)=>a+t.progress,0)/tasks.length):0;
    return `<button data-act="area:${k}" class="metric ${k}" aria-pressed="${area===k}" title="Показать направление. В кольце — средняя готовность всех доработок">
      <span class="tile">${icon(k,25)}</span>
      <span class="summary">${label}<small>${qty(tasks.length)} <b>·</b> ${reviews(count)}</small></span>
      <span class="ring"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="21" pathLength="100" stroke-dasharray="${percent} 100"/></svg>${percent}%</span>
      </button>`;
  }).join('')+'</div>';
}
function toolbar(){
  const plan=page==='plan';
  return `<div class="tools">
  ${plan?`<div class="switch">${[['gantt','chart','Диаграмма Ганта'],['list','list','Список']].map(([key,ic,label])=>`<button data-act="view:${key}" aria-pressed="${view===key}">${icon(ic)}${label}</button>`).join('')}</div>`:'<strong>'+(staff()?'Все отзывы':'Мои отзывы')+'</strong>'}
  <div class="filters">${button('search','search','Поиск',query?'highlight':'border')}
  <button class="border ${status||owner||area||component||overdue||kindFilter?'highlight':''}" data-act="filters">${icon('filter')}Фильтры${status||owner||area||component||overdue||kindFilter?' •':''}</button></div>
  ${plan&&view==='gantt'?`<div class="calendar">
  ${button('prev','left','Предыдущий месяц')}
  <button data-act="month" class="plain month">${months[month.getUTCMonth()]} ${month.getUTCFullYear()}</button>
  ${button('next','right','Следующий месяц')}
  <button data-act="today" class="border">Сегодня</button></div>`:''}</div>
  <div id="searchbar" ${searchOpen?'':'hidden'}>${icon('search')}<input type="search" aria-label="Поиск" placeholder="Поиск по тексту, компоненту или данным проверки" value="${esc(query)}">${button('search','close','Закрыть поиск')}</div>`;
}
function render(){
  const plan=page==='plan', team=page==='team', roadmap=page==='priorities', releases=page==='releases';
  if(team&&me.role!=='admin') {page='plan';clearFilters();return render()}
  const sub=releases?'Последние известные версии по материалам проектов. Установки на рабочих местах требуют сверки.':roadmap?'Планирование по направлениям · Облачность, привязка и дефекты':plan?'Комплекс входного контроля данных ДЗЗ':team?'Учётные записи, логины и права доступа':staff()?'Обращения пользователей комплекса входного контроля ДЗЗ':'Ваши обращения и ответы разработчиков';
  app.innerHTML=header()+`<main class="wrap"><div class="heading"><div><h1>${pages[page]}</h1><p>${sub}</p></div>
  ${releases?(staff()?'<button class="primary" data-act="edit-release">'+icon('plus',20)+'Добавить версию</button>':''):team||roadmap?'':`<button class="primary" data-act="${plan&&staff()?'task':'review'}">${icon('plus',20)}${plan&&staff()?'Новая доработка':'Отзыв или предложение'}</button>`}</div>
  ${demo&&!team?`<p class="demo-note">${db.snapshot===3?'Демо · Сроки, исполнители, отзывы и ход работ условны.':'Открыты прежние демоданные. Обновлённые примеры доступны через «Демо» → «Сбросить демоданные».'}</p>`:''}
  ${team?teamList():roadmap?priorities():releases?releasePage():metrics()+'<section>'+toolbar()+'<div id="results"></div></section>'}
  </main>`;
  if(!team&&!roadmap&&!releases) results();
}
function results(){
  const plan=page==='plan';
  const all=plan?db.tasks:db.feedback;
  const filtered=all.filter(t=>(plan||!kindFilter||(t.kind||'review')===kindFilter)&&(!area||t.area===area)&&(!status||(plan?t.status:stateOf(t))===status)
    &&(!component||t.component===component)&&(!owner||t.owner===owner)&&(!overdue||late(t))
    &&(!query||[t.title,t.body,productTitles[t.component],t.criteria,t.evidence,...(plan?[]:[feedbackKinds[t.kind]||'Отзыв',t.expected,...facts(t).flat()])].join(' ').toLowerCase().includes(query.trim().toLowerCase())));
  const tags=[feedbackKinds[kindFilter],areas[area],productTitles[component],states[status]||reviewStates[status],member(owner)?.name,overdue?'Просроченные':''].filter(Boolean);
  let html=tags.length?`<div class="tags">${tags.map(esc).join(' · ')}<button data-act="clear">Сбросить фильтры</button></div>`:'';
  if(!filtered.length) html+=empty(all.length?'Ничего не найдено':plan?'План пока пуст':'Отзывов пока нет',all.length?'clear':plan?'page:priorities':'', all.length?'Сбросить фильтры':'Посмотреть приоритеты');
  else if(!plan) html+=feedbackList(filtered);
  else {
    filtered.sort((a,b)=>a.starts.localeCompare(b.starts)||a.id.localeCompare(b.id));
    html+=view==='gantt'?gantt(filtered):taskList(filtered);
  }
  $('#results').innerHTML=html;
  scrollToday();
}
function empty(text,act,label){
  return `<div class="empty">${text}${act?`<button data-act="${act}">${label}</button>`:''}</div>`;
}
function scrollToday(){
  const box=$('.chart'), active=$('.day.now');
  if(box&&active) box.scrollLeft=Math.max(0,active.offsetLeft-(box.clientWidth+$('.fixed').offsetWidth)/2);
}
function gantt(rows){
  const year=month.getUTCFullYear(), m=month.getUTCMonth();
  const end=new Date(Date.UTC(year,m+1,0)), n=end.getUTCDate(), startKey=iso(month), endKey=iso(end);
  const visible=rows.filter(t=>t.starts<=endKey&&t.ends>=startKey);
  if(!visible.length) return empty('На этот месяц доработок нет','jump:'+rows[0].starts,'Перейти к первой доработке');
  const today=localDay(), current=iso(today).slice(0,7)===startKey.slice(0,7);
  const days=Array.from({length:n},(_,i)=>shift(month,i));
  const weekend=d=>[0,6].includes(d.getUTCDay());
  const grid=days.map(d=>`<i class="${weekend(d)?'weekend':''}"></i>`).join('');
  const head=days.map(d=>`<span class="day ${weekend(d)?'weekend':''} ${+d===+today?'now':''}"><small>${['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][d.getUTCDay()]}</small><b>${d.getUTCDate()}</b></span>`).join('');
  function bar(t){
    const from=t.starts<startKey?1:new Date(t.starts).getUTCDate();
    const to=t.ends>endKey?n:new Date(t.ends).getUTCDate();
    const percent=Math.max(0,Math.min(100,((new Date(t.starts)-shift(month,from-1))/86400000+((new Date(t.ends)-new Date(t.starts))/86400000+1)*t.progress/100)*100/(to-from+1)));
    const position=percent>=50?Math.min(50,percent/2+8):Math.max(50,42+percent/2);
    return `<span class="track"><span class="bar ${to-from<2?'tiny':''}" style="left:calc(${100*(from-1)/n}% + 2px);width:calc(${100*(to-from+1)/n}% - 4px);--pct:${percent}%"><b style="left:${position}%" class="${percent>=50?'white':''}">${t.progress}%</b></span></span>`;
  }
  const lines=Object.entries(areas).map(([k,label])=>{
    const group=visible.filter(t=>t.area===k);
    if(!group.length)return '';
    return `<div class="${k}"><button class="line group" data-act="toggle:${k}" aria-expanded="${!collapsed.has(k)}"><span class="fixed">${icon(collapsed.has(k)?'right':'down',16)}${icon(k,19)}${label}<span class="count">${group.length}</span></span></button>
    ${collapsed.has(k)?'':group.map(t=>`<button class="line task" data-act="task:${t.id}" title="${esc(t.title)} · ${date(t.starts,true)} — ${date(t.ends,true)} · ${t.progress}%">
      <span class="fixed"><span class="taskname">${esc(t.title)}${componentLabel(t)}</span><span class="who">${avatar(t.owner)}</span><span>${pill(t.status)}</span></span>${bar(t)}</button>`).join('')}</div>`;
  }).join('');
  return `<div class="chart"><div class="sheet" style="--n:${n}">
    <div class="line head"><div class="fixed"><span>Доработка</span><span class="who">Исполнитель</span><span>Статус</span></div><div class="days">${head}</div></div>
    <div class="grid">${grid}</div>${lines}
    ${current?`<div class="today-line" style="left:calc(var(--fixed) + (100% - var(--fixed)) * ${(today.getUTCDate()-.5)/n})"></div>`:''}
    </div></div><div class="foot">${qty(visible.length)} за месяц <span>Заполнение полосы показывает готовность</span></div>`;
}
function topic(k){return `<span class="topic ${k}">${icon(k)}${areas[k]}</span>`}
function componentLabel(item){
  return item.component?`<small class="product">${esc(productTitles[item.component])}</small>`:'';
}
function taskList(rows){
  return rows.map(t=>`<button class="record" data-act="task:${t.id}">
    ${topic(t.area)}<strong>${esc(t.title)}${componentLabel(t)}</strong><span class="person">${avatar(t.owner)}${esc(member(t.owner)?.name)}</span>
    <span class="${late(t)?'late':''}">${date(t.starts,true)} — ${date(t.ends,true)}</span>
    <b>${t.progress}%</b>${pill(t.status)}</button>`).join('');
}
function feedbackList(rows){
  return rows.sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(f=>`<button class="record review" data-act="review:${f.id}">
    ${topic(f.area)}<span class="snippet"><strong>${esc(f.title)}</strong><small>${esc([feedbackKinds[f.kind]||'Отзыв',f.has_image||f.image_data?'С изображением':'',productTitles[f.component],f.observation?.method,f.observation?.result||f.observation?.verdict,f.body].filter(Boolean).join(' · '))}</small></span>
    <span class="person">${avatar(f.author)}${esc(member(f.author)?.name||'Автор')}</span>
    <span>${date(f.created_at,true)}</span>${pill(stateOf(f))}</button>`).join('');
}
function teamList(){
  return '<div class="directory"><input type="search" id="find-member" placeholder="Поиск по имени, логину или роли" aria-label="Поиск участников" value="'+esc(query)+'">'+(demo?'':'<button class="primary" data-act="invite">Добавить участника</button>')+'</div><section id="directory">'+memberRows()+'</section>';
}
function memberRows(){
  const found=db.members.filter(m=>[m.name,db.contacts.find(c=>c.id===m.id)?.email,roles[m.role]].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  if(!found.length)return '<p class="no-member">Участники не найдены</p>';
  return found.map(m=>`<button class="record member" data-act="member:${m.id}" ${m.id===me.id?'disabled':''}>
    ${avatar(m.id,true)}<strong>${esc(m.name)}${m.id===me.id?' (вы)':''}</strong>
    <span>${esc(db.contacts.find(c=>c.id===m.id)?.email)}</span>${pill(m.role)}${m.id===me.id?'':icon('edit')}</button>`).join('');
}
const alertBox='<div class="error" role="alert"></div>';
const actions=(label='Сохранить')=>`${alertBox}<footer><button type="button" class="border" data-act="close">Отмена</button><button class="primary">${label}</button></footer>`;
function show(title,html,submit){
  modal.classList.remove('zoom');
  modal.innerHTML=`<div class="dialogtitle"><h2 id="label">${esc(title)}</h2>${button('close','close','Закрыть')}</div>`+html;
  modal.setAttribute('aria-labelledby','label');
  modal.showModal();
  modal.scrollTop=0;
  if(submit) bind(modal.querySelector('form'),submit);
}
function bind(form,submit){
  form.onsubmit=async e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    for(const k in data)if(!['password','confirm'].includes(k)&&typeof data[k]==='string')data[k]=data[k].trim();
    const go=form.querySelector('button.primary');
    if(go.disabled)return;
    const err=form.querySelector('.error');
    err.textContent='';
    go.disabled=true;
    try{await submit(data)}
    catch(e){if(!api.uid&&me)login(errorText(e));else err.textContent=errorText(e)}
    finally{go.disabled=false}
  };
}
const errorText=e=>e instanceof TypeError||e.name==='TimeoutError'?'Нет связи с сервером. Проверьте подключение.':e.message;
const input=(label,name,value='',max=120)=>`<label>${label}<input required name="${name}" maxlength="${max}" pattern=".*\\S.*" value="${esc(value)}"></label>`;
const textArea=(label,value='',max=4000,req=true)=>`<label>${label}<textarea name="body" maxlength="${max}" ${req?'required':''}>${esc(value)}</textarea></label>`;
const select=(label,name,opts,value='',disabled=false)=>`<label>${label}<select name="${name}" ${disabled?'disabled':''}>${Object.entries(opts).map(([v,t])=>`<option value="${v}" ${v===value?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const owners=label=>({'':label,...Object.fromEntries(people().map(m=>[m.id,m.name]))});
function filters(){
  const plan=page==='plan';
  show('Фильтры',`<form>${select('Направление','area',{'':'Все направления',...areas},area)}
    <div id="component-slot">${componentSelect(area,component,true)}</div>
    ${plan?'':select('Тип обращения','kind',{'':'Все типы',...feedbackKinds},kindFilter)}
    ${select('Статус','status',{'':'Все статусы',...(!plan?reviewStates:{}),...states},status)}
    ${plan?select('Исполнитель','owner',owners('Все исполнители'),owner)+'<label class="checkbox"><input type="checkbox" name="overdue" '+(overdue?'checked':'')+'>Только просроченные</label>':''}
    ${actions('Применить')}</form>`,data=>{
    kindFilter=data.kind||'';area=data.area;component=data.component;status=data.status;owner=data.owner||'';overdue=!!data.overdue;collapsed.clear();modal.close();render();
  });
  $('dialog [name=area]').onchange=e=>$('#component-slot').innerHTML=componentSelect(e.target.value,'',true);
}
async function save(table,fields,old){
  if(fields.title===''||fields.body===''&&table!=='tasks')throw Error('Заполните обязательные поля.');
  const actor=api.uid;
  await api.write(table,fields,old);
  if(actor!==api.uid)return false;
  modal.close();
  if(!await sync()){toast('Запись сохранена. Обновите данные.'); return false}
  toast(old?'Изменения сохранены':'Запись добавлена');
  return true;
}
function taskForm(id,feedback,idea){
  const t=db.tasks.find(x=>x.id===id);
  const f=feedback||db.feedback.find(x=>x.id===t?.feedback_id);
  const start=idea?'':t?.starts||(view==='gantt'&&page==='plan'&&+month!==+firstDay(localDay())?iso(month):iso(localDay()));
  const end=idea?'':t?.ends||iso(shift(new Date(start),6));
  const k=t?.area||idea?.area||f?.area||area||Object.keys(products).find(a=>Object.hasOwn(products[a],component))||'cloud';
  const base=t||idea||{};
  const selected=(t||idea)?base.component:f?f.component:component;
  if(!staff()){
    if(!t)return;
    show('Доработка',`<div class="detail">${topic(k)}<h3>${esc(t.title)}</h3>${pill(t.status)} <b>${t.progress}%</b>
    ${componentLabel(t)}<p>${esc(t.body)}</p>
    ${t.criteria?`<p><b>Критерий готовности</b><br>${esc(t.criteria)}</p>`:''}
    ${t.evidence?`<p><b>Результат проверки</b><br>${esc(t.evidence)}</p>`:''}
    <p>${icon('calendar')} ${date(start,true)} — ${date(end,true)}</p>
    <div class="person">${avatar(t.owner)}${esc(member(t.owner)?.name||'Нет исполнителя')}</div>
    ${f?`<button data-act="review:${f.id}">Мой отзыв ${icon('arrow')}</button>`:''}</div>`);
    return;
  }
  show(t?'Доработка':'Новая доработка',`<form>
    ${f?`<button type="button" class="link" data-act="review:${f.id}">Из отзыва «${esc(f.title)}» ${icon('arrow')}</button><small>План виден всем участникам. Уберите личные данные из описания.</small>`:''}
    ${idea?'<small>Предложение из обзора от 16.12.2026. Установите согласованные сроки.</small>':''}
    ${input('Название','title',base.title||f?.title)}
    <div class="triple">${select('Направление','area',areas,k,!!(f||idea||t?.initiative))}<div id="component-slot">${componentSelect(k,selected)}</div>
    ${select('Исполнитель','owner',owners('Не назначен'),t?t.owner||'':idea?'':me.id)}</div>
    ${textArea('Описание',base.body,4000,false)}
    <label>Критерий готовности<textarea rows="2" name="criteria" maxlength="1500">${esc(base.criteria)}</textarea></label>
    <label>Результат проверки<textarea rows="2" name="evidence" maxlength="1500" placeholder="Версия, выборка и выводы без закрытых данных">${esc(base.evidence)}</textarea></label>
    <div class="pair"><label>Начало<input type="date" name="starts" required min="2000-01-01" max="2100-12-31" value="${start}"></label>
    <label>Окончание<input type="date" name="ends" required min="2000-01-01" max="2100-12-31" value="${end}"></label></div>
    <div class="pair">${select('Статус','status',states,t?.status||'planned')}<label>Готовность, %<input type="number" step="1" name="progress" required min="0" max="100" value="${t?.progress||0}"></label></div>
    ${actions(t?'Сохранить':'Добавить в план')}</form>`,async data=>{
      if(data.ends<data.starts)throw Error('Окончание должно быть не раньше начала.');
      data.progress=Number(data.progress);
      data.owner=data.owner||null;
      data.area??=k;
      if(idea)data.initiative=idea.key;
      if(f&&!t)data.feedback_id=f.id;
      if(await save('tasks',data,t)){
        if(!t||page!=='plan'||view==='gantt'&&(data.ends<iso(month)||data.starts.slice(0,7)>iso(month).slice(0,7))) month=firstDay(new Date(data.starts));
        if(idea)view='gantt';
        page='plan';clearFilters();render();
      }
    });
  $('dialog [name=area]').onchange=e=>$('#component-slot').innerHTML=componentSelect(e.target.value);
  const s=$('[name=status]'),p=$('[name=progress]');
  s.onchange=()=>{
    if(s.value==='done') p.value=100;
    else if(s.value==='planned')p.value=0;
    else if(+p.value===100)p.value=99;
  };
  p.oninput=()=>{
    if(+p.value===100)s.value='done';
    else if(s.value==='done'||(s.value==='planned'&&+p.value>0))s.value='active';
  };
}
const feedbackKinds={review:'Отзыв',feature:'Новая функция',improvement:'Предложение по доработке',issue:'Ошибка'};
function picturePicker(form){
  const picker=form.querySelector('#picture-file'), panel=form.querySelector('#picture-preview');
  const status=form.querySelector('#picture-status'), remove=form.querySelector('#remove-picture');
  let serial=0, picture='',busy=false,problem='';
  function clear(){
    serial++;busy=false;picture=problem=picker.value='';
    status.textContent='';panel.replaceChildren();remove.hidden=true;
  }
  async function prepare(file){
    clear();
    if(!file)return;
    const turn=serial;
    busy=true;remove.hidden=false;status.textContent='Готовим изображение…';
    let bmp;
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Выберите PNG, JPEG или WebP.');
      if(file.size>12*1024*1024)throw Error('Размер файла превышает 12 МБ.');
      bmp=await createImageBitmap(file).catch(()=>{throw Error('Не удалось прочитать изображение.')});
      if(turn!==serial)return;
      const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:false});
      for(let limit of [2560,2048,1600,1280,960]){
        const scale=Math.min(1,limit/Math.max(bmp.width,bmp.height));
        canvas.width=Math.max(1,Math.round(bmp.width*scale)); canvas.height=Math.max(1,Math.round(bmp.height*scale));
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
        const result=canvas.toDataURL('image/jpeg',limit>=2048 ? 0.93 : 0.83).split(',')[1];
        if(!result||result.length>1398100)continue;
        picture=result;
        const img=new Image();img.src='data:image/jpeg;base64,'+result;img.alt='Предпросмотр вложения';
        panel.replaceChildren(img);
        status.textContent=canvas.width+' × '+canvas.height+' · '+Math.ceil(result.length*3/4096)+' КБ';
        return;
      }
      throw Error('Выберите изображение меньшего размера.');
    }catch(e){if(serial===turn){problem=errorText(e);status.textContent=problem}}
    finally{bmp?.close();if(serial===turn)busy=false}
  }
  picker.onchange=()=>prepare(picker.files[0]);
  remove.onclick=clear;
  form.addEventListener('paste',e=>{
    const f=Array.from(e.clipboardData?.files||[]).find(x=>x.type.startsWith('image/'));
    if(f){e.preventDefault();prepare(f)}
  });
  return ()=>{
    if(busy)throw Error('Дождитесь подготовки изображения.');
    if(problem)throw Error('Исправьте или уберите вложение.');
    return picture;
  };
}
async function loadPicture(f,slot){
  try{
    const data=demo?f.image_data:await api.photo(f.id);
    if(!slot.isConnected)return;
    if(!data?.startsWith('/9j/'))throw Error('Изображение недоступно.');
    const img=new Image();img.alt='Изображение к отзыву';
    img.src='data:image/jpeg;base64,'+data;
    await img.decode();
    const zoom=document.createElement('button');zoom.type='button';zoom.className='border';
    zoom.textContent='Увеличить';
    zoom.onclick=()=>{
      const big=modal.classList.toggle('zoom');
      zoom.textContent=big?'Уменьшить':'Увеличить';
      if(big)slot.scrollIntoView({block:'start'});
    };
    const box=document.createElement('div');box.append(img);
    slot.replaceChildren(box,zoom);
  }catch{slot.textContent='Не удалось загрузить изображение. Откройте карточку повторно.'}
}
function reviewForm(id){
  const f=db.feedback.find(x=>x.id===id);
  if(!f) {
    const k=area||Object.keys(products).find(a=>Object.hasOwn(products[a],component))||'cloud';
    show('Отзыв или предложение',`<form>
      ${select('Тип обращения','kind',feedbackKinds,'review')}
      <div class="pair">${select('Направление','area',areas,k)}<div id="component-slot">${componentSelect(k,component)}</div></div>
      ${input('Тема','title')}
      <label><span id="body-prompt">Описание</span><textarea name="body" required maxlength="4000" placeholder="Что вы делали и что заметили?"></textarea></label>
      <label id="expected-box" hidden>Ожидаемый результат<textarea name="expected" maxlength="1500" placeholder="Как должна работать функция? Как проверить результат?" rows="2"></textarea></label>
      <div class="picture-picker">
        <label>Скриншот или фотография · необязательно
          <input type="file" id="picture-file" accept="image/png,image/jpeg,image/webp"></label>
        <small>PNG, JPEG или WebP до 12 МБ. Можно вставить из буфера обмена. Скройте конфиденциальные данные.</small>
        <div id="picture-preview"></div><small id="picture-status" role="status"></small>
        <button type="button" class="border" id="remove-picture" hidden>Убрать изображение</button>
      </div>
      <details class="case"><summary>Данные проверки · необязательно</summary>
        <div id="facts">${factFields(k,component)}</div></details>
      <small>Текст и изображение увидите вы, разработчики и администраторы.</small>${actions('Отправить')}</form>`,async data=>{
      const image=getPicture();
      if(image)data.image_data=image;
      if(data.kind==='review'){delete data.kind;delete data.expected}
      if(!data.expected)delete data.expected;
      const observation={};
      for(const field in data){
        if(!field.startsWith('fact_'))continue;
        if(data[field])observation[field.slice(5)]=data[field];
        delete data[field];
      }
      if(data.component==='ka150')checkCloudFields(observation);
      if(Object.keys(observation).length)data.observation=observation;
      if(!data.component)delete data.component;
      if(await save('feedback',data)){page='feedback';clearFilters();render()}
    });
    const form=$('dialog form');
    const getPicture=picturePicker(form);
    form.elements.kind.onchange=()=>{
      const kind=form.elements.kind.value;
      $('#expected-box').hidden=kind==='review';
      $('#body-prompt').textContent=({feature:'Какую задачу должна решать функция?',improvement:'Что предлагаете изменить и зачем?',issue:'Как воспроизвести ошибку?',review:'Описание'})[kind];
      form.elements.body.placeholder=kind==='feature'||kind==='improvement'?'Опишите сценарий использования и пользу':'Что вы делали и что заметили?';
    };
    setupReport(form);
    form.addEventListener('change',e=>{
      const name=e.target.name;
      if(!['area','component'].includes(name))return;
      const current=form.elements.area.value;
      if(name==='area')$('#component-slot').innerHTML=componentSelect(current);
      const values=name==='area'?{}:Object.fromEntries(new FormData(form));
      if(current==='cloud'){
        for(const key of Object.keys(values)){
          if(!['fact_version','fact_scene','fact_stage','fact_issue'].includes(key))delete values[key];
        }
      }
      $('#facts').innerHTML=factFields(current,form.elements.component.value,values);
      setupReport(form);
    });
    form.addEventListener('invalid',e=>{if(e.target.closest('.case'))$('.case').open=true},true);
    return;
  }
  const t=linked(f);
  const thread=db.replies.filter(r=>r.feedback_id===id).sort((a,b)=>a.created_at.localeCompare(b.created_at));
  show(feedbackKinds[f.kind]||'Отзыв',`<div class="detail">${topic(f.area)}${componentLabel(f)}
    <h3>${esc(f.title)}</h3><small>${esc(member(f.author)?.name||'Автор')} · ${date(f.created_at,true)}</small>
    <p>${esc(f.body)}</p>
    ${f.expected?`<p><b>Ожидаемый результат</b><br>${esc(f.expected)}</p>`:''}
    ${f.has_image||f.image_data?'<div class="picture-slot" role="status">Загружаем изображение…</div>':''}
    ${factSummary(f)}
    ${t?`<button class="link" data-act="task:${t.id}">${esc(t.title)} · ${t.progress}% ${pill(t.status)}${icon('arrow')}</button>`:staff()?
      `<form id="triage">${select('Статус','state',reviewStates,f.state)}${alertBox}<div class="pair"><button class="primary">Сохранить статус</button><button type="button" class="border" data-act="convert:${id}">В план ${icon('arrow')}</button></div></form>`:pill(f.state)}
    <hr><strong>Обсуждение</strong>
    ${thread.map(r=>`<article><small>${esc(member(r.author)?.name||'Участник')} · ${date(r.created_at,true)}</small><p>${esc(r.body)}</p></article>`).join('')}
    <form id="reply">${textArea('Комментарий','',2000)}${alertBox}<button class="primary">Отправить</button></form></div>`);
  if($('.picture-slot'))loadPicture(f,$('.picture-slot'));
  if($('#triage'))bind($('#triage'),async data=>{await save('feedback',data,f)});
  bind($('#reply'),async data=>{
    if(await save('replies',{...data,feedback_id:id})) reviewForm(id);
  });
}
function profile(){
  show('Учётная запись',`<div class="detail"><div class="person">${avatar(me.id,true)}<strong>${esc(me.name)}</strong> · ${roles[me.role]}</div>
  ${demo?`<p>Демонстрационный режим. Данные вымышлены и хранятся только в этом браузере. Для проверки прав выберите участника.</p>
  ${api.accounts().map(m=>`<button class="choice" data-act="user:${m.id}">${avatar(m.id)}${esc(m.name)}<small>${roles[m.role]}</small></button>`).join('')}
  <button class="border" data-act="reset">Сбросить демоданные</button>`:
  '<p>Логин · '+esc(api.email)+'</p><button class="primary" data-act="set-password">Задать или сменить пароль</button><button class="border" data-act="logout">'+icon('exit')+'Выйти</button>'}</div>`);
}
function screen(html){
  modal.close();modal.replaceChildren();db=me=null;
  app.innerHTML='<main class="auth">'+logo+html+'</main>';
}
function login(message='',mode='password',email='',notice=false){
  const version=++epoch;
  const titles={password:'Вход в сервис',manual:'Вход по коду',mail:'Вход по ссылке',recover:'Восстановление пароля'};
  const labels={password:'Войти',manual:'Войти',mail:'Получить ссылку',recover:'Отправить ссылку'};
  screen(`<h1>${titles[mode]}</h1>
    <p>${mode==='recover'?'Введите почту учётной записи. Ссылка позволит задать новый пароль.':'Комплекс входного контроля данных ДЗЗ'}</p>
    <form>
    <label>Логин · рабочая почта<input type="email" name="email" autocomplete="username" value="${esc(email)}" required maxlength="254"></label>
    ${mode==='password'?'<label>Пароль<input type="password" name="password" autocomplete="current-password" required></label>':''}
    ${mode==='manual'?'<label>Одноразовый код<input name="token" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6,10}" required></label>':''}
    ${notice?'<p role="status" class="auth-note">'+esc(message)+'</p>':''}
    <div class="error" role="alert">${notice?'':esc(message)}</div>
    <button class="primary">${labels[mode]}</button></form>
    <div class="auth-options">
    ${mode==='password'?'<button class="plain" data-act="recover">Забыли пароль?</button>':'<button class="plain" data-act="password">Войти с паролем</button>'}
    ${mode!=='manual'?'<button class="plain" data-act="manual">У меня есть код от администратора</button>':''}
    ${mode!=='mail'&&mode!=='recover'?'<button class="plain" data-act="mail">Войти по ссылке из письма</button>':''}
    </div>
    ${mode==='password'?'<small>Впервые здесь? Войдите по коду или ссылке, затем задайте пароль в профиле.</small>':''}`);
  bind($('form'),async data=>{
    try{
      if(mode==='mail'||mode==='recover'){
        if(mode==='mail')await api.code(data.email);else await api.recover(data.email);
        if(version===epoch)login(mode==='mail'?'Откройте ссылку из письма или введите полученный код.':'Если почта зарегистрирована и отправка доступна, на неё придёт ссылка. Проверьте спам. Если письма нет, запросите код у администратора.',mode==='mail'?'manual':'password',data.email,true);
        return;
      }
      if(mode==='manual')await api.login(data.email,data.token);
      else await api.passwordLogin(data.email,data.password);
      if(version===epoch)await sync();else api.logout();
    }catch(e){if(version===epoch) $('.error').textContent=errorText(e)}
  });
}
function passwordForm(recovery=false){
  const address=api.email;
  const title=recovery?'Восстановление пароля':'Задать или сменить пароль';
  const content=`<form id="new-password"><p>Логин · ${esc(address)}</p>
    <label>Новый пароль<input type="password" name="password" required minlength="12" maxlength="72" autocomplete="new-password"></label>
    <small>От 12 символов. Используйте отдельный пароль для «Геоконтроля».</small>
    <label>Повторите пароль<input type="password" name="confirm" required minlength="12" maxlength="72" autocomplete="new-password"></label>
    <div class="error" role="alert"></div>
    <button class="primary">Сохранить пароль</button>
    <button type="button" class="plain" data-act="${recovery?'logout':'close'}">Отмена</button></form>`;
  if(recovery)screen('<h1>'+title+'</h1>'+content);else show(title,content);
  bind($('#new-password'),async data=>{
    if(data.password!==data.confirm)throw Error('Пароли не совпадают.');
    if(data.password.trim().length<12)throw Error('Введите не менее 12 символов без крайних пробелов.');
    if(new TextEncoder().encode(data.password).length>72)throw Error('Пароль превышает 72 байта. Сократите его.');
    await api.setPassword(data.password);
    api.logout(true);
    clearFilters();page='plan';
    login('Пароль сохранён. Войдите с новым паролем.','password',address,true);
  });
}
async function sync(){
  const rev=++epoch;
  try{
    const next=await api.read();
    if(rev!==epoch)return false;
    const user=next.members.find(m=>m.id===api.uid);
    if(!activeRoles.includes(user?.role)){
      screen(`<h2>${user?.role==='blocked'?'Доступ закрыт':'Ожидается доступ'}</h2><p>Обратитесь к администратору комплекса.</p><button class="primary" data-act="sync">Проверить доступ</button><button class="plain" data-act="logout">Выйти</button>`);
      return false;
    }
    if(me&&me.role!==user.role){modal.close();clearFilters()}
    db=next;me=user;
    render();
    return true;
  }catch(e){
    if(rev!==epoch)return false;
    if(!demo&&!api.uid)login(errorText(e));
    else if(!me)screen(`<p>${esc(errorText(e))}</p><button class="primary" data-act="sync">Повторить</button>`);
    else toast(errorText(e));
    return false;
  }
}
function goMonth(d){
  if(d.getUTCFullYear()<2000||d.getUTCFullYear()>2100)return;
  month=firstDay(d);collapsed.clear();render();
}
document.addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-act]');
  if(!btn||btn.disabled)return;
  const [act,id]=btn.dataset.act.split(':');
  switch(act){
    case 'release':releaseInfo(id);break;
    case 'edit-release':releaseForm(id);break;
    case 'next-release':releaseForm(id,true);break;
    case 'rel-view':releaseView=id;render();break;
    case 'page':releaseView='current';page=id;clearFilters();render();break;
    case 'view':view=id;render();break;
    case 'area':area=area===id?'':id;component='';collapsed.clear();render();break;
    case 'clear':clearFilters();render();break;
    case 'search':
      searchOpen=!searchOpen;
      if(!searchOpen)query='';
      render();if(searchOpen)$('#searchbar input').focus();break;
    case 'toggle':
      if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);
      results();break;
    case 'filters':filters();break;
    case 'prev':goMonth(shift(month,-1));break;
    case 'next':goMonth(shift(month,32));break;
    case 'today':goMonth(localDay());break;
    case 'jump':goMonth(new Date(id));break;
    case 'month':
      show('Перейти к месяцу',`<form><label>Месяц<input type="month" name="target" min="2000-01" max="2100-12" required value="${iso(month).slice(0,7)}"></label>${actions('Перейти')}</form>`,data=>{
        if(!/^\d{4}-(0[1-9]|1[012])$/.test(data.target))throw Error('Введите месяц в формате ГГГГ-ММ');
        modal.close();goMonth(new Date(data.target+'-01'));
      });break;
    case 'task':taskForm(id);break;
    case 'plan':if(staff()&&proposal(id))taskForm(null,null,proposal(id));break;
    case 'review':reviewForm(id);break;
    case 'convert':taskForm(null,db.feedback.find(f=>f.id===id));break;
    case 'manual':case 'password':case 'recover':case 'mail':
      if(!api.uid)login('',act,$('input[name=email]')?.value||'');break;
    case 'set-password':if(!demo&&me)passwordForm();break;
    case 'invite':{
      if(demo||me?.role!=='admin')break;
      const addr=db.contacts.find(c=>c.id===id)?.email;
      show(id?'Новый одноразовый код':'Добавить участника',`<form>
        ${id?'<p>'+esc(addr)+'</p>':'<label>Почта участника<input name="email" type="email" required maxlength="254"></label>'}
        <p>Передайте код лично владельцу адреса. Новый участник получит доступ после назначения роли в разделе «Команда».</p>
        ${actions('Выдать код')}</form>`,async data=>{
        const actor=api.uid;
        const result=await api.invite(id?{id}:data);
        if(actor!==api.uid||!modal.open)return;
        if(!await sync()||me?.role!=='admin')return;
        show('Код для входа',`<div class="detail"><p>${esc(result.email)}</p><h2>${esc(result.code)}</h2>
          <p>Передайте одноразовый код по защищённому каналу. На странице входа выберите «У меня есть код от администратора». После входа задайте пароль в профиле.</p>
          <button class="primary" data-act="close">Закрыть</button></div>`);
      });break;
    }
    case 'member':{
      const m=member(id);
      show('Участник',`<form><p>Логин · ${esc(db.contacts.find(c=>c.id===id)?.email)}</p>${input('Имя','name',m.name,80)}${select('Роль','role',roles,m.role)}${!demo&&!['admin','blocked'].includes(m.role)?'<button type="button" class="border" data-act="invite:'+m.id+'">Выдать код для входа или сброса пароля</button>':''}${actions()}</form>`,data=>save('members',data,m));break;
    }
    case 'profile':profile();break;
    case 'close':modal.close();break;
    case 'sync':if(await sync())toast('Данные обновлены');break;
    case 'reset':show('Сбросить демоданные?',`<form><p>Все локальные изменения будут потеряны.</p>${actions('Сбросить')}</form>`,()=>{api.reset();start()});break;
    case 'user':api.switchTo(id);start();break;
    case 'logout':if(demo){api.switchTo('1');start()}else{api.logout();start()}break;
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='find-member'){query=e.target.value;$('#directory').innerHTML=memberRows()}
  if(e.target.matches('#searchbar input')){query=e.target.value;results()}
});
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});
window.addEventListener('resize',scrollToday);
function start(){
  clearFilters();page='plan';view='gantt';month=firstDay(localDay());screen('');
  if(demo)sync();else login();
}
try{
  api=demo?offline():online();
  const link=new URLSearchParams(location.hash.slice(1));
  if(!demo&&(link.has('access_token')||link.has('error'))){
    history.replaceState(null,'',location.pathname);
    screen('<p>Проверяем ссылку…</p>');
    api.accept(link).then(email=>{
      if(link.get('type')==='recovery')return passwordForm(true);
      screen('<h1>Вход в сервис</h1><p>'+esc(email)+'</p><button class="primary" data-act="sync">Продолжить</button><button class="plain" data-act="logout">Другой адрес</button>');
    }).catch(e=>login(errorText(e))).finally(()=>{link.delete('access_token');link.delete('refresh_token')});
  }else start();
  if(!demo)setInterval(()=>{if(api.uid&&me&&!document.hidden&&!modal.open&&!searchOpen&&document.activeElement?.id!=='find-member')sync()},60000);
}catch(e){screen('<p>'+esc(errorText(e))+'</p>')}
