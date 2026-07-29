// ── TABS ──
function switchTab(tab){
  ['login','register','otp','forgot','reset'].forEach(f=>{
    document.getElementById(f+'Form').classList.toggle('active',f===tab);
    const b=document.getElementById('tab'+f[0].toUpperCase()+f.slice(1));
    if(b)b.classList.toggle('active',f===tab);
  });
  document.getElementById('authTabs').style.display=(tab==='login'||tab==='register')?'':'none';
  ['loginErr','regErr','otpErr','forgotErr','resetErr'].forEach(id=>{const e=document.getElementById(id);if(e)e.textContent='';});
}

function onLoginNickInput(v){
  const clean=v.trim().replace('@','').toLowerCase();
  document.getElementById('authTabs').style.display=(clean===ADMIN_NICK_LOWER||clean===ADMIN_USERNAME)?'none':'';
}

// ── LOGIN ──
async function handleLogin(){
  const raw=document.getElementById('loginNick').value.trim();
  const pass=document.getElementById('loginPass').value;
  const err=document.getElementById('loginErr');err.textContent='';
  if(!raw){err.textContent='Введи никнейм или @username';return;}
  if(!pass){err.textContent='Введи пароль';return;}
  const btn=document.getElementById('loginBtn');btn.disabled=true;btn.textContent='Проверяем...';
  try{
    const isHandle=raw.startsWith('@');
    const search=isHandle?raw.slice(1):raw;
    const filter=isHandle?`username=ilike.${encodeURIComponent(search)}`:`nickname=ilike.${encodeURIComponent(search)}`;
    const users=await dbQ('bundle_users',{filter,select:'id,nickname,username,avatar,email,muted_until'});
    if(!users||users.length===0){err.textContent='Аккаунт не найден — зарегистрируйся!';btn.disabled=false;btn.textContent='Войти';return;}
    const user=users[0];
    if(isAdmin(user.nickname)||isAdminUser(user.username)){
      const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/check_nick_password`,{method:'POST',headers:H,body:JSON.stringify({p_nick:ADMIN_NICK_LOWER,p_pass:pass})});
      const ok=await r.json();
      if(ok!==true){err.textContent='Неверный пароль';btn.disabled=false;btn.textContent='Войти';return;}
      me=user;await finishLogin();
    } else {
      const pr=await fetch(`${SUPABASE_URL}/rest/v1/rpc/check_user_password`,{method:'POST',headers:H,body:JSON.stringify({p_id:user.id,p_pass:pass})});
      const passOk=await pr.json();
      if(passOk!==true){err.textContent='Неверный пароль';btn.disabled=false;btn.textContent='Войти';return;}
      if(user.email){
        const code=genCode();otpCode=code;otpData=user;otpMode='login';
        try{await sendOtp(user.email,code,user.nickname);}catch(e){console.warn(e);showToast('Не удалось отправить email',4000);}
        document.getElementById('otpEmailShow').textContent=user.email;
        document.getElementById('otpTitle').textContent='Подтверди вход';
        document.getElementById('otpSubtitle').innerHTML=`Отправили код на<br><strong>${user.email}</strong>`;
        clearOtpBoxes();switchTab('otp');
      } else {me=user;await finishLogin();}
    }
  }catch(e){console.error(e);err.textContent='Ошибка подключения';}
  btn.disabled=false;btn.textContent='Войти';
}

// ── REGISTER ──
async function handleRegister(){
  const nick=document.getElementById('regNick').value.trim();
  const uname=document.getElementById('regUsername').value.trim().toLowerCase().replace(/[^a-z0-9_]/g,'');
  const pass=document.getElementById('regPass').value;
  const pass2=document.getElementById('regPass2').value;
  const err=document.getElementById('regErr');err.textContent='';
  if(!nick){err.textContent='Введи никнейм';return;}
  if(nick.length<2){err.textContent='Никнейм минимум 2 символа';return;}
  if(!uname||uname.length<2){err.textContent='Введи @username (минимум 2 символа)';return;}
  if(isAdmin(nick)||isAdminUser(uname)){err.textContent='Это имя зарезервировано';return;}
  if(!pass||pass.length<4){err.textContent='Пароль минимум 4 символа';return;}
  if(pass!==pass2){err.textContent='Пароли не совпадают';return;}
  const btn=document.getElementById('registerBtn');btn.disabled=true;btn.textContent='Проверяем...';
  try{
    const bn=await dbQ('bundle_users',{filter:`nickname=ilike.${encodeURIComponent(nick)}`,select:'id'});
    if(bn&&bn.length>0){err.textContent='Никнейм занят';btn.disabled=false;btn.textContent='Создать аккаунт';return;}
    const bu=await dbQ('bundle_users',{filter:`username=ilike.${encodeURIComponent(uname)}`,select:'id'});
    if(bu&&bu.length>0){err.textContent='@username занят';btn.disabled=false;btn.textContent='Создать аккаунт';return;}
    const uid='u_'+Date.now()+'_'+Math.random().toString(36).slice(2,8);
    const res=await dbI('bundle_users',{id:uid,nickname:nick,username:uname,email:null,avatar:avatarDataUrl||null,password_hash:hashP(pass),last_seen:new Date().toISOString()});
    me=res[0]?{...res[0]}:{id:uid,nickname:nick,username:uname,avatar:avatarDataUrl||null};
    delete me.password_hash;
    await finishLogin();
  }catch(e){console.error(e);err.textContent='Ошибка подключения';}
  btn.disabled=false;btn.textContent='Создать аккаунт';
}

// ── OTP ──
function clearOtpBoxes(){for(let i=0;i<5;i++)document.getElementById('otp'+i).value='';document.getElementById('otp0').focus();}
function otpInput(i){const v=document.getElementById('otp'+i).value.replace(/\D/g,'');document.getElementById('otp'+i).value=v;if(v&&i<4)document.getElementById('otp'+(i+1)).focus();}
function otpKey(e,i){if(e.key==='Backspace'&&!document.getElementById('otp'+i).value&&i>0)document.getElementById('otp'+(i-1)).focus();if(e.key==='Enter')verifyOtp();}
async function verifyOtp(){
  let code='';for(let i=0;i<5;i++)code+=document.getElementById('otp'+i).value;
  const err=document.getElementById('otpErr');
  if(code.length!==5){err.textContent='Введи все 5 цифр';return;}
  if(code!==otpCode){err.textContent='Неверный код ✗';return;}
  err.textContent='';
  const btn=document.getElementById('otpBtn');btn.disabled=true;btn.textContent='...';
  try{
    if(otpMode==='register'){
      const d=otpData;
      const uid='u_'+Date.now()+'_'+Math.random().toString(36).slice(2,8);
      const res=await dbI('bundle_users',{id:uid,nickname:d.nick,username:d.username,email:d.email,avatar:d.avatar||null,password_hash:d.passHash,last_seen:new Date().toISOString()});
      me=res[0]?{...res[0]}:{id:uid,nickname:d.nick,username:d.username,avatar:d.avatar||null};
      delete me.password_hash;
      await finishLogin();
    } else if(otpMode==='login'){
      me=otpData;await finishLogin();
    } else if(otpMode==='forgot'){
      switchTab('reset');
    }
  }catch(e){console.error(e);err.textContent='Ошибка сервера';}
  btn.disabled=false;btn.textContent='Подтвердить';
}
async function resendOtp(){
  if(!otpData)return;
  const email=otpMode==='register'?otpData.email:(otpData.email||'');
  const name=otpMode==='register'?otpData.nick:(otpData.nickname||'');
  otpCode=genCode();
  try{await sendOtp(email,otpCode,name);showToast('Код отправлен снова');}
  catch{showToast('Не удалось отправить');}
}

// ── FORGOT / RESET ──
async function handleForgot(){
  const email=document.getElementById('forgotEmail').value.trim().toLowerCase();
  const err=document.getElementById('forgotErr');err.textContent='';
  if(!email.includes('@')){err.textContent='Введи корректный email';return;}
  const btn=document.getElementById('forgotBtn');btn.disabled=true;btn.textContent='Отправляем...';
  try{
    const users=await dbQ('bundle_users',{filter:`email=eq.${encodeURIComponent(email)}`,select:'id,nickname,email'});
    if(!users||users.length===0){err.textContent='Email не найден';btn.disabled=false;btn.textContent='Получить код';return;}
    const user=users[0];forgotUid=user.id;
    const code=genCode();otpCode=code;otpData=user;otpMode='forgot';
    try{await sendOtp(email,code,user.nickname);}catch(e){console.warn(e);showToast('Не удалось отправить',4000);}
    document.getElementById('otpEmailShow').textContent=email;
    document.getElementById('otpTitle').textContent='Восстановление';
    document.getElementById('otpSubtitle').innerHTML=`Отправили код на<br><strong>${email}</strong>`;
    clearOtpBoxes();switchTab('otp');
  }catch(e){console.error(e);err.textContent='Ошибка подключения';}
  btn.disabled=false;btn.textContent='Получить код';
}
async function handleReset(){
  const p1=document.getElementById('newPass').value,p2=document.getElementById('newPass2').value;
  const err=document.getElementById('resetErr');err.textContent='';
  if(!p1||p1.length<4){err.textContent='Пароль минимум 4 символа';return;}
  if(p1!==p2){err.textContent='Пароли не совпадают';return;}
  const btn=document.getElementById('resetBtn');btn.disabled=true;btn.textContent='Сохраняем...';
  try{await dbP('bundle_users',`id=eq.${forgotUid}`,{password_hash:hashP(p1)});showToast('Пароль изменён!');switchTab('login');}
  catch{err.textContent='Ошибка сохранения';}
  btn.disabled=false;btn.textContent='Сохранить пароль';
}

// ── FINISH LOGIN ──
async function finishLogin(){
  await dbP('bundle_users',`id=eq.${me.id}`,{last_seen:new Date().toISOString()});
  me.sessionToken=btoa(me.id+':'+Date.now()+':'+Math.random().toString(36).slice(2));
  localStorage.setItem('bundle-user',JSON.stringify(me));
  otpCode=null;otpData=null;otpMode=null;
  enterChat();
}

// ── LOGOUT ──
function logout(){document.getElementById('logoutModal').classList.add('show');}
function confirmLogout(){
  document.getElementById('logoutModal').classList.remove('show');
  localStorage.removeItem('bundle-user');
  me=null;lastSenderId=null;lastDate=null;renderedIds.clear();
  clearInterval(pollTimer);document.removeEventListener('visibilitychange',onVis);
  clearInterval(onlineInterval);clearInterval(lastSeenInterval);clearInterval(muteCheckInterval);
  clearInterval(dmThreadsPollTimer);clearInterval(dmPollTimer);
  currentMode='global';currentDMUser=null;currentThreadId=null;dmCannotSend=false;dmThreads=[];
  blockedByMe=new Set();blockedMe=new Set();
  lastMsgId=0;attachFile=null;
  document.getElementById('chatScreen').classList.remove('active');
  document.getElementById('authScreen').classList.add('active');
  switchTab('login');
  document.getElementById('loginNick').value='';
  document.getElementById('loginPass').value='';
  avatarDataUrl=null;
  document.getElementById('avatarPreview').innerHTML='<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
}

// ── ENTER CHAT ──
async function enterChat(){
  document.getElementById('authScreen').classList.remove('active');
  document.getElementById('chatScreen').classList.add('active');
  updateSidebar();
  document.getElementById('adminMenuWrap').style.display=isAdmin(me.nickname)?'block':'none';
  checkMute();updateOnline();
  await loadMessages();
  connectPoll();
  loadDmThreadsAndBlocks();
  onlineInterval=setInterval(updateOnline,30000);
  lastSeenInterval=setInterval(()=>dbP('bundle_users',`id=eq.${me.id}`,{last_seen:new Date().toISOString()}).catch(()=>{}),20000);
  muteCheckInterval=setInterval(checkMute,15000);
}
function updateSidebar(){
  document.getElementById('myNickSidebar').textContent=me.nickname;
  document.getElementById('myHandleSidebar').textContent=me.username?'@'+me.username:'';
  const av=document.getElementById('myAvatarSidebar');
  av.innerHTML=me.avatar?`<img src="${me.avatar}">`:'';
  if(!me.avatar)av.textContent=me.nickname[0].toUpperCase();
}

// ── AUTO LOGIN ──
(async()=>{
  const saved=localStorage.getItem('bundle-user');
  if(saved){
    try{
      const local=JSON.parse(saved);
      const fresh=await dbQ('bundle_users',{filter:`id=eq.${local.id}`,select:'id,nickname,username,avatar,muted_until,email'});
      if(fresh&&fresh.length>0){
        me={...fresh[0],sessionToken:local.sessionToken||btoa(local.id+':'+Date.now())};
        localStorage.setItem('bundle-user',JSON.stringify(me));
        await dbP('bundle_users',`id=eq.${me.id}`,{last_seen:new Date().toISOString()});
        document.body.classList.remove('checking');
        enterChat();
      } else {
        localStorage.removeItem('bundle-user');
        document.body.classList.remove('checking');
        document.getElementById('authScreen').classList.add('active');
      }
    }catch(e){
      console.error(e);localStorage.removeItem('bundle-user');
      document.body.classList.remove('checking');
      document.getElementById('authScreen').classList.add('active');
    }
  } else {
    document.body.classList.remove('checking');
    document.getElementById('authScreen').classList.add('active');
  }
})();
