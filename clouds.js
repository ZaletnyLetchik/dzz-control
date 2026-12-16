'use strict';

// Read a report in memory only. Import individual fields, never paths or logs.
const reportPicker=`<div class="report-picker">
  <label>Заполнить из report.json<input type="file" accept=".json,application/json" id="cloud-report"></label>
  <small>Файл читается на этом устройстве. После выбора сцены проверьте её код и показатели перед отправкой.</small>
  <div id="report-scenes"></div><small id="report-state" role="status"></small>
</div>`;

function cloudNote(component,obs){
  const messages=[];
  if(obs.issue==='truncated')messages.push('Неполный TIFF нужно заново получить из источника.');
  if(component==='diag'&&obs.intact==='yes')messages.push('В диагностике 3.1 значение true могло вызвать ложное предупреждение о сверке.');
  if(component==='ka150'){
    if(obs.result==='skipped')messages.push('Проверьте обозначение КА-150 и уровень L2 в XML или имени снимка.');
    if(obs.result==='error')messages.push('Проверьте причину сбоя в report.json. Запись об ошибке не подтверждает успешную обработку.');
    if(obs.requested==='auto'&&obs.backend==='cpu')messages.push('Для сцены выбран CPU. Проверьте модель и поле fallback в отчёте.');
    if(obs.model==='generic_rgb')messages.push('Универсальная модель требует визуальной проверки.');
    if(obs.comparison==='error')messages.push('Сравнение не выполнено. Проверьте сетку и коды 0, 1, 255 в эталоне.');
    if(obs.comparison==='empty')messages.push('При отсутствии облаков в обеих масках F1 и IoU не определены.');
    if(obs.comparison==='none')messages.push('Без эталона доля облаков не характеризует точность распознавания.');
  }
  return messages.join(' ');
}

function reportRows(report){
  if(!Array.isArray(report?.scenes)||!Array.isArray(report.skipped||[])||
    !['auto','cpu','tpu'].includes(report.requested))throw Error('Ожидается report.json из ka150.run.');
  const rows=report.scenes.concat((report.skipped||[]).map(input=>({input,status:'skipped'})));
  if(!rows.length)throw Error('В отчёте нет сцен. Проверьте список ошибок запуска.');
  if(rows.some(r=>!r||typeof r.input!=='string'||!r.input.trim()||!['ok','error','skipped'].includes(r.status)))
    throw Error('Некорректная запись сцены в отчёте.');
  return rows;
}

function readScene(report,row){
  const scene=row.input.split(/[\\/]/).pop().replace(/\.tiff?$/i,'');
  const data={scene:scene.length<=100?scene:'',requested:report.requested,result:row.status};
  const known=(key,value)=>{
    const options=caseFields.ka150.find(field=>field[0]===key)[2];
    if(Object.hasOwn(options,value))data[key]=String(value);
  };
  if(row.status==='skipped')return data;
  known('model',row.model);
  known('backend',row.backend);
  const number=(key,value)=>{
    if(value==null)return;
    const [,,step,max=999999999]=caseFields.ka150.find(field=>field[0]===key);
    if(!Number.isFinite(value)||value<0||value>max||(step===1&&!Number.isSafeInteger(value)))
      throw Error('Проверьте поле '+key+' в отчёте.');
    data[key]=String(step===1?value:Number(value.toFixed(4)));
  };
  for(const key of ['threshold','channels','wall_s','inference_s'])number(key,row[key]);
  if(row.status==='error')return data;
  for(const key of ['cloud_percent','cloud_pixels','valid_pixels','polygons'])number(key,row[key]);
  if(data.valid_pixels!=null && data.cloud_pixels!=null){
    if(!row.valid_pixels||row.cloud_pixels>row.valid_pixels)
      throw Error('Число облачных пикселей не согласуется с числом валидных.');
    const ratio=100*row.cloud_pixels/row.valid_pixels;
    if(data.cloud_percent!=null && Math.abs(ratio-row.cloud_percent)>0.001)
      throw Error('Облачность не согласуется с числом пикселей в отчёте.');
    number('cloud_percent',ratio);
  }
  const scores=row.comparison;
  if(row.comparison_error)data.comparison='error';
  else if(!scores)data.comparison='none';
  else if(scores.f1===null&&scores.iou===null)data.comparison='empty';
  else{
    if(scores.f1==null||scores.iou==null)throw Error('Неполное сравнение с эталоном.');
    number('f1',scores.f1);number('iou',scores.iou);data.comparison='ok';
  }
  return data;
}

function setupReport(form){
  const picker=form.querySelector('#cloud-report');
  if(!picker)return;
  const slot=form.querySelector('#report-scenes'), state=form.querySelector('#report-state');
  let populated=false;
  const fill=data=>{
    for(const [key] of [['scene'],...caseFields.ka150]){
      if(key==='arch'||key==='sample')continue;
      form.elements['fact_'+key].value=data[key]??'';
    }
    populated=!!data.result;
  };
  picker.onchange=async()=>{
    if(populated)fill({});
    slot.replaceChildren();state.textContent='';
    const file=picker.files[0];
    if(!file)return;
    try{
      if(file.size>32*1024*1024)throw Error('Для импорта выберите отчёт до 32 МиБ.');
      const report=JSON.parse(await file.text());
      if(!picker.isConnected||picker.files[0]!==file)return;
      const rows=reportRows(report);
      const label=document.createElement('label');
      label.textContent='Сцена из отчёта';
      const chooser=document.createElement('select');
      chooser.id='cloud-scene';
      chooser.add(new Option('Выберите сцену',''));
      rows.forEach((row,i)=>chooser.add(new Option((i+1)+' · '+row.input.split(/[\\/]/).pop()+' · '+row.status,String(i))));
      label.append(chooser);slot.append(label);
      chooser.onchange=()=>{
        if(populated)fill({});
        state.textContent='';
        if(!chooser.value)return;
        try{
          const data=readScene(report,rows[Number(chooser.value)]);
          fill(data);
          state.textContent=(data.scene?'Поля заполнены. ':'Укажите короткий код сцены вручную. ')+cloudNote('ka150',data);
        }catch(e){state.textContent=e.message;chooser.value=''}
      };
      if(rows.length===1){chooser.value='0';chooser.onchange()}
    }catch(e){
      state.textContent=e instanceof SyntaxError?'Не удалось прочитать JSON. Проверьте файл.':e.message;
    }
  };
}

function checkCloudFields(obs){
  if(obs.valid_pixels && (!Number(obs.valid_pixels)||Number(obs.cloud_pixels)>Number(obs.valid_pixels)))
    throw Error('Проверьте число облачных и валидных пикселей.');
  if(obs.cloud_pixels&&obs.valid_pixels&&obs.cloud_percent &&
    Math.abs(100*Number(obs.cloud_pixels)/Number(obs.valid_pixels)-Number(obs.cloud_percent))>0.001)
    throw Error('Облачность должна соответствовать доле облачных пикселей среди валидных.');
  if((obs.f1||obs.iou)&&(obs.comparison!=='ok'||['error','skipped'].includes(obs.result)))
    throw Error('Для F1 и IoU нужно успешное сравнение с эталоном.');
}
