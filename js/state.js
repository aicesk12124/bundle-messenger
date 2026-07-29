// ── AUTH / SESSION STATE ──
let me=null,avatarDataUrl=null,newModalAvatar=null,isLoadingMessages=false,pollReady=false;
let themeMode=localStorage.getItem('bundle-theme')||'system';
let lastSenderId=null,lastDate=null,renderedIds=new Set(),lastMsgId=0;
let pollTimer=null,ctxMsg=null;
let muteUid=null,muteNick=null;
let otpCode=null,otpData=null,otpMode=null,forgotUid=null;
let attachFile=null;

// ── DM STATE ──
let currentMode='global'; // 'global' or dm user_id
let currentDMUser=null;
let dmPollTimer=null;
let dmLastMsgId=0;
let dmRenderedIds=new Set();
let dmConversations={}; // uid -> {user, msgs}

// ── NEW FEATURES STATE ──
let dmThreads=[];                 // список тредов личных чатов (с join'ом собеседника + last message)
let blockedByMe=new Set();        // id пользователей, которых заблокировал я
let blockedMe=new Set();          // id пользователей, которые заблокировали меня
let mutedChatIds=new Set(JSON.parse(localStorage.getItem('bundle-muted')||'[]')); // 'global' или thread id
let hiddenGlobal=localStorage.getItem('bundle-global-hidden')==='1';
let profileUser=null;             // пользователь, чей профиль сейчас открыт в модалке
let dotsMenuCtx=null;             // {type:'global'} | {type:'dm', threadId, thread}
let currentThreadId=null;         // id треда текущего открытого личного чата
let dmThreadsPollTimer=null;
let dmCannotSend=false;           // true пока получатель заявки её не принял
let onlineInterval=null,lastSeenInterval=null,muteCheckInterval=null;
