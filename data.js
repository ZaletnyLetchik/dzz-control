'use strict';
const config = window.DZZ_CONFIG;
const demo = false;
const activeRoles = ['admin','editor','user'];
const managers = ['admin','editor'];
const iso = d => d.toISOString().slice(0,10);
function localDay() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
const shift = (date, days) => new Date(+date + days * 86400000);
const conflict = 'Запись изменилась или недоступна. Закройте окно и обновите данные.';
function online() {
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config?.url)||!/^sb_publishable_[\w-]+$/.test(config?.key))
    throw Error('Сервис готовится к запуску. Вход временно недоступен.');
  // Session is held in this tab's memory only.
  let session, refreshing;
  async function request(path,body,method='POST',authorized=false) {
    const headers={apikey:config.key,'Content-Type':'application/json'};
    if(authorized) headers.Authorization='Bearer '+session.access_token;
    if(path.startsWith('/rest/') && body) headers.Prefer='return=representation';
    const res=await fetch(config.url+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    const result=await res.json().catch(()=>null);
    if(!res.ok){
      if(authorized && res.status===401) session=null;
      if(res.status===429) throw Error('Слишком много попыток. Повторите позже.');
      if(path==='/functions/v1/team-code'){
        if(res.status===409)throw Error('Адрес уже зарегистрирован. Выберите участника в списке команды.');
        if(res.status===403)throw Error('Выдача кода недоступна для этой учётной записи.');
        throw Error('Код не выдан. Обновите список команды и повторите попытку.');
      }
      if(path==='/auth/v1/token?grant_type=password')throw Error('Проверьте логин и пароль. Для первого входа используйте ссылку или код.');
      if(path==='/auth/v1/recover')throw Error('Письмо не отправлено. Запросите код входа у администратора.');
      if(path==='/auth/v1/user' && method==='PUT'){
        if(result?.error_code==='same_password')throw Error('Укажите пароль, отличный от прежнего.');
        if(res.status===401||res.status===403)throw Error('Войдите снова и повторите смену пароля.');
        throw Error('Пароль не изменён. Попробуйте другой пароль или запросите новую ссылку.');
      }
      if(res.status===413)throw Error('Размер вложения превышает лимит.');
      if(res.status===409) throw Error(conflict);
      if(path==='/auth/v1/verify') throw Error('Код неверный или устарел.');
      if(path==='/auth/v1/otp') throw Error('Не удалось отправить код. Проверьте адрес или обратитесь к администратору.');
      throw Error(res.status===403?'Недостаточно прав.':'Ошибка сервера ('+res.status+'). Обновите данные и повторите попытку.');
    }
    return result;
  }
  async function ensure(){
    if(!session) throw Error('Войдите в систему.');
    if(session.expires_at*1000 < Date.now()+60000){
      const was=session;
      refreshing ??= request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token})
        .then(s=>{if(session===was) session=s})
        .catch(()=>{if(session===was) session=null; throw Error('Сеанс завершён. Войдите снова.')})
        .finally(()=>{refreshing=null});
      await refreshing;
    }
  }
  const reviewColumns='id,author,created_at,area,title,body,state,component,observation,kind,expected,has_image';
  async function rows(table){
    const data=[];
    for(;;){
      const page=await request('/rest/v1/'+table+'?select='+(table==='feedback'?reviewColumns:table==='replies'?'id,feedback_id,author,created_at,body,has_image':'*')+'&order=id&limit=500&offset='+data.length,undefined,'GET',true);
      data.push(...page);
      if(page.length<500) return data;
    }
  }
  return {
    get uid(){return session?.user.id},
    get email(){return session?.user.email},
    async passwordLogin(email,password){
      session=await request('/auth/v1/token?grant_type=password',{email,password});
    },
    recover:email=>request('/auth/v1/recover',{email}),
    async setPassword(password){
      await ensure();
      await request('/auth/v1/user',{password},'PUT',true);
    },
    async photos(id,reply){
      await ensure();
      const path=reply?'replies?select=screenshots':'feedback?select=image_data,extra_images';
      const [row]=await request('/rest/v1/'+path+'&id=eq.'+encodeURIComponent(id),undefined,'GET',true);
      if(!row)return [];
      return reply?row.screenshots:[row.image_data,...row.extra_images];
    },
    code: email=>request('/auth/v1/otp',{email,create_user:false}),
    async accept(link){
      const access_token=link.get('access_token'), refresh_token=link.get('refresh_token');
      if(!access_token||!refresh_token)throw Error('Ссылка устарела. Запросите новую.');
      session={access_token,refresh_token,expires_at:0};
      try{
        const user=await request('/auth/v1/user',undefined,'GET',true);
        session.user=user;
        session.expires_at=Math.floor(Date.now()/1000)+Math.min(3600,Number(link.get('expires_in'))||0);
        return user.email;
      }catch{session=null;throw Error('Ссылка недействительна. Запросите новую.')}
    },
    async invite(fields){
      await ensure();
      return request('/functions/v1/team-code',fields,'POST',true);
    },
    async login(email,token){session=await request('/auth/v1/verify',{email,token,type:'email'})},
    logout(all=false){
      if(session) request('/auth/v1/logout?scope='+(all?'global':'local'),undefined,'POST',true).catch(()=>{});
      session=null;
    },
    async read(){
      await ensure();
      const members=await rows('members'), role=members.find(m=>m.id===this.uid)?.role;
      if(!activeRoles.includes(role)) return {members};
      const [tasks,feedback,replies,contacts,catalogRows,releases]=await Promise.all([
        rows('tasks'), rows('feedback'), rows('replies'), role==='admin'?rows('contacts'):[], rows('priority_catalog'), rows('releases')
      ]);
      return {members,tasks,feedback,replies,contacts,releases,catalog:catalogRows[0]?.content};
    },
    async write(table,fields,old){
      await ensure();
      let path='/rest/v1/'+table;
      if(old) path+='?id=eq.'+old.id+(old.revision?'&revision=eq.'+old.revision:'');
      if(table==='feedback'||table==='replies')path+=(old?'&':'?')+'select=id';
      const rows=await request(path,fields,old?'PATCH':'POST',true);
      if(rows?.length!==1) throw Error(conflict);
    }
  };
}
