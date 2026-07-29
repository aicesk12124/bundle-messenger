// ── MESSAGE HELPERS ──
const canSend=()=>!isMuted()&&!dmCannotSend&&!(currentMode==='dm'&&currentDMUser&&isBlockedPair(currentDMUser.id))&&(!!(document.getElementById('msgInput').value.trim())||!!attachFile);

// ── IMAGE ATTACH ──
function handleFileSelect(e){
  const f=e.target.files[0];if(!f)return;
  if(!f.type.startsWith('image/')){showToast('Только изображения');return;}
  attachFile=f;
  const r=new FileReader();r.onload=ev=>{
    document.getElementById('imgPreviewThumb').src=ev.target.result;
    document.getElementById('imgPreviewBar').classList.add('show');
    document.getElementById('sendBtn').disabled=!canSend();
  };r.readAsDataURL(f);e.target.value='';
}
function clearImgAttach(){attachFile=null;document.getElementById('imgPreviewBar').classList.remove('show');document.getElementById('imgPreviewThumb').src='';document.getElementById('sendBtn').disabled=!canSend();}

// ── MUTE ──
const isMuted=()=>me&&me.muted_until&&new Date(me.muted_until)>new Date();
async function checkMute(){
  if(!me)return;
  try{const f=await dbQ('bundle_users',{filter:`id=eq.${me.id}`,select:'muted_until'});if(f&&f[0]){me.muted_until=f[0].muted_until;localStorage.setItem('bundle-user',JSON.stringify(me));}}catch{}
  const muted=isMuted();
  document.getElementById('mutedBanner').style.display=muted?'block':'none';
  const inp=document.getElementById('msgInput');
  if(muted){const u=new Date(me.muted_until).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});document.getElementById('mutedUntilText').textContent=u;inp.placeholder='🔇 Замьючен...';inp.disabled=true;document.getElementById('sendBtn').disabled=true;}
  else{inp.placeholder='Написать сообщение...';inp.disabled=false;document.getElementById('sendBtn').disabled=!canSend();}
}
function openMuteModal(uid,nick){muteUid=uid;muteNick=nick;document.getElementById('muteTargetLabel').textContent=nick;document.getElementById('muteDurationNum').value=1;document.getElementById('muteDurationUnit').value='day';updateMutePreview();document.getElementById('muteModal').classList.add('show');}
function closeMuteModal(){document.getElementById('muteModal').classList.remove('show');muteUid=null;muteNick=null;}
function calcMuteDate(){const n=parseInt(document.getElementById('muteDurationNum').value)||1,u=document.getElementById('muteDurationUnit').value,ms={minute:6e4,hour:36e5,day:864e5,week:6048e5,month:30*864e5,year:365*864e5,century:100*365*864e5};return new Date(Date.now()+n*(ms[u]||864e5));}
function updateMutePreview(){const d=calcMuteDate();document.getElementById('muteUntilPreview').textContent='до: '+d.toLocaleString('ru-RU',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});}
async function confirmMute(){if(!muteUid)return;try{await dbP('bundle_users',`id=eq.${muteUid}`,{muted_until:calcMuteDate().toISOString()});showToast(`${muteNick} замьючен`);closeMuteModal();hideMsgMenu();}catch{showToast('Ошибка');}}

// ── AVATAR MODAL ──
function openAvatarModal(){newModalAvatar=null;const p=document.getElementById('modalAvatarPreview');p.innerHTML=me.avatar?`<img src="${me.avatar}">`:'';if(!me.avatar)p.textContent=me.nickname[0].toUpperCase();document.getElementById('avatarModal').classList.add('show');}
function closeAvatarModal(){document.getElementById('avatarModal').classList.remove('show');newModalAvatar=null;}
document.getElementById('avatarModal').addEventListener('click',e=>{if(e.target===document.getElementById('avatarModal'))closeAvatarModal();});
document.getElementById('modalAvatarInput').addEventListener('change',function(){const f=this.files[0];if(!f)return;const r=new FileReader();r.onload=async e=>{newModalAvatar=await cropCircle(e.target.result);document.getElementById('modalAvatarPreview').innerHTML=`<img src="${newModalAvatar}">`;};r.readAsDataURL(f);});
async function saveAvatar(){if(!newModalAvatar){closeAvatarModal();return;}const btn=document.getElementById('saveAvatarBtn');btn.disabled=true;btn.textContent='Сохраняем...';try{await dbP('bundle_users',`id=eq.${me.id}`,{avatar:newModalAvatar});me.avatar=newModalAvatar;localStorage.setItem('bundle-user',JSON.stringify(me));updateSidebar();closeAvatarModal();showToast('Аватар обновлён!');}catch{showToast('Ошибка');}btn.disabled=false;btn.textContent='Сохранить';}

// ── ADMIN ──
function toggleAdminMenu(){document.getElementById('adminActionsMenu').classList.toggle('open');}
function adminClearChat(){document.getElementById('adminActionsMenu').classList.remove('open');document.getElementById('clearChatModal').classList.add('show');}
async function confirmClearChat(){document.getElementById('clearChatModal').classList.remove('show');document.getElementById('messagesWrap').innerHTML='<div class="sys-msg">Чат очищен</div>';renderedIds.clear();lastSenderId=null;lastDate=null;lastMsgId=0;try{await dbD('bundle_messages','id=gt.0');showToast('Чат очищен');}catch{showToast('Ошибка');}}


// ── MESSAGE RENDERING ──

async function loadMessages(){
  pollReady=false;
  isLoadingMessages=true;
  renderedIds.clear();lastSenderId=null;lastDate=null;lastMsgId=0;
  const wrap=document.getElementById('messagesWrap');
  wrap.innerHTML='<div class="loading-msg">Загрузка...</div>';
  try{
    const msgs=await dbQ('bundle_messages',{select:'*',order:'created_at.asc',limit:150});
    wrap.innerHTML='';lastSenderId=null;lastDate=null;renderedIds.clear();
    if(!msgs||msgs.length===0){wrap.innerHTML='<div class="sys-msg">Будь первым — напиши что-нибудь!</div>';isLoadingMessages=false;pollReady=true;return;}
    msgs.forEach(m=>{renderMsg(m,false);});
    lastMsgId=msgs[msgs.length-1].id;
    wrap.scrollTop=wrap.scrollHeight;
  }catch(e){
    console.error('❌ loadMessages error:', e);
    wrap.innerHTML='<div class="loading-msg" style="color:#f87171">⚠️ Не удалось загрузить. Проверь Console.</div>';
  }
  isLoadingMessages=false;
  pollReady=true;
}

function renderMsg(msg,scroll){
  if(msg.id&&renderedIds.has(String(msg.id)))return;
  if(msg.id)renderedIds.add(String(msg.id));
  const isOwn=msg.user_id===me?.id;
  if(!isOwn&&isBlockedPair(msg.user_id))return; // скрываем сообщения заблокированных друг для друга
  const wrap=document.getElementById('messagesWrap');
  const ds=fmtDate(msg.created_at);
  if(ds!==lastDate){const d=document.createElement('div');d.className='date-divider';d.textContent=ds;wrap.appendChild(d);lastDate=ds;lastSenderId=null;}
  const showSender=!isOwn&&msg.user_id!==lastSenderId;
  lastSenderId=msg.user_id;
  const adm=isAdmin(msg.user_nickname||'');

  const grp=document.createElement('div');
  grp.className='msg-group'+(isOwn?' own':'');
  grp.dataset.msgId=msg.id;grp.dataset.uid=msg.user_id;grp.dataset.nick=msg.user_nickname||'';
  grp.addEventListener('click',e=>{e.stopPropagation();showCtxMenu(e,{id:msg.id,content:msg.content,user_id:msg.user_id,user_nickname:msg.user_nickname||'',image_url:msg.image_url||null});});

  const av=document.createElement('div');
  const _gradIdx=(s=>s.split('').reduce((a,c)=>a+c.charCodeAt(0),0)%8)(msg.user_id||'');
  av.className='msg-avatar av-grad-'+_gradIdx;
  if(msg.user_avatar)av.innerHTML=`<img src="${msg.user_avatar}">`;
  else{av.textContent=(msg.user_nickname||'?')[0].toUpperCase();av.style.color='#fff';}
  if(!isOwn){av.style.cursor='pointer';av.addEventListener('click',ev=>{ev.stopPropagation();openProfileModalById(msg.user_id);});}
  // Only show avatar on last message in a group (when next msg is different sender)
  if(isOwn)av.style.visibility='hidden';

  const cont=document.createElement('div');cont.className='msg-content';

  if(showSender){const s=document.createElement('div');s.className='msg-sender';s.innerHTML=msg.user_nickname+(adm?'<span class="admin-badge">ADMIN</span>':'');cont.appendChild(s);}

  if(msg.image_url){
    const bbl=document.createElement('div');bbl.className='bubble img-bubble';
    const placeholder=document.createElement('div');placeholder.className='img-placeholder';
    const img=document.createElement('img');img.className='chat-img';
    const spinner=document.createElement('div');spinner.className='img-spinner';
    spinner.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>';
    img.onload=()=>{img.classList.add('loaded');spinner.classList.add('hide');};
    img.src=msg.image_url;
    img.onclick=ev=>{ev.stopPropagation();document.getElementById('lightboxImg').src=msg.image_url;document.getElementById('lightbox').classList.add('show');};
    placeholder.appendChild(img);placeholder.appendChild(spinner);
    bbl.appendChild(placeholder);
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

// ── CTX MENU ──
async function showCtxMenu(e,msg){
  ctxMsg=msg;
  const menu=document.getElementById('msgMenu');
  const amAdm=isAdmin(me?.nickname||'');
  const own=msg.user_id===me?.id;
  const tgAdm=isAdmin(msg.user_nickname||'');
  document.getElementById('ctxDelBtn').style.display=(own||amAdm)?'flex':'none';
  // Check if target user is currently muted
  let targetMuted=false;
  if(amAdm&&!own&&!tgAdm){
    try{const u=await dbQ('bundle_users',{filter:`id=eq.${msg.user_id}`,select:'muted_until'});
      targetMuted=u&&u[0]&&u[0].muted_until&&new Date(u[0].muted_until)>new Date();}catch{}
  }
  document.getElementById('ctxMuteBtn').style.display=(amAdm&&!own&&!tgAdm&&!targetMuted)?'flex':'none';
  document.getElementById('ctxUnmuteBtn').style.display=(amAdm&&!own&&!tgAdm&&targetMuted)?'flex':'none';
  menu.style.display='block';
  const mh=44+((own||amAdm)?44:0)+((amAdm&&!own&&!tgAdm)?44:0);
  menu.style.left=Math.min(e.clientX,innerWidth-170)+'px';
  menu.style.top=Math.min(e.clientY,innerHeight-mh-8)+'px';
}
function hideMsgMenu(){document.getElementById('msgMenu').style.display='none';ctxMsg=null;}
function ctxCopy(){if(!ctxMsg)return;navigator.clipboard.writeText(ctxMsg.content||ctxMsg.image_url||'').then(()=>showToast('Скопировано'));hideMsgMenu();}
async function ctxDelete(){if(!ctxMsg)return;const id=ctxMsg.id;hideMsgMenu();const el=document.querySelector(`[data-msg-id="${id}"]`);if(el)el.remove();renderedIds.delete(String(id));try{await dbD('bundle_messages',`id=eq.${id}`);showToast('Удалено');}catch{showToast('Ошибка');}}
function ctxMute(){if(!ctxMsg)return;const uid=ctxMsg.user_id,nick=ctxMsg.user_nickname;hideMsgMenu();openMuteModal(uid,nick);}
async function ctxUnmute(){if(!ctxMsg)return;const uid=ctxMsg.user_id,nick=ctxMsg.user_nickname;hideMsgMenu();try{await dbP('bundle_users',`id=eq.${uid}`,{muted_until:null});showToast(`${nick} размучен ✅`);}catch{showToast('Ошибка');}}

// ── SEND ──
async function sendMessage(){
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
    const res=await dbI('bundle_messages',{user_id:me.id,user_nickname:me.nickname,user_avatar:me.avatar||null,content:text||null,image_url:imgUrl||null,channel:'global'});
    if(res&&res[0]){if(res[0].id>lastMsgId)lastMsgId=res[0].id;renderMsg(res[0],true);}
  }catch{showToast('Не удалось отправить');inp.value=text;autoResize(inp);document.getElementById('sendBtn').disabled=!canSend();}
}
function handleKey(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage();}}
function autoResize(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,100)+'px';if(!isMuted())document.getElementById('sendBtn').disabled=!canSend();}

// ── POLL ──
function connectPoll(){
  clearInterval(pollTimer);
  pollTimer=setInterval(async()=>{
    if(!me||!pollReady)return;
    try{const msgs=await dbQ('bundle_messages',{select:'*',filter:`id=gt.${lastMsgId}`,order:'created_at.asc',limit:30});
      if(Array.isArray(msgs)&&msgs.length>0)msgs.forEach(m=>{if(m.id>lastMsgId)lastMsgId=m.id;renderMsg(m,true);});
    }catch{}
  },2000);
  document.removeEventListener('visibilitychange',onVis);
  document.addEventListener('visibilitychange',onVis);
}
async function onVis(){
  if(document.visibilityState==='visible'&&me&&pollReady){
    try{const msgs=await dbQ('bundle_messages',{select:'*',filter:`id=gt.${lastMsgId}`,order:'created_at.asc',limit:50});
      if(Array.isArray(msgs)&&msgs.length>0)msgs.forEach(m=>{if(m.id>lastMsgId)lastMsgId=m.id;renderMsg(m,true);});
    }catch{}
  }
}

// ── ONLINE ──
async function updateOnline(){
  try{const since=new Date(Date.now()-60000).toISOString();const u=await dbQ('bundle_users',{filter:`last_seen=gte.${since}`,select:'id'});document.getElementById('onlineCount').textContent=Array.isArray(u)?Math.max(u.length,1):1;}catch{}
}
