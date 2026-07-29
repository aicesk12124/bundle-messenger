// ── THEME ──
function applyTheme(){
  const dark=themeMode==='dark'||(themeMode==='system'&&matchMedia('(prefers-color-scheme:dark)').matches);
  document.documentElement.setAttribute('data-theme',dark?'':'light');
  document.querySelectorAll('.theme-opt').forEach(e=>e.classList.toggle('active',e.dataset.theme===themeMode));
}
function setTheme(t){themeMode=t;localStorage.setItem('bundle-theme',t);applyTheme();document.getElementById('themeDD').classList.remove('open');}
function toggleThemeDD(){document.getElementById('themeDD').classList.toggle('open');}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{if(themeMode==='system')applyTheme();});
document.addEventListener('click',e=>{
  if(!e.target.closest('.theme-btn')) document.getElementById('themeDD').classList.remove('open');
  if(!e.target.closest('.admin-menu-btn')&&!e.target.closest('#adminActionsMenu')){const m=document.getElementById('adminActionsMenu');if(m)m.classList.remove('open');}
  if(!e.target.closest('#msgMenu')) hideMsgMenu();
});
applyTheme();

// ── SIDEBAR ──
function openSidebar(){document.getElementById('sidebar').classList.add('open');document.getElementById('sidebarOverlay').classList.add('show');document.body.style.overflow='hidden';}
function closeSidebar(){document.getElementById('sidebar').classList.remove('open');document.getElementById('sidebarOverlay').classList.remove('show');document.body.style.overflow='';}

// ── CROP ──
function cropCircle(src,size=200){return new Promise(res=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');x.beginPath();x.arc(size/2,size/2,size/2,0,Math.PI*2);x.clip();const s=Math.min(i.width,i.height);x.drawImage(i,(i.width-s)/2,(i.height-s)/2,s,s,0,0,size,size);res(c.toDataURL('image/jpeg',.82));};i.src=src;});}
document.getElementById('avatarInput').addEventListener('change',function(){
  const f=this.files[0];if(!f)return;
  const r=new FileReader();r.onload=async e=>{avatarDataUrl=await cropCircle(e.target.result);document.getElementById('avatarPreview').innerHTML=`<img src="${avatarDataUrl}" style="width:80px;height:80px;border-radius:50%;object-fit:cover">`;};r.readAsDataURL(f);
});

// ── UTILS ──
const isAdmin=nick=>(nick||'').trim().toLowerCase()===ADMIN_NICK_LOWER;
const isAdminUser=u=>(u||'').trim().toLowerCase()===ADMIN_USERNAME;
const hashP=p=>btoa(unescape(encodeURIComponent(p)));
const genCode=()=>String(Math.floor(10000+Math.random()*90000));
function showToast(m,d=3000){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),d);}

// ── EMAIL OTP ──
async function sendOtp(email,code,name){
  if(EMAILJS_PUBLIC_KEY==='ВСТАВЬ_PUBLIC_KEY'){
    showToast(`📧 DEV режим: код ${code}`,12000);return;
  }
  emailjs.init(EMAILJS_PUBLIC_KEY);
  await emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_TEMPLATE_ID,{to_email:email,code,user_name:name||email});
}

// ── FORMATTERS ──
const fmtTime=ts=>new Date(ts).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
function fmtDate(ts){const d=new Date(ts),t=new Date();if(d.toDateString()===t.toDateString())return'Сегодня';const y=new Date(t);y.setDate(t.getDate()-1);if(d.toDateString()===y.toDateString())return'Вчера';return d.toLocaleDateString('ru-RU',{day:'numeric',month:'long'});}

// ── BLOCKING / MUTED CHATS HELPERS ──
const isBlockedPair=uid=>blockedByMe.has(uid)||blockedMe.has(uid);
function persistMuted(){localStorage.setItem('bundle-muted',JSON.stringify([...mutedChatIds]));}
function isChatMuted(id){return mutedChatIds.has(id);}
function toggleChatMute(id){if(mutedChatIds.has(id))mutedChatIds.delete(id);else mutedChatIds.add(id);persistMuted();}
