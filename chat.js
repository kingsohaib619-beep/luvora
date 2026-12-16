(()=>{
const $=s=>document.querySelector(s),cfg=window.LUVORA_CONFIG||{};
const db=cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
let me=null,meProfile=null,active=null,activeProfile=null,replyTo=null,recorder=null,recordChunks=[],channel=null,allProfiles=new Map(),busy=false,refreshTimer=null,renderVersion=0;const signedUrlCache=new Map();
const emojis=['😀','😂','🥰','😍','😘','❤️','💕','💗','💖','🔥','✨','🌹','👍','🙏','😭','😊','😉','🤍','💔','🎉','😎','🥹','💞','🫶','🌙','☀️','💐','💌'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status=s=>$('#chatStatus').textContent=s||'';
const avatar=p=>p?.avatar_url||'assets/avatar-default-male.svg';
const label=p=>p?.display_name||p?.username||'عضو Luvora';
async function profileById(id){
 if(allProfiles.has(id))return allProfiles.get(id);
 const {data}=await db.from('profiles').select('id,username,display_name,avatar_url,verified,gender').eq('id',id).maybeSingle();
 if(data)allProfiles.set(id,data);return data;
}
async function loadConversations(){
 const {data,error}=await db.from('direct_messages').select('id,sender_id,recipient_id,body,media_type,created_at,read_at,deleted_at').or('sender_id.eq.'+me.id+',recipient_id.eq.'+me.id).order('created_at',{ascending:false}).limit(100);
 if(error){$('#conversationList').innerHTML='<p class="chat-muted">تعذر تحميل المحادثات. تأكد من تشغيل تحديث قاعدة البيانات.</p>';return}
 const latest=new Map();for(const m of data||[]){const id=m.sender_id===me.id?m.recipient_id:m.sender_id;if(!latest.has(id))latest.set(id,m)}
 $('#conversationList').innerHTML='';
 if(!latest.size){$('#conversationList').innerHTML='<p class="chat-muted">لا توجد محادثات بعد. ابحث عن مستخدم لبدء محادثة.</p>';return}
 const missing=[...latest.keys()].filter(id=>!allProfiles.has(id));if(missing.length){const {data:profiles}=await db.from('profiles').select('id,username,display_name,avatar_url,verified,gender').in('id',missing);(profiles||[]).forEach(p=>allProfiles.set(p.id,p))}
 for(const [id,m] of latest){const p=allProfiles.get(id);if(!p)continue;const b=document.createElement('button');b.className='conversation-item'+(active===id?' active':'');const preview=m.deleted_at?'تم حذف الرسالة':m.body|| (m.media_type?.startsWith('audio')?'🎙 رسالة صوتية':m.media_type?.startsWith('image')?'📷 صورة':m.media_type?.startsWith('video')?'🎬 فيديو':'📎 ملف');b.innerHTML='<img src="'+esc(avatar(p))+'" alt=""><span class="conversation-meta"><strong>'+esc(label(p))+'</strong><small>'+esc(preview)+'</small></span>'+(m.recipient_id===me.id&&!m.read_at?'<span class="unread-count">•</span>':'');b.onclick=()=>openConversation(id,p);$('#conversationList').append(b)}
}
async function searchPeople(q){
 const box=$('#peopleResults');if(q.trim().length<2){box.classList.add('hidden');box.innerHTML='';return}
 const term=q.trim().replace(/[^a-zA-Z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
 const {data,error}=await db.from('profiles').select('id,username,display_name,avatar_url,verified,gender').or('username.ilike.%'+term+'%,display_name.ilike.%'+term+'%').neq('id',me.id).limit(12);
 if(error){box.innerHTML='<p class="chat-muted">تعذر البحث.</p>';box.classList.remove('hidden');return}
 box.innerHTML='';for(const p of data||[]){allProfiles.set(p.id,p);const b=document.createElement('button');b.className='person-result';b.innerHTML='<img src="'+esc(avatar(p))+'" alt=""><span>'+esc(label(p))+' · @'+esc(p.username||'')+'</span><b>مراسلة</b>';b.onclick=()=>{openConversation(p.id,p);box.classList.add('hidden');$('#peopleSearch').value=''};box.append(b)}
 if(!data?.length)box.innerHTML='<p class="chat-muted">لم نعثر على مستخدم.</p>';box.classList.remove('hidden');
}
async function openConversation(id,p){
 document.body.classList.add('chat-open');
 const changed=active!==id;active=id;if(changed){renderVersion++;$('#messageList').scrollTop=0;$('#messageList').dataset.hasRendered=''}activeProfile=p||await profileById(id);if(!activeProfile)return;
 $('#chatEmpty').classList.add('hidden');$('#chatConversation').classList.remove('hidden');
 $('#activeAvatar').src=avatar(activeProfile);$('#activeName').textContent=label(activeProfile);$('#activeUsername').textContent='@'+(activeProfile.username||'');
 $('#activeProfileLink').href='public-profile.html?username='+encodeURIComponent(activeProfile.username||'');
 await loadMessages();await db.rpc('luvora_mark_messages_read',{p_other_user:id});await loadConversations();
 if(channel)await db.removeChannel(channel);
 channel=db.channel('luvora-chat-'+me.id+'-'+id).on('postgres_changes',{event:'*',schema:'public',table:'direct_messages'},payload=>{
  const row=payload.new||payload.old;if(!row||!active||(row.sender_id!==me.id&&row.sender_id!==active)||(row.recipient_id!==me.id&&row.recipient_id!==active))return;
  if(payload.eventType==='INSERT'&&row.sender_id===me.id)return;
  clearTimeout(refreshTimer);refreshTimer=setTimeout(async()=>{await loadMessages();await loadConversations();if(row.sender_id===active)await db.rpc('luvora_mark_messages_read',{p_other_user:active})},220);
 }).subscribe();
}
function isVideoMessage(m){const ext=(m.media_name||m.media_path||'').split('.').pop().toLowerCase();return (m.media_type||'').toLowerCase().startsWith('video/')||['mp4','mov','qt','m4v','webm','mkv','avi','3gp','3g2','mpeg','mpg','ogv','ogg','ts','mts','m2ts','wmv','flv','asf','dv','vob'].includes(ext)}
async function signedMedia(path){const cached=signedUrlCache.get(path);if(cached&&cached.until>Date.now())return cached.url;const {data,error}=await db.storage.from('luvora-chat-media').createSignedUrl(path,3600);if(error)return '';signedUrlCache.set(path,{url:data.signedUrl,until:Date.now()+3300000});return data.signedUrl}
async function loadMessages(){
 if(!active)return;
 const version=++renderVersion;
 const list=$('#messageList'),wasNearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<100;
 const {data,error}=await db.from('direct_messages').select('*').or('and(sender_id.eq.'+me.id+',recipient_id.eq.'+active+'),and(sender_id.eq.'+active+',recipient_id.eq.'+me.id+')').order('created_at',{ascending:true}).limit(100);
 if(error){status('تعذر تحميل الرسائل: '+error.message);return}
 if(version!==renderVersion)return;
 const rows=data||[],byId=new Map(rows.map(x=>[x.id,x]));
 const mediaRows=rows.filter(m=>m.media_path&&!m.deleted_at);
 const mediaUrls=await Promise.all(mediaRows.map(m=>signedMedia(m.media_path)));
 if(version!==renderVersion)return;
 const urls=new Map(mediaRows.map((m,i)=>[m.id,mediaUrls[i]]));
 const myProfile=meProfile||{id:me.id,avatar_url:'',username:'أنت'};
 const otherProfile=activeProfile||await profileById(active);
 const fragment=document.createDocumentFragment();
 for(const m of rows){
  const mine=m.sender_id===me.id,sender=mine?myProfile:otherProfile,row=document.createElement('div');
  row.className='message-row'+(mine?' mine':' received');row.dataset.side=mine?'sent':'received';
  const profileHref=mine?'profile.html':'public-profile.html?username='+encodeURIComponent(sender.username||'');
  const avatarHtml='<a class="message-avatar-link" href="'+esc(profileHref)+'" aria-label="عرض الملف الشخصي لـ '+esc(label(sender))+'"><img class="message-avatar" src="'+esc(avatar(sender))+'" alt="" loading="lazy"></a>';
  let content=m.deleted_at?'<i>تم حذف هذه الرسالة</i>':esc(m.body||'');
  if(m.reply_to_id){const parent=byId.get(m.reply_to_id);if(parent)content='<div class="reply-quote">'+esc(parent.body||'مرفق')+'</div>'+content}
  const url=urls.get(m.id);
  if(url){if(m.media_type?.startsWith('image/'))content+='<img src="'+esc(url)+'" alt="صورة مرسلة" loading="lazy">';else if(m.media_type?.startsWith('audio/'))content+='<audio class="message-audio" controls preload="metadata" playsinline src="'+esc(url)+'"></audio>';else if(isVideoMessage(m))content+='<video controls playsinline preload="metadata" src="'+esc(url)+'"></video>';else content+='<a class="message-file" href="'+esc(url)+'" target="_blank" rel="noopener">📎 '+esc(m.media_name||'فتح الملف')+'</a>'}
  const time=new Date(m.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  row.innerHTML=(mine?'':'<div class="message-avatar-wrap">'+avatarHtml+'</div>')+'<div class="message-content-wrap message-stack"><div class="message-bubble">'+content+'</div><div class="message-meta"><div class="message-time">'+time+(mine?(m.read_at?' · تمت القراءة':' · تم الإرسال'):'')+'</div><div class="message-actions"><button data-reply="'+m.id+'">رد</button>'+(mine&&!m.deleted_at?'<button data-delete="'+m.id+'">حذف</button>':'')+'</div></div></div>';
  fragment.append(row);
 }
 list.replaceChildren(fragment);
 if(wasNearBottom||!list.dataset.hasRendered)list.scrollTop=list.scrollHeight;
 list.dataset.hasRendered='1';
 list.querySelectorAll('[data-reply]').forEach(b=>b.onclick=()=>{const m=byId.get(b.dataset.reply);replyTo=m;$('#replyText').textContent='رد على: '+(m.body||'مرفق');$('#replyBar').classList.remove('hidden');$('#messageInput').focus()});
 list.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('هل تريد حذف هذه الرسالة؟'))return;const {error}=await db.rpc('luvora_delete_message',{p_message_id:b.dataset.delete});if(error)status(error.message);else{signedUrlCache.clear();await loadMessages()}});
}
async function sendMessage(body,file=null){
 if(!active||busy)return;body=body.trim();if(!body&&!file)return;
 busy=true;$('#sendButton').disabled=true;status('جارٍ الإرسال...');
 try{
  let media_path=null,media_type=null,media_name=null;
  if(file){
   if(file.size>200*1024*1024)throw Error('الحد الأقصى للمرفق 200 ميغابايت.');
   const rawType=(file.type||'').split(';')[0].trim().toLowerCase();
   const ext=(file.name.split('.').pop()||'').toLowerCase().replace(/[^a-z0-9]/g,'');
   const videoExtMime={'mp4':'video/mp4','mov':'video/quicktime','qt':'video/quicktime','m4v':'video/x-m4v','webm':'video/webm','mkv':'video/x-matroska','avi':'video/x-msvideo','3gp':'video/3gpp','3g2':'video/3gpp2','mpeg':'video/mpeg','mpg':'video/mpeg','ogv':'video/ogg','ogg':'video/ogg','ts':'video/mp2t','mts':'video/mp2t','m2ts':'video/mp2t','wmv':'video/x-ms-wmv','flv':'video/x-flv','asf':'video/x-ms-asf','dv':'video/x-dv','vob':'video/mpeg'};
   const isVideo=rawType.startsWith('video/')||!!videoExtMime[ext];
   const allowedNonVideo=/^(image\/(jpeg|png|webp|gif)|audio\/(webm|ogg|mpeg|mp4|aac|wav|x-wav)|application\/pdf|text\/plain)$/;
   if(!isVideo&&!allowedNonVideo.test(rawType))throw Error('نوع الملف غير مدعوم.');
   media_type=isVideo?(rawType.startsWith('video/')?rawType:videoExtMime[ext]):rawType;
   media_name=file.name;
   const extMap={'audio/mp4':'m4a','audio/aac':'aac','audio/ogg':'ogg','audio/webm':'webm','audio/mpeg':'mp3','audio/wav':'wav','audio/x-wav':'wav','video/mp4':'mp4','video/quicktime':'mov','video/x-m4v':'m4v','video/webm':'webm','video/x-matroska':'mkv','video/x-msvideo':'avi','video/3gpp':'3gp','video/3gpp2':'3g2','video/mpeg':'mpg','video/ogg':'ogv','video/mp2t':'ts','video/x-ms-wmv':'wmv','video/x-flv':'flv'};
   const fileExt=ext||extMap[media_type]||(media_type.startsWith('video/')?'video':'bin');
   media_path=me.id+'/'+active+'/'+crypto.randomUUID()+'.'+fileExt;
   const {error}=await db.storage.from('luvora-chat-media').upload(media_path,file,{contentType:media_type,cacheControl:'3600',upsert:false});if(error)throw error;
  }
  const payload={sender_id:me.id,recipient_id:active,body:body||null,media_path,media_type,media_name,reply_to_id:replyTo?.id||null};
  const {error}=await db.from('direct_messages').insert(payload);if(error)throw error;
  $('#messageInput').value='';$('#messageInput').style.height='44px';replyTo=null;$('#replyBar').classList.add('hidden');await loadMessages();await loadConversations();status('');
 }catch(e){status('تعذر الإرسال: '+(e.message||'حدث خطأ'))}finally{busy=false;$('#sendButton').disabled=false}
}
function setup(){
 $('#chatBackButton').onclick=()=>{document.body.classList.remove('chat-open');$('#chatConversation').classList.add('hidden');$('#chatEmpty').classList.remove('hidden')};
 $('#sendButton').onclick=()=>sendMessage($('#messageInput').value);
 $('#messageInput').addEventListener('input',e=>{e.target.style.height='44px';e.target.style.height=Math.min(e.target.scrollHeight,120)+'px'});
 $('#messageInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage($('#messageInput').value)}});
 $('#attachmentInput').onchange=async e=>{const f=e.target.files?.[0];if(f)await sendMessage('',f);e.target.value=''};
 $('#peopleSearch').oninput=e=>searchPeople(e.target.value);
 $('#cancelReply').onclick=()=>{replyTo=null;$('#replyBar').classList.add('hidden')};
 $('#emojiPicker').innerHTML=emojis.map(x=>'<button type="button">'+x+'</button>').join('');
 $('#emojiPicker').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('#messageInput').value+=$('#messageInput').value?' '+b.textContent:b.textContent;$('#emojiPicker').classList.add('hidden');$('#messageInput').focus()});
 $('#emojiToggle').onclick=()=>$('#emojiPicker').classList.toggle('hidden');
 $('#recordButton').onclick=async()=>{
  const b=$('#recordButton');
  if(recorder?.state==='recording'){recorder.stop();b.classList.remove('recording');b.textContent='🎙';return}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){status('تسجيل الصوت غير مدعوم في هذا المتصفح.');return}
  try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});recordChunks=[];recorder=new MediaRecorder(stream);recorder.ondataavailable=e=>{if(e.data.size)recordChunks.push(e.data)};recorder.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());const audioType=(recorder.mimeType||'audio/webm').split(';')[0];const blob=new Blob(recordChunks,{type:audioType});const ext=audioType==='audio/mp4'?'m4a':audioType==='audio/ogg'?'ogg':audioType==='audio/webm'?'webm':audioType==='audio/aac'?'aac':'wav';const file=new File([blob],'voice-message.'+ext,{type:audioType});await sendMessage('',file)};recorder.start();b.classList.add('recording');b.textContent='■';status('جارٍ تسجيل الرسالة الصوتية... اضغط ■ للإيقاف والإرسال.')}catch(e){status('لم نتمكن من استخدام الميكروفون: '+e.message)}
 };
 $('#chatSignOut').onclick=async()=>{if(confirm('هل تريد تسجيل الخروج؟')){await db.auth.signOut();location.href='index.html'}};
}
async function init(){
 if(!db){location.href='index.html';return}
 const {data,error}=await db.auth.getUser();if(error||!data.user){location.href='index.html';return}me=data.user;const {data:mp}=await db.from('profiles').select('id,username,display_name,avatar_url,verified,gender').eq('id',me.id).maybeSingle();meProfile=mp||{id:me.id,username:'أنت'};if(mp)allProfiles.set(me.id,mp);setup();
 await loadConversations();
 const username=new URLSearchParams(location.search).get('username')?.trim().replace(/^@/,'');
 if(username){const {data:p}=await db.from('profiles').select('id,username,display_name,avatar_url,verified,gender').ilike('username',username).maybeSingle();if(p)await openConversation(p.id,p);else status('لم نعثر على هذا المستخدم.')}
}
init();
})();