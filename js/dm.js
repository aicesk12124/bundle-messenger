// ── DM FUNCTIONS ──
function openNewDM(){
  document.getElementById('dmUsernameInput').value='';
  document.getElementById('dmErr').textContent='';
  document.getElementById('newDMModal').classList.add('show');
  setTimeout(()=>document.getElementById('dmUsernameInput').focus(),100);
}
function closeNewDM(){document.getElementById('newDMModal').classList.remove('show');}

async function startDM(){
  const uname=document.getElementById('dmUsernameInput').value.trim().toLowerCase().replace('@','');
  const err=document.getElementById('dmErr');err.textContent='';
  if(!uname){err.textContent='Введи username';return;}
  if(uname===me.username){err.textContent='Нельзя писать себе';return;}
  const btn=document.getElementById('dmStartBtn');btn.disabled=true;btn.textContent='Ищем...';
  try{
    const users=await dbQ('bundle_users',{filter:`username=ilike.${encodeURIComponent(uname)}`,select:'id,nickname,username,avatar'});
    if(!users||users.length===0){err.textContent='Пользователь не найден';btn.disabled=false;btn.textContent='Открыть чат';return;}
    const target=users[0];
    closeNewDM();
    openDMChat(target);
  }catch{err.textContent='Ошибка подключения';}
  btn.disabled=false;btn.textContent='Открыть чат';
}

async function openDMChat(target){
  currentMode='dm';
  currentDMUser=target;
  closeSidebar();
  // Update topbar
  const gradIdx=target.id.split('').reduce((a,c)=>a+c.charCodeAt(0),0)%8;
  document.getElementById('chatTopbarIcon').innerHTML=`<div class="dm-avatar av-grad-${gradIdx}" style="width:34px;height:34px;font-size:13px;font-weight:700;color:#fff">${target.avatar?`<img src="${target.avatar}" style="width:34px;height:34px;border-radius:50%;object-fit:cover">`:(target.nickname||'?')[0].toUpperCase()}</div>`;
  document.getElementById('chatTopbarTitle').textContent=target.nickname;
  document.getElementById('chatTopbarSub').textContent='@'+target.username;
  // Update sidebar active state
  document.getElementById('globalChatItem').classList.remove('active');
  document.querySelectorAll('.dm-item').forEach(el=>el.classList.remove('active'));
  const dmEl=document.getElementById('dm-'+target.id);
  if(dmEl)dmEl.classList.add('active');
  else addDMToSidebar(target);
  // Load DM messages
  clearInterval(dmPollTimer);
  dmRenderedIds.clear();dmLastMsgId=0;
  await loadDMMessages(target);
  dmPollTimer=setInterval(()=>pollDM(target),2000);
}

function addDMToSidebar(target){
  const gradIdx=target.id.split('').reduce((a,c)=>a+c.charCodeAt(0),0)%8;
  const el=document.createElement('div');
  el.className='dm-item active';el.id='dm-'+target.id;
  el.innerHTML=`<div class="dm-avatar av-grad-${gradIdx}" style="color:#fff">${target.avatar?`<img src="${target.avatar}" style="width:28px;height:28px;border-radius:50%;object-fit:cover">`:(target.nickname||'?')[0].toUpperCase()}</div><span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${target.nickname}</span>`;
  el.onclick=()=>openDMChat(target);
  document.getElementById('dmList').appendChild(el);
}

async function loadDMMessages(target){
  const wrap=document.getElementById('messagesWrap');
  wrap.innerHTML='<div class="loading-msg">Загрузка...</div>';
  try{
    const filter=`or=(and(from_id.eq.${me.id},to_id.eq.${target.id}),and(from_id.eq.${target.id},to_id.eq.${me.id}))`;
    const msgs=await dbQ('bundle_dms',{filter,select:'*',order:'created_at.asc',limit:150});
    wrap.innerHTML='';lastSenderId=null;lastDate=null;
    if(!msgs||msgs.length===0){wrap.innerHTML='<div class="sys-msg">Начни переписку!</div>';return;}
    msgs.forEach(m=>renderDMMsg(m));
    dmLastMsgId=msgs[msgs.length-1].id;
    wrap.scrollTop=wrap.scrollHeight;
  }catch(e){console.error(e);wrap.innerHTML='<div class="loading-msg" style="color:#f87171">Ошибка загрузки</div>';}
}

async function pollDM(target){
  if(!me||!target)return;
  try{
    const filter=`and(or(and(from_id.eq.${me.id},to_id.eq.${target.id}),and(from_id.eq.${target.id},to_id.eq.${me.id})),id.gt.${dmLastMsgId})`;
    const msgs=await dbQ('bundle_dms',{filter,select:'*',order:'created_at.asc',limit:30});
    if(Array.isArray(msgs)&&msgs.length>0)msgs.forEach(m=>{if(m.id>dmLastMsgId)dmLastMsgId=m.id;renderDMMsg(m,true);});
  }catch{}
}

function renderDMMsg(msg,scroll=false){
  if(dmRenderedIds.has(String(msg.id)))return;
  dmRenderedIds.add(String(msg.id));
  const wrap=document.getElementById('messagesWrap');
  const isOwn=msg.from_id===me.id;
  const nick=isOwn?me.nickname:(currentDMUser?.nickname||msg.from_nick||'?');
  const avatar=isOwn?me.avatar:(currentDMUser?.avatar||null);
  const uid=msg.from_id;
  const gradIdx=uid.split('').reduce((a,c)=>a+c.charCodeAt(0),0)%8;
  const ds=fmtDate(msg.created_at);
  if(ds!==lastDate){const d=document.createElement('div');d.className='date-divider';d.textContent=ds;wrap.appendChild(d);lastDate=ds;lastSenderId=null;}
  const showSnd=!isOwn&&uid!==lastSenderId;lastSenderId=uid;
  const grp=document.createElement('div');grp.className='msg-group'+(isOwn?' own':'');
  const av=document.createElement('div');av.className='msg-avatar av-grad-'+gradIdx;av.style.color='#fff';
  if(avatar)av.innerHTML=`<img src="${avatar}" style="width:28px;height:28px;border-radius:50%;object-fit:cover">`;
  else av.textContent=(nick||'?')[0].toUpperCase();
  if(isOwn)av.style.visibility='hidden';
  const cont=document.createElement('div');cont.className='msg-content';
  if(showSnd){const s=document.createElement('div');s.className='msg-sender';s.textContent=nick;cont.appendChild(s);}
  if(msg.image_url){
    const bbl=document.createElement('div');bbl.className='bubble img-bubble';
    const ph=document.createElement('div');ph.className='img-placeholder';
    const img=document.createElement('img');img.className='chat-img';
    const sp=document.createElement('div');sp.className='img-spinner';
    sp.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>';
    img.onload=()=>{img.classList.add('loaded');sp.classList.add('hide');};
    img.src=msg.image_url;ph.appendChild(img);ph.appendChild(sp);bbl.appendChild(ph);
    if(msg.content){const cap=document.createElement('div');cap.className='img-caption';cap.textContent=msg.content;bbl.appendChild(cap);}
    cont.appendChild(bbl);
  } else if(msg.content){
    const bbl=document.createElement('div');bbl.className='bubble';bbl.textContent=msg.content;cont.appendChild(bbl);
  }
  const tm=document.createElement('div');tm.className='msg-time';tm.textContent=fmtTime(msg.created_at);cont.appendChild(tm);
  if(!isOwn)grp.appendChild(av);grp.appendChild(cont);if(isOwn)grp.appendChild(av);
  wrap.appendChild(grp);
  if(scroll){const atBot=wrap.scrollHeight-wrap.scrollTop-wrap.clientHeight<120;if(atBot||isOwn)wrap.scrollTop=wrap.scrollHeight;}
}

function switchToGlobal(){
  currentMode='global';currentDMUser=null;
  clearInterval(dmPollTimer);
  document.getElementById('globalChatItem').classList.add('active');
  document.querySelectorAll('.dm-item').forEach(el=>el.classList.remove('active'));
  document.getElementById('chatTopbarIcon').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  document.getElementById('chatTopbarTitle').textContent='Глобальный чат';
  document.getElementById('chatTopbarSub').innerHTML='<span id="onlineCount">1</span> онлайн';
  closeSidebar();
  loadMessages().then(()=>connectPoll());
}

// Override sendMessage to handle DM mode
const _origSendMessage=sendMessage;
window.sendMessage=async function(){
  if(currentMode==='dm'&&currentDMUser){
    if(isMuted()){showToast('Ты замьючен');return;}
    const inp=document.getElementById('msgInput');
    const text=inp.value.trim();
    if(!text&&!attachFile)return;
    if(!me)return;
    inp.value='';autoResize(inp);
    document.getElementById('sendBtn').disabled=true;
    try{
      let imgUrl=null;
      if(attachFile){
        showToast('Загружаем фото...');
        try{imgUrl=await uploadImg(attachFile);}catch(e){showToast('Ошибка загрузки фото');inp.value=text;autoResize(inp);document.getElementById('sendBtn').disabled=!canSend();return;}
        clearImgAttach();
      }
      const res=await dbI('bundle_dms',{from_id:me.id,to_id:currentDMUser.id,from_nick:me.nickname,to_nick:currentDMUser.nickname,content:text||null,image_url:imgUrl||null});
      if(res&&res[0]){if(res[0].id>dmLastMsgId)dmLastMsgId=res[0].id;renderDMMsg(res[0],true);}
    }catch(e){showToast('Не удалось отправить');inp.value=text;autoResize(inp);}
    document.getElementById('sendBtn').disabled=!canSend();
    return;
  }
  return _origSendMessage();
};
