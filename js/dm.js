// ── DM: NEW CHAT MODAL ──
function openNewDM(){
  document.getElementById('dmUsernameInput').value='';
  document.getElementById('dmErr').textContent='';
  document.getElementById('newDMModal').classList.add('show');
  setTimeout(()=>document.getElementById('dmUsernameInput').focus(),100);
}
function closeNewDM(){document.getElementById('newDMModal').classList.remove('show');}

function threadKeyPair(a,b){return [a,b].sort();}

async function getOrCreateThread(targetId){
  const [a,b]=threadKeyPair(me.id,targetId);
  const existing=await dbQ('bundle_dm_threads',{filter:`and=(user_a.eq.${a},user_b.eq.${b})`,select:'*'});
  if(existing&&existing.length>0)return existing[0];
  try{
    const created=await dbI('bundle_dm_threads',{user_a:a,user_b:b,initiated_by:me.id,status:'pending'});
    if(created&&created[0])return created[0];
  }catch(e){
    // могли создать параллельно с другой вкладки/пользователем — просто перечитываем
    const retry=await dbQ('bundle_dm_threads',{filter:`and=(user_a.eq.${a},user_b.eq.${b})`,select:'*'});
    if(retry&&retry.length>0)return retry[0];
    throw e;
  }
}

async function startDM(){
  const uname=document.getElementById('dmUsernameInput').value.trim().toLowerCase().replace('@','');
  const err=document.getElementById('dmErr');err.textContent='';
  if(!uname){err.textContent='Введи username';return;}
  if(uname===me.username){err.textContent='Нельзя писать себе';return;}
  const btn=document.getElementById('dmStartBtn');btn.disabled=true;btn.textContent='Ищем...';
  try{
    const users=await dbQ('bundle_users',{filter:`username=ilike.${encodeURIComponent(uname)}`,select:'id,nickname,username,avatar,last_seen'});
    if(!users||users.length===0){err.textContent='Пользователь не найден';btn.disabled=false;btn.textContent='Открыть чат';return;}
    const target=users[0];
    if(isBlockedPair(target.id)){err.textContent='Невозможно написать этому пользователю';btn.disabled=false;btn.textContent='Открыть чат';return;}
    const thread=await getOrCreateThread(target.id);
    closeNewDM();
    await refreshDmThreads();
    await openDMChat(target,thread);
  }catch(e){console.error(e);err.textContent='Ошибка подключения';}
  btn.disabled=false;btn.textContent='Открыть чат';
}

// ── DM: THREADS LIST (личные чаты в сайдбаре) ──
async function loadDmThreadsAndBlocks(){
  try{
    const [byMe,onMe]=await Promise.all([
      dbQ('bundle_blocks',{filter:`blocker_id=eq.${me.id}`,select:'blocked_id'}),
      dbQ('bundle_blocks',{filter:`blocked_id=eq.${me.id}`,select:'blocker_id'})
    ]);
    blockedByMe=new Set((byMe||[]).map(r=>r.blocked_id));
    blockedMe=new Set((onMe||[]).map(r=>r.blocker_id));
  }catch(e){console.error('loadBlocks',e);}
  if(hiddenGlobal){document.getElementById('globalChatItem').style.display='none';document.getElementById('restoreGlobalBtn').style.display='flex';}
  await refreshDmThreads();
  clearInterval(dmThreadsPollTimer);
  dmThreadsPollTimer=setInterval(refreshDmThreads,4000);
}

async function refreshDmThreads(){
  try{
    const filter=`or=(user_a.eq.${me.id},user_b.eq.${me.id})`;
    const threads=await dbQ('bundle_dm_threads',{filter,select:'*',order:'last_message_at.desc.nullslast'});
    if(!threads)return;
    let hiddenMap={};
    try{
      const hidden=await dbQ('bundle_dm_hidden',{filter:`user_id=eq.${me.id}`,select:'thread_id,hidden_at'});
      (hidden||[]).forEach(h=>hiddenMap[h.thread_id]=h.hidden_at);
    }catch{}
    const otherIds=[...new Set(threads.map(t=>t.user_a===me.id?t.user_b:t.user_a))];
    let usersMap={};
    if(otherIds.length>0){
      const users=await dbQ('bundle_users',{filter:`id=in.(${otherIds.join(',')})`,select:'id,nickname,username,avatar,last_seen'});
      (users||[]).forEach(u=>usersMap[u.id]=u);
    }
    dmThreads=threads.filter(t=>{
      const hAt=hiddenMap[t.id];
      if(!hAt)return true;
      return t.last_message_at&&new Date(t.last_message_at)>new Date(hAt);
    }).map(t=>{
      const otherId=t.user_a===me.id?t.user_b:t.user_a;
      t._other=usersMap[otherId]||{id:otherId,nickname:'Пользователь',username:''};
      return t;
    });
    renderDMList();
    if(currentMode==='dm'&&currentThreadId){
      const t=dmThreads.find(x=>x.id===currentThreadId);
      if(t)updateDmRequestBannerUI(t);
    }
  }catch(e){console.error('refreshDmThreads',e);}
}

function fmtLastMsgPreview(t){
  if(!t.last_message_at)return t.initiated_by===me.id&&t.status==='pending'?'Заявка отправлена…':'Начните переписку';
  const who=t.last_message_from===me.id?'Вы':(t._other?.nickname||'?');
  return `${who}: ${t.last_message||'📷 Фото'}`;
}

function renderDMList(){
  const list=document.getElementById('dmList');
  list.innerHTML='';
  dmThreads.forEach(t=>{
    const other=t._other;
    const gradIdx=(other.id||'').split('').reduce((a,c)=>a+c.charCodeAt(0),0)%8;
    const el=document.createElement('div');
    el.className='dm-item'+(currentMode==='dm'&&currentThreadId===t.id?' active':'');
    el.id='dm-thread-'+t.id;
    const isPendingForMe=t.status==='pending'&&t.initiated_by!==me.id;
    el.innerHTML=`
      <div class="dm-avatar av-grad-${gradIdx}" onclick="event.stopPropagation();openProfileModalObj(_dmOther(${t.id}))">${other.avatar?`<img src="${other.avatar}">`:(other.nickname||'?')[0].toUpperCase()}</div>
      <div class="dm-item-body">
        <div class="dm-item-top"><span class="dm-item-name">${other.nickname}</span></div>
        <div class="dm-item-preview">${isPendingForMe?'📨 Заявка на переписку':fmtLastMsgPreview(t)}</div>
      </div>
      ${isPendingForMe?`
        <div class="dm-req-btns">
          <button class="dm-req-btn dm-req-decline" onclick="event.stopPropagation();declineDmRequest(${t.id})" title="Отклонить"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
          <button class="dm-req-btn dm-req-accept" onclick="event.stopPropagation();acceptDmRequest(${t.id})" title="Принять"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></button>
        </div>`:`
        <button class="chat-dots-btn" onclick="event.stopPropagation();toggleChatDotsMenu(event,'dm',${t.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg></button>
      `}
    `;
    el.onclick=()=>openDMChat(other,t);
    list.appendChild(el);
  });
}
function _dmOther(threadId){const t=dmThreads.find(x=>x.id===threadId);return t?t._other:null;}

async function acceptDmRequest(threadId){
  threadId=threadId||currentThreadId;
  try{
    await dbP('bundle_dm_threads',`id=eq.${threadId}`,{status:'accepted'});
    const t=dmThreads.find(x=>x.id===threadId);
    if(t)t.status='accepted';
    if(currentThreadId===threadId){dmCannotSend=false;updateDmRequestBannerUI(t);document.getElementById('sendBtn').disabled=!canSend();}
    renderDMList();
    showToast('Заявка принята');
  }catch{showToast('Ошибка');}
}
async function declineDmRequest(threadId){
  threadId=threadId||currentThreadId;
  try{
    await dbP('bundle_dm_threads',`id=eq.${threadId}`,{status:'declined'});
    dmThreads=dmThreads.filter(x=>x.id!==threadId);
    if(currentThreadId===threadId)switchToGlobal();
    renderDMList();
    showToast('Заявка отклонена');
  }catch{showToast('Ошибка');}
}

function updateDmRequestBannerUI(thread){
  const banner=document.getElementById('dmRequestBanner');
  if(!thread){banner.style.display='none';dmCannotSend=false;return;}
  const isPendingForMe=thread.status==='pending'&&thread.initiated_by!==me.id;
  if(isPendingForMe){
    dmCannotSend=true;
    banner.style.display='flex';
    document.getElementById('dmRequestFromNick').textContent=thread._other?.nickname||'';
  } else {
    dmCannotSend=false;
    banner.style.display='none';
  }
  document.getElementById('sendBtn').disabled=!canSend();
}

// ── DM: CHAT VIEW ──
async function openDMChat(target,thread){
  currentMode='dm';
  currentDMUser=target;
  currentThreadId=thread.id;
  hideChatDotsMenu();
  closeSidebar();
  const gradIdx=target.id.split('').reduce((a,c)=>a+c.charCodeAt(0),0)%8;
  document.getElementById('chatTopbarIcon').innerHTML=`<div class="dm-avatar av-grad-${gradIdx}" style="width:34px;height:34px;font-size:13px;font-weight:700;color:#fff;cursor:pointer" onclick="openProfileModalObj(currentDMUser)">${target.avatar?`<img src="${target.avatar}" style="width:34px;height:34px;border-radius:50%;object-fit:cover">`:(target.nickname||'?')[0].toUpperCase()}</div>`;
  document.getElementById('chatTopbarTitle').textContent=target.nickname;
  document.getElementById('chatTopbarSub').textContent='@'+target.username;
  document.getElementById('globalChatItem').classList.remove('active');
  document.querySelectorAll('.dm-item').forEach(el=>el.classList.remove('active'));
  const dmEl=document.getElementById('dm-thread-'+thread.id);
  if(dmEl)dmEl.classList.add('active');
  updateDmRequestBannerUI(thread);
  clearInterval(dmPollTimer);
  dmRenderedIds.clear();dmLastMsgId=0;
  await loadDMMessages(target);
  dmPollTimer=setInterval(()=>pollDM(target),2000);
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
    if(Array.isArray(msgs)&&msgs.length>0){
      const wrap=document.getElementById('messagesWrap');
      const placeholder=wrap.querySelector('.sys-msg');
      if(placeholder)placeholder.remove();
      msgs.forEach(m=>{if(m.id>dmLastMsgId)dmLastMsgId=m.id;renderDMMsg(m,true);});
    }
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
  else{av.style.cursor='pointer';av.addEventListener('click',ev=>{ev.stopPropagation();openProfileModalObj(currentDMUser);});}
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
  currentMode='global';currentDMUser=null;currentThreadId=null;dmCannotSend=false;
  hideChatDotsMenu();
  clearInterval(dmPollTimer);
  document.getElementById('dmRequestBanner').style.display='none';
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
    if(dmCannotSend){showToast('Дождитесь принятия заявки');return;}
    if(isBlockedPair(currentDMUser.id)){showToast('Недоступно');return;}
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
      if(res&&res[0]){
        if(res[0].id>dmLastMsgId)dmLastMsgId=res[0].id;
        renderDMMsg(res[0],true);
        const previewText=text||(imgUrl?'📷 Фото':'');
        try{await dbP('bundle_dm_threads',`id=eq.${currentThreadId}`,{last_message:previewText,last_message_from:me.id,last_message_at:new Date().toISOString()});}catch{}
        const t=dmThreads.find(x=>x.id===currentThreadId);
        if(t){t.last_message=previewText;t.last_message_from=me.id;t.last_message_at=new Date().toISOString();renderDMList();}
      }
    }catch(e){showToast('Не удалось отправить');inp.value=text;autoResize(inp);}
    document.getElementById('sendBtn').disabled=!canSend();
    return;
  }
  return _origSendMessage();
};

// ── PROFILE MODAL ──
async function openProfileModalById(uid){
  try{
    const users=await dbQ('bundle_users',{filter:`id=eq.${uid}`,select:'id,nickname,username,avatar,last_seen'});
    if(users&&users[0])openProfileModalObj(users[0]);
  }catch{showToast('Ошибка загрузки профиля');}
}
function openProfileModalObj(user){
  if(!user)return;
  profileUser=user;
  const gradIdx=(user.id||'').split('').reduce((a,c)=>a+c.charCodeAt(0),0)%8;
  const av=document.getElementById('profileAvatar');
  av.className='profile-avatar av-grad-'+gradIdx;
  av.innerHTML=user.avatar?`<img src="${user.avatar}">`:(user.nickname||'?')[0].toUpperCase();
  document.getElementById('profileName').textContent=user.nickname||'—';
  document.getElementById('profileHandle').textContent='@'+(user.username||'');
  const ls=document.getElementById('profileLastSeen');
  ls.textContent=user.last_seen?('был(а) в сети '+fmtDate(user.last_seen)+' в '+fmtTime(user.last_seen)):'';
  const msgBtn=document.getElementById('profileMsgBtn');
  const blockBtn=document.getElementById('profileBlockBtn');
  const isMe=user.id===me?.id;
  msgBtn.style.display=isMe?'none':'block';
  blockBtn.style.display=isMe?'none':'block';
  blockBtn.textContent=blockedByMe.has(user.id)?'Разблокировать':'Заблокировать';
  document.getElementById('profileModal').classList.add('show');
}
function closeProfileModal(){document.getElementById('profileModal').classList.remove('show');profileUser=null;}
async function profileModalMessage(){
  if(!profileUser)return;
  if(isBlockedPair(profileUser.id)){showToast('Недоступно');return;}
  try{
    const thread=await getOrCreateThread(profileUser.id);
    closeProfileModal();
    closeNewDM();
    await refreshDmThreads();
    await openDMChat(profileUser,thread);
  }catch{showToast('Ошибка');}
}
async function profileModalToggleBlock(){
  if(!profileUser)return;
  const target=profileUser.id;
  const currentlyBlocked=blockedByMe.has(target);
  try{
    if(currentlyBlocked){
      await dbD('bundle_blocks',`blocker_id=eq.${me.id}&blocked_id=eq.${target}`);
      blockedByMe.delete(target);
      showToast('Разблокирован(а)');
    } else {
      await dbI('bundle_blocks',{blocker_id:me.id,blocked_id:target});
      blockedByMe.add(target);
      showToast('Заблокирован(а)');
      if(currentMode==='dm'&&currentDMUser?.id===target)document.getElementById('sendBtn').disabled=!canSend();
    }
    document.getElementById('profileBlockBtn').textContent=blockedByMe.has(target)?'Разблокировать':'Заблокировать';
  }catch{showToast('Ошибка');}
}

// ── CHAT ITEM 3-DOT MENU (global + dm) ──
function toggleChatDotsMenu(e,type,threadId){
  const menu=document.getElementById('chatDotsMenu');
  const btn=e.currentTarget;
  if(menu.classList.contains('open')&&dotsMenuCtx&&dotsMenuCtx.type===type&&dotsMenuCtx.threadId===threadId){hideChatDotsMenu();return;}
  dotsMenuCtx={type,threadId};
  let html='';
  if(type==='global'){
    const muted=isChatMuted('global');
    html=`
      <div class="chat-dots-item" onclick="muteFromDotsMenu()">${svgBell()}${muted?'Включить уведомления':'Выключить уведомления'}</div>
      <div class="chat-dots-item danger" onclick="leaveGlobalChat()">${svgLeave()}Выйти</div>`;
  } else {
    const t=dmThreads.find(x=>x.id===threadId);
    const blocked=t?blockedByMe.has(t._other.id):false;
    const muted=isChatMuted('dm-'+threadId);
    html=`
      <div class="chat-dots-item danger" onclick="blockFromDotsMenu(${threadId})">${svgBlock()}${blocked?'Разблокировать':'Заблокировать'}</div>
      <div class="chat-dots-item danger" onclick="deleteChatFromDotsMenu(${threadId})">${svgTrash()}Удалить чат</div>
      <div class="chat-dots-item" onclick="muteFromDotsMenu(${threadId})">${svgBell()}${muted?'Включить уведомления':'Выключить уведомления'}</div>`;
  }
  menu.innerHTML=html;
  const r=btn.getBoundingClientRect();
  menu.style.top=Math.min(r.bottom+4,window.innerHeight-150)+'px';
  menu.style.left=Math.min(r.left,window.innerWidth-190)+'px';
  menu.classList.add('open');
}
function hideChatDotsMenu(){document.getElementById('chatDotsMenu').classList.remove('open');dotsMenuCtx=null;}
document.addEventListener('click',e=>{
  const menu=document.getElementById('chatDotsMenu');
  if(menu&&menu.classList.contains('open')&&!menu.contains(e.target))hideChatDotsMenu();
});
function svgBell(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';}
function svgLeave(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';}
function svgBlock(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>';}
function svgTrash(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';}

function muteFromDotsMenu(threadId){
  const id=threadId?('dm-'+threadId):'global';
  toggleChatMute(id);
  hideChatDotsMenu();
  showToast(isChatMuted(id)?'Уведомления выключены':'Уведомления включены');
}
function leaveGlobalChat(){
  hiddenGlobal=true;
  localStorage.setItem('bundle-global-hidden','1');
  document.getElementById('globalChatItem').style.display='none';
  document.getElementById('restoreGlobalBtn').style.display='flex';
  hideChatDotsMenu();
  if(currentMode==='global'){
    if(dmThreads.length>0)openDMChat(dmThreads[0]._other,dmThreads[0]);
  }
  showToast('Вы вышли из глобального чата');
}
function restoreGlobalChat(){
  hiddenGlobal=false;
  localStorage.setItem('bundle-global-hidden','0');
  document.getElementById('globalChatItem').style.display='flex';
  document.getElementById('restoreGlobalBtn').style.display='none';
  showToast('Глобальный чат восстановлен');
}
async function blockFromDotsMenu(threadId){
  const t=dmThreads.find(x=>x.id===threadId);
  hideChatDotsMenu();
  if(!t)return;
  const target=t._other.id;
  const currentlyBlocked=blockedByMe.has(target);
  try{
    if(currentlyBlocked){
      await dbD('bundle_blocks',`blocker_id=eq.${me.id}&blocked_id=eq.${target}`);
      blockedByMe.delete(target);
      showToast('Разблокирован(а)');
    } else {
      await dbI('bundle_blocks',{blocker_id:me.id,blocked_id:target});
      blockedByMe.add(target);
      showToast('Заблокирован(а)');
      if(currentMode==='dm'&&currentDMUser?.id===target)document.getElementById('sendBtn').disabled=!canSend();
    }
  }catch{showToast('Ошибка');}
}
async function deleteChatFromDotsMenu(threadId){
  hideChatDotsMenu();
  try{
    await dbI('bundle_dm_hidden',{thread_id:threadId,user_id:me.id});
  }catch{
    try{await dbP('bundle_dm_hidden',`thread_id=eq.${threadId}&user_id=eq.${me.id}`,{hidden_at:new Date().toISOString()});}catch{}
  }
  dmThreads=dmThreads.filter(x=>x.id!==threadId);
  renderDMList();
  if(currentThreadId===threadId)switchToGlobal();
  showToast('Чат удалён');
}
