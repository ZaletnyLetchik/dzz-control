'use strict';
// Reference snapshot. Only an explicit save creates a scheduled task.
const products={
  cloud:{cloudseg:'CloudSeg · Windows',diag:'Диагностика CloudSeg',ka150:'КА-150 L2 · Linux'},
  geo:{georef:'georef_check',qgis:'QGIS · ручная проверка'},
  defect:{mapper:'DefectMapper',net:'BloomNet',set:'BloomSet',finder:'BloomFinder'}
};
const productTitles=Object.assign({},...Object.values(products));
const catalog=()=>db?.catalog||{initiatives:[],summaries:{}};
const proposal=key=>catalog().initiatives.find(i=>i.key===key);

function priorities(){
  const {initiatives,summaries}=catalog();
  if(!initiatives.length)return empty('Список приоритетов пока не загружен.');
  const tabs=Object.entries({'':'Все направления',...areas}).map(([k,label])=>
    `<button data-act="area:${k}" aria-pressed="${area===k}">${k?icon(k,16):''}${esc(label)}</button>`).join('');
  return `<div class="switch priority-tabs">${tabs}</div><div class="priority-grid ${area?'single':''}">${Object.entries(summaries).filter(([k])=>Object.hasOwn(areas,k)&&(!area||k===area)).map(([k,[version,note,...points]])=>{
    const rows=initiatives.filter(i=>i.area===k);
    return `<section class="brief ${k}">
      <div class="brief-head"><h2>${topic(k)}</h2><strong>${esc(version)}</strong><p>${esc(note)}</p></div>
      <details class="guide"><summary>Как читать результаты</summary>
      ${points.map(([label,txt])=>`<strong>${esc(label)}</strong><p>${esc(txt)}</p>`).join('')}</details>
      <h3>Предложенные работы</h3>
      ${rows.map((i,n)=>{
        const t=db.tasks.find(x=>x.initiative===i.key);
        return `<div class="priority">
          <details><summary><span>${n+1}</span><div><strong>${esc(i.title)}</strong><small>${productTitles[i.component]}</small></div></summary>
          <p>${esc(i.body)}</p><p><strong>Критерий готовности</strong> · ${esc(i.criteria)}</p></details>
          ${t?`<button data-act="task:${t.id}" title="Открыть задачу">${pill(t.status)}${icon('right',14)}</button>`:
            staff()?`<button class="border" data-act="plan:${esc(i.key)}">${icon('plus',15)} В план</button>`:'<small>Без срока</small>'}
          </div>`;
      }).join('')}
    </section>`;
  }).join('')}</div>`;
}

// These optional fields belong to the private review, never to the shared task.
const caseFields={
  cloud:[
    ['stage','Этап',{input:'Чтение TIFF и метаданных',queue:'Очередь и блокировки',model:'Расчёт маски',contour:'Контуры и ручная правка',pages:'Страницы и кэш',storage:'Хранилище и архив',database:'Запись в БД',audit:'Диагностика',compare:'Сравнение с эталоном'}],
    ['issue','Наблюдение',{miss:'Пропуск облаков',false:'Ложное выделение',border:'Граница облака',nodata:'Область NoData',truncated:'Неполный TIFF',repeat:'Повторная обработка',error:'Ошибка',other:'Другое'}]
  ],
  cloudseg:[
    ['product','Продукт',{mss:'КА-150 L2 MSS',psh:'КА-150 PSH',pan:'PAN',zorky:'Зоркий-2М',jilin:'Jilin',resurs:'Ресурс-П',other:'Другой'}],
    ['mode','Режим моделей',{standard:'Стандартный',fast:'Скоростной'}],
    ['model','Источник маски',{ocm:'OmniCloudMask',unet:'U-Net',consensus:'Консенсус',generic_rgb:'generic_rgb',manual:'Ручная правка'}],
    ['storage','Результаты',{local:'В проекте',store:'В хранилище'}],
    ['cloud_percent','До правки, %',0.0001,100],['corrected','После правки, %',0.0001,100],
    ['dbvalue','Cloudmeas в БД, %',0.0001,100],
    ['decision','Решение оператора',{accepted:'Принята',redraw:'На перерисовку',reject:'Не принята',pending:'Ожидает проверки'}]
  ],
  diag:[
    ['diagversion','Версия диагностики'],['checked','Проверено снимков',1],
    ['intact','Результат scenes_intact',{yes:'true',no:'false',count:'Число',missing:'Нет значения'}],
    ['preserved','Сохранено снимков, если дано число',1]
  ],
  ka150:[
    ['arch','Платформа',{x86:'Linux x86_64',arm:'Linux ARM64',wsl:'WSL x86_64',qemu:'ARM64 · эмулятор'}],
    ['sample','Материал',{independent:'Независимая сцена',training:'Из набора дообучения',fragment:'Фрагмент',other:'Другой'}],
    ['requested','Запрошенный режим',{auto:'auto',cpu:'CPU',tpu:'TPU'}],
    ['backend','Фактическое устройство',{cpu:'CPU',tpu:'TPU'}],
    ['model','Модель',{ka150_l2_rgbn:'ka150_l2_rgbn',generic_rgb:'generic_rgb'}],
    ['result','Результат сцены',{ok:'Обработана',error:'Ошибка сцены',skipped:'Пропущена'}],
    ['channels','Каналов',1],['threshold','Порог',0.0001,1],
    ['valid_pixels','Валидных пикселей',1,Number.MAX_SAFE_INTEGER],['cloud_pixels','Облачных пикселей',1,Number.MAX_SAFE_INTEGER],
    ['cloud_percent','Облачность, %',0.0001,100],['polygons','Полигонов',1],
    ['wall_s','Время сцены, с',0.0001],['inference_s','Вычисление модели, с',0.0001],
    ['comparison','Сравнение с эталоном',{ok:'Выполнено',none:'Нет эталона',empty:'Нет облаков в обеих масках',error:'Ошибка сравнения'}],
    ['f1','F1',0.0001,1],['iou','IoU',0.0001,1]
  ],
  geo:[
    ['product','Продукт',{l1rpc:'L1 · RPC',l1gcp:'L1 · GCP',l2:'L2',pairs:'НКПОР–АПОИ'}],
    ['verdict','Результат по сцене',{calculated:'РАССЧИТАНО',pass:'PASS',fail:'FAIL',manual:'Ручной контроль'}],
    ['points','Число точек',1],['coverage','Покрытие, %',0.01,100],
    ['metric','Показатель CoordAccur',{centered:'Центрированное σg',rmse:'Полный RMSE'}],
    ['displacement','Средний сдвиг, м',0.0001],['sigma','Центрированное σg, м',0.0001],
    ['rmse','Полный RMSE, м',0.0001],['ce90','CE90, м',0.0001],['limit','Допуск CE90 по ТЗ, м',0.0001],
    ['reference','Опора / ЦМР и система высот'],['spatial','Распределение точек',{even:'Равномерное',uneven:'Неравномерное'}]
  ],
  defect:[
    ['product','Продукт',{psh:'КА-150 L2 PSH',pan:'Панхроматический',l1:'L1',other:'Другой'}],
    ['pass','Пролёт (pass_id)'],['pixel','Шаг сетки, м',0.0001],['sample','Источник',{real:'Реальная сцена',sim:'Имитация',crop:'Фрагмент'}],
    ['code','Код дефекта / класс'],['mark','Разметка',{only:'Только 9b',mixed:'Смешанные дефекты',other:'Другой класс'}]
  ],
  net:[
    ['method','Метод',{run1:'detect · run1',run2:'detect · run2',sharp:'sharp'}],
    ['result','Результат отчёта',{detected:'detected · основной слой',review_only:'review_only · только REVIEW',empty:'empty · оба слоя пусты',error:'error · сбой'}],
    ['toa','Коэффициенты TOA',{meta:'Из метаданных',fallback:'fallback · запасные'}],
    ['finding','Наблюдение',{miss:'MISS · пропуск',unmatched:'UNMATCHED · нет совпадения',roof:'Срабатывание на крыше',review:'Кандидат REVIEW'}],
    ['score','max_score',0.0001],['threshold','threshold',0.0001],['area_dropped','area_dropped',1],['roof_dropped','roof_dropped',1]
  ]
};
function fieldsFor(k,component){
  return [['version','Версия на станции'],['scene','Код сцены'],...(caseFields[k]||[]),...(Object.hasOwn(products[k],component)?caseFields[component]||[]:[])];
}
function componentSelect(k,value='',filter=false){
  return select('Компонент','component',{'':filter?'Все компоненты':'Не указан',...(k?products[k]:productTitles)},value);
}
function factFields(k,component,values={}){
  const hints={
    cloud:'Выберите компонент, чтобы добавить параметры студии, диагностики или обработки для Linux.',
    cloudseg:'Для Windows укажите версию из VERSION.txt, режим модели и этап обработки. Разделяйте исходную маску, ручную правку и результат в БД.',
    diag:'Укажите версию комплекта и отдельно версию утилиты. Логическое true означает успешную сверку, его нельзя трактовать как число снимков.',
    ka150:'Сверьте поля сцены в report.json. В режиме auto фактическое устройство может отличаться от ожидаемого.',
    geo:'Перенесите показатели из metrics.csv. Без порога CE90 статус «РАССЧИТАНО» не подтверждает соответствие допуску.',
    net:'Сверьте bloomnet_report.csv или sharp_report.csv. При отсутствии SHP возможны пустой результат, только REVIEW или сбой.',
    mapper:'Блюминг 9b — класс 2. Уточните, какой слой проверен — итоговый или экспериментальный.',
    set:'При смешанных дефектах код сцены нельзя переносить на каждый полигон.',
    finder:'Укажите, сохраняется ли плато насыщения на снимке.'
  };
  return (component==='ka150'?reportPicker:'')+`<small>${hints[component]||hints[k]||'Укажите доступные сведения. Все поля проверки необязательны.'}</small><div class="pair">`+
    fieldsFor(k,component).map(([key,label,kind,max])=>{
      const name='fact_'+key, value=values[name]||'';
      if(typeof kind==='object')return select(label,name,{'':'Не указано',...kind},value);
      const attrs=kind?`type="number" step="${kind}" min="${key==='pixel'?kind:0}" max="${max||999999999}"`:'maxlength="100"';
      return `<label>${esc(label)}<input name="${name}" ${attrs} value="${esc(value)}"></label>`;
    }).join('')+'</div>';
}
function facts(f){
  return fieldsFor(f.area,f.component).flatMap(([key,label,kind])=>{
    const value=f.observation?.[key];
    return typeof value==='string'&&value?[[label,typeof kind==='object'?(Object.hasOwn(kind,value)?kind[value]:value):value]]:[];
  });
}
function factSummary(f){
  const entries=facts(f);
  if(!entries.length)return '';
  const obs=f.observation;
  const note=f.area==='cloud'?cloudNote(f.component,obs):obs.verdict==='calculated'?'Допуск не проверен.':
    obs.result==='review_only'?'Требуется решение оператора по кандидатам REVIEW.':
    obs.result==='error'?'Проверьте message в отчёте и дату файлов предыдущего запуска.':
    obs.result==='empty'?'Проверьте порог и отсев. Пустые слои не доказывают отсутствие дефектов.':'';
  return `<div class="observation"><dl>${entries.map(([key,value])=>`<dt>${key}</dt><dd>${esc(value)}</dd>`).join('')}</dl>${note?`<p>${esc(note)}</p>`:''}</div>`;
}
