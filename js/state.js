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
