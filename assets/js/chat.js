(()=>{
const $=s=>document.querySelector(s),cfg=window.LUVORA_CONFIG||{};
const db=cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
let me=null,meProfile=null,active=null,activeProfile=null,replyTo=null,recorder=null,recordChunks=[],channel=null,allProfiles=new Map(),busy=false,refreshTimer=null,renderVersion=0;const signedUrlCache=new Map();
let typingTimer=null, typingStopTimer=null, typingActive=false, otherOnline=false, lastSeenValue=null, aiTyping=false;
let pendingAttachment=null,pendingAttachmentUrl=null;
const reactionChoices=['❤️','😂','😔','🤨','😍','😡'];
const extraReactionChoices=['👍','👎','🥰','😘','😭','😢','😆','🤣','😊','😉','😎','🤔','🙄','😮','😱','🥳','👏','🙏','💯','🔥','✨','💔','🤍','💜','💖','🫶','🌹','🎉'];
let reactionPressTimer=null;
function presenceLabel(){const el=$('#activeStatusText'),wrap=$('#activeStatus');if(!el||!activeProfile)return;el.textContent=aiTyping?'يكتب الآن':(otherOnline?'متصل الآن':(lastSeenValue?'آخر ظهور '+new Date(lastSeenValue).toLocaleString('ar',{dateStyle:'short',timeStyle:'short'}):'غير متصل'));el.classList.toggle('ai-typing',aiTyping);wrap?.classList.toggle('is-online',aiTyping||otherOnline)}
function setAiTyping(value){aiTyping=!!value;if(aiTyping)otherOnline=true;else{otherOnline=!!lastSeenValue&&Date.now()-new Date(lastSeenValue).getTime()<5*60*1000}presenceLabel()}
async function updateLastSeen(){if(db&&me)await db.from('luvora_user_presence').upsert({user_id:me.id,last_seen_at:new Date().toISOString()},{onConflict:'user_id'})}
function startPresence(){updateLastSeen();setInterval(()=>{updateLastSeen();if(active)loadLastSeen()},30000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){updateLastSeen();if(active)loadLastSeen()}})}
async function loadLastSeen(){if(!active)return;const {data}=await db.from('luvora_user_presence').select('last_seen_at').eq('user_id',active).maybeSingle();lastSeenValue=data?.last_seen_at||null;otherOnline=!!lastSeenValue&&Date.now()-new Date(lastSeenValue).getTime()<5*60*1000;presenceLabel()}
function sendTyping(typing){if(channel)channel.send({type:'broadcast',event:'typing',payload:{user_id:me.id,typing}})}
async function loadReactions(rows){const ids=rows.map(m=>m.id);if(!ids.length)return new Map();const {data}=await db.from('luvora_message_reactions').select('message_id,user_id,emoji').in('message_id',ids);const map=new Map();(data||[]).forEach(r=>{if(!map.has(r.message_id))map.set(r.message_id,[]);map.get(r.message_id).push(r)});return map}
async function toggleReaction(messageId,emoji){const {data}=await db.from('luvora_message_reactions').select('id').eq('message_id',messageId).eq('user_id',me.id).eq('emoji',emoji).maybeSingle();const result=data?await db.from('luvora_message_reactions').delete().eq('id',data.id):await db.from('luvora_message_reactions').insert({message_id:messageId,user_id:me.id,emoji});if(result.error)status('تعذر حفظ التفاعل: '+result.error.message);else await loadMessages()}

const STICKER_PREFIX='[luvora-sticker:';
let stickerSearchTimer=null,stickerRequest=0;
function stickerBody(url){return STICKER_PREFIX+encodeURIComponent(url)+']'}
function stickerUrl(body){
 if(typeof body!=='string'||!body.startsWith(STICKER_PREFIX)||!body.endsWith(']'))return null;
 try{const url=new URL(decodeURIComponent(body.slice(STICKER_PREFIX.length,-1)));return url.protocol==='https:'&&/(^|\.)giphy\.com$/i.test(url.hostname)?url.href:null}catch(_){return null}
}
async function sendSticker(url){
 if(!active){status('افتح محادثة أولاً لإرسال الملصق.');return}
 if(busy){status('انتظر حتى يكتمل إرسال الرسالة الحالية.');return}
 const body=stickerBody(url);if(!stickerUrl(body)){status('رابط الملصق غير صالح. اختر ملصقاً آخر.');return}
 const sent=await sendMessage(body);
 if(sent){$('#stickerPicker').classList.add('hidden');$('#emojiToggle').setAttribute('aria-expanded','false')}
}
async function loadOnlineStickers(query=''){
 const grid=$('#stickerGrid'),request=++stickerRequest;
 if(!grid)return;grid.innerHTML='<div class="sticker-loading">جارٍ تحميل الملصقات...</div>';
 try{
  const response=await fetch('/api/giphy'+(query?'?q='+encodeURIComponent(query):''),{headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('تعذر الاتصال بمصدر الملصقات');
  const result=await response.json();if(request!==stickerRequest)return;
  const items=Array.isArray(result.data)?result.data:[];
  if(!items.length){grid.innerHTML='<div class="sticker-loading">لا توجد ملصقات. جرّب كلمة أخرى.</div>';return}
  grid.innerHTML=items.map(item=>'<button type="button" class="sticker-choice" data-sticker-url="'+esc(item.url)+'" aria-label="'+esc(item.title||'ملصق')+'"><img src="'+esc(item.preview||item.url)+'" alt="" loading="lazy"><small>'+esc(item.title||'ملصق')+'</small></button>').join('');
  grid.querySelectorAll('[data-sticker-url]').forEach(button=>button.onclick=()=>sendSticker(button.dataset.stickerUrl));
 }catch(error){if(request===stickerRequest)grid.innerHTML='<div class="sticker-loading">'+esc(error.message||'تعذر تحميل الملصقات')+'</div>'}
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status=s=>$('#chatStatus').textContent=s||'';
const avatar=p=>p?.avatar_url||'assets/avatar-default-male.svg';
const label=p=>p?.display_name||p?.username||'عضو Luvora';
async function profileById(id){
 if(allProfiles.has(id))return allProfiles.get(id);
 const {data}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').eq('id',id).maybeSingle();
 if(data)allProfiles.set(id,data);return data;
}
async function loadConversations(){
 const {data,error}=await db.rpc('get_my_conversations');
 if(error){$('#conversationList').innerHTML='<p class="chat-muted">تعذر تحميل المحادثات. تأكد من تشغيل تحديث قاعدة البيانات.</p>';return}
 const conversations=Array.isArray(data)?data:[];$('#conversationList').innerHTML='';
 if(!conversations.length){$('#conversationList').innerHTML='<p class="chat-muted">لا توجد محادثات بعد. ابحث عن مستخدم لبدء محادثة.</p>';return}
 const ids=conversations.map(x=>x.user_id),missing=ids.filter(id=>!allProfiles.has(id));
 if(missing.length){const {data:profiles}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').in('id',missing);(profiles||[]).forEach(p=>allProfiles.set(p.id,p))}
 for(const conversation of conversations){const id=conversation.user_id,m=conversation.message,p=allProfiles.get(id);if(!p||!m)continue;const button=document.createElement('button');button.className='conversation-item'+(active===id?' active':'');const preview=m.deleted_at?'تم حذف الرسالة':m.body|| (m.media_type?.startsWith('audio')?'🎙 رسالة صوتية':m.media_type?.startsWith('image')?'📷 صورة':m.media_type?.startsWith('video')?'🎬 فيديو':'📎 ملف');button.innerHTML=(window.LuvoraUserAvatar?.markup(p,'<img src="'+esc(avatar(p))+'" alt="">','conversation-avatar')||'<img src="'+esc(avatar(p))+'" alt="">')+'<span class="conversation-meta"><strong>'+esc(label(p))+'</strong><small>'+esc(preview)+'</small></span>'+(Number(conversation.unread_count)>0?'<span class="unread-count">•</span>':'');const conversationName=button.querySelector('.conversation-meta strong');if(conversationName)conversationName.innerHTML=window.LuvoraBadges?window.LuvoraBadges.name(label(p),p):esc(label(p));button.onclick=()=>openConversation(id,p);$('#conversationList').append(button)}
}
async function searchPeople(q){
 const box=$('#peopleResults');if(q.trim().length<2){box.classList.add('hidden');box.innerHTML='';return}
 const term=q.trim().replace(/[(),]/g,' ').replace(/\\/g,'\\\\').replace(/%/g,'\\%').replace(/_/g,'\\_').replace(/\s+/g,' ').trim();
 const {data,error}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').or('username.ilike.%'+term+'%,display_name.ilike.%'+term+'%').neq('id',me.id).limit(12);
 if(error){box.innerHTML='<p class="chat-muted">تعذر البحث.</p>';box.classList.remove('hidden');return}
 box.innerHTML='';for(const p of data||[]){allProfiles.set(p.id,p);const b=document.createElement('button');b.className='person-result';b.innerHTML=(window.LuvoraUserAvatar?.markup(p,'<img src="'+esc(avatar(p))+'" alt="">','person-result-avatar')||'<img src="'+esc(avatar(p))+'" alt="">')+'<span>'+(window.LuvoraBadges?window.LuvoraBadges.name(label(p),p):esc(label(p)))+' · @'+esc(p.username||'')+'</span><b>مراسلة</b>';b.onclick=()=>{openConversation(p.id,p);box.classList.add('hidden');$('#peopleSearch').value=''};box.append(b)}
 if(!data?.length)box.innerHTML='<p class="chat-muted">لم نعثر على مستخدم.</p>';box.classList.remove('hidden');
}
async function openConversation(id,p){
 document.body.classList.add('chat-open');
 const changed=active!==id;active=id;if(changed){renderVersion++;messageRows=[];messageHasMore=false;$('#messageList').scrollTop=0;$('#messageList').dataset.hasRendered=''}activeProfile=p||await profileById(id);if(!activeProfile)return;
 $('#chatEmpty').classList.add('hidden');$('#chatConversation').classList.remove('hidden');
 $('#activeAvatar').src=avatar(activeProfile);$('#activeAvatar').dataset.luvoraUserId=activeProfile.id;$('#activeName').innerHTML=window.LuvoraBadges?window.LuvoraBadges.name(label(activeProfile),activeProfile):esc(label(activeProfile));$('#activeUsername').textContent='@'+(activeProfile.username||'');const activeVerified=$('#activeVerified');if(activeVerified)activeVerified.classList.add('hidden');
 $('#activeProfileLink').href='profile.html?username='+encodeURIComponent(activeProfile.username||'');
 const topProfile=$('#topActiveProfile');if(topProfile){topProfile.href='profile.html?username='+encodeURIComponent(activeProfile.username||'');$('#topActiveAvatar').src=avatar(activeProfile);$('#topActiveAvatar').dataset.luvoraUserId=activeProfile.id;$('#topActiveName').innerHTML=window.LuvoraBadges?window.LuvoraBadges.name(label(activeProfile),activeProfile):esc(label(activeProfile));$('#topActiveVerified').classList.add('hidden');}
 await loadMessages();await db.rpc('luvora_mark_messages_read',{p_other_user:id});await loadConversations();await loadLastSeen();
 if(channel)await db.removeChannel(channel);
 channel=db.channel('luvora-chat-'+me.id+'-'+id).on('broadcast',{event:'typing'},payload=>{if(payload.payload?.user_id===active){if(payload.payload?.typing){status('يكتب الآن...');clearTimeout(typingTimer);typingTimer=setTimeout(()=>status(''),1800)}else{clearTimeout(typingTimer);status('')}}}).on('postgres_changes',{event:'*',schema:'public',table:'luvora_message_reactions'},()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(loadMessages,180)}).on('postgres_changes',{event:'*',schema:'public',table:'direct_messages'},payload=>{
  const row=payload.new||payload.old;if(!row||!active||(row.sender_id!==me.id&&row.sender_id!==active)||(row.recipient_id!==me.id&&row.recipient_id!==active))return;
  if(payload.eventType==='INSERT'&&row.sender_id===me.id)return;
  clearTimeout(refreshTimer);refreshTimer=setTimeout(async()=>{await loadMessages();await loadConversations();if(row.sender_id===active)await db.rpc('luvora_mark_messages_read',{p_other_user:active})},220);
 }).subscribe();
}
function formatAudioTime(seconds){if(!Number.isFinite(seconds)||seconds<0)return'0:00';const s=Math.floor(seconds);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function voiceWaveBars(seed){let value=0;for(let i=0;i<String(seed).length;i++)value=(value*31+String(seed).charCodeAt(i))>>>0;return Array.from({length:38},(_,i)=>{value=(value*1664525+1013904223)>>>0;const wave=9+((value>>>16)%22)+Math.round(Math.sin(i*.48)*4);return'<i style="--bar-height:'+Math.max(5,Math.min(32,wave))+'px"></i>'}).join('')}
function isVideoMessage(m){const ext=(m.media_name||m.media_path||'').split('.').pop().toLowerCase();return (m.media_type||'').toLowerCase().startsWith('video/')||['mp4','mov','qt','m4v','webm','mkv','avi','3gp','3g2','mpeg','mpg','ogv','ogg','ts','mts','m2ts','wmv','flv','asf','dv','vob'].includes(ext)}
async function signedMedia(path){const cached=signedUrlCache.get(path);if(cached&&cached.until>Date.now())return cached.url;const {data,error}=await db.storage.from('luvora-chat-media').createSignedUrl(path,3600);if(error)return '';signedUrlCache.set(path,{url:data.signedUrl,until:Date.now()+3300000});return data.signedUrl}
let messageRows=[],messageHasMore=false,loadingOlder=false;
async function loadMessages(){
 if(!active)return;
 const {data,error}=await db.from('direct_messages').select('*')
  .or('and(sender_id.eq.'+me.id+',recipient_id.eq.'+active+'),and(sender_id.eq.'+active+',recipient_id.eq.'+me.id+')')
  .order('created_at',{ascending:false}).limit(100);
 if(error){status('تعذر تحميل الرسائل: '+error.message);return}
 messageHasMore=(data||[]).length===100;
 messageRows=(data||[]).reverse();
 await renderMessageRows(messageRows,{scrollToBottom:true});
}
async function loadOlderMessages(){
 if(!active||loadingOlder||!messageHasMore||!messageRows.length)return;
 loadingOlder=true;
 const oldest=messageRows[0].created_at;
 try{
  const {data,error}=await db.from('direct_messages').select('*')
   .or('and(sender_id.eq.'+me.id+',recipient_id.eq.'+active+'),and(sender_id.eq.'+active+',recipient_id.eq.'+me.id+')')
   .lt('created_at',oldest).order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  const older=(data||[]).reverse();
  messageHasMore=(data||[]).length===100;
  if(older.length){messageRows=[...older,...messageRows];await renderMessageRows(messageRows,{preserveScroll:true})}
 }catch(error){status('تعذر تحميل الرسائل الأقدم: '+error.message)}
 finally{loadingOlder=false}
}
async function renderMessageRows(rows,{preserveScroll=false,scrollToBottom=false}={}){
 if(!active)return;
 const version=++renderVersion;
 const list=$('#messageList'),oldHeight=list.scrollHeight,oldTop=list.scrollTop,wasNearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<100;
 const byId=new Map(rows.map(x=>[x.id,x]));
 const reactions=await loadReactions(rows);
 const mediaRows=rows.filter(m=>m.media_path&&!m.deleted_at);
 const mediaUrls=await Promise.all(mediaRows.map(m=>signedMedia(m.media_path)));
 if(version!==renderVersion)return;
 const urls=new Map(mediaRows.map((m,i)=>[m.id,mediaUrls[i]]));
 const myProfile=meProfile||{id:me.id,avatar_url:'',username:'أنت'};
 const otherProfile=activeProfile||await profileById(active);
 const fragment=document.createDocumentFragment();
 let previousDay='';
 for(const m of rows){
  const messageDate=new Date(m.created_at),dayKey=[messageDate.getFullYear(),String(messageDate.getMonth()+1).padStart(2,'0'),String(messageDate.getDate()).padStart(2,'0')].join('-');
  if(dayKey!==previousDay){
   const dayChip=document.createElement('div');dayChip.className='chat-day-divider';
   const today=new Date(),yesterday=new Date();yesterday.setDate(today.getDate()-1);
   const keyOf=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const labelText=dayKey===keyOf(today)?'اليوم':dayKey===keyOf(yesterday)?'أمس':messageDate.toLocaleDateString('ar',{day:'numeric',month:'long',year:'numeric'});
   dayChip.textContent=labelText;fragment.append(dayChip);previousDay=dayKey;
  }
  const mine=m.sender_id===me.id,sender=mine?myProfile:otherProfile,row=document.createElement('div');
  row.className='message-row'+(mine?' mine':' received');row.dataset.side=mine?'sent':'received';
  const profileHref=mine?'profile.html':'profile.html?username='+encodeURIComponent(sender.username||'');
  const avatarHtml=(window.LuvoraUserAvatar?.markup(sender,'<img class="message-avatar" src="'+esc(avatar(sender))+'" alt="" loading="lazy">','message-avatar-link')||'<a class="message-avatar-link" href="'+esc(profileHref)+'"><img class="message-avatar" src="'+esc(avatar(sender))+'" alt="" loading="lazy"></a>');
  const sticker=stickerUrl(m.body);let content=m.deleted_at?'<i>تم حذف هذه الرسالة</i>':(sticker?'<img class="sent-sticker-image" src="'+esc(sticker)+'" alt="ملصق" loading="lazy">':esc(m.body||''));
  if(m.reply_to_id){const parent=byId.get(m.reply_to_id);if(parent)content='<div class="reply-quote">'+esc(parent.body||'مرفق')+'</div>'+content}
  const url=urls.get(m.id);
  if(url){if(m.media_type?.startsWith('image/'))content+='<img class="chat-viewable-image" data-viewer-image="1" data-message-id="'+m.id+'" src="'+esc(url)+'" alt="صورة مرسلة" loading="lazy" tabindex="0" role="button" aria-label="عرض الصورة بملء الشاشة">';else if(m.media_type?.startsWith('audio/'))content+='<div class="chat-voice-message" data-voice-message><button class="voice-play-button" type="button" data-voice-play aria-label="تشغيل الرسالة الصوتية">▶</button><div class="voice-track"><div class="voice-wave-bars" data-voice-bars>'+voiceWaveBars(m.id)+'</div><div class="voice-track-meta"><span data-voice-current>0:00</span><span data-voice-duration>0:00</span></div></div><button class="voice-speed-button" type="button" data-voice-speed aria-label="سرعة التشغيل">1×</button><audio class="voice-audio-source" preload="metadata" playsinline src="'+esc(url)+'"></audio></div>';else if(isVideoMessage(m))content+='<div class="chat-video-card" data-video-card data-video-src="'+esc(url)+'" data-video-name="'+esc(m.media_name||'فيديو من المحادثة')+'"><video class="chat-inline-video" playsinline muted preload="metadata" src="'+esc(url)+'" aria-label="معاينة فيديو مرسل"></video><button class="chat-video-open" type="button" aria-label="تشغيل الفيديو بملء الشاشة"><span>▶</span></button><span class="chat-video-badge">VIDEO</span></div>';else content+='<a class="message-file" href="'+esc(url)+'" target="_blank" rel="noopener">📎 '+esc(m.media_name||'فتح الملف')+'</a>'}
  const reactionList=reactions.get(m.id)||[];const reactionCounts=new Map();reactionList.forEach(r=>reactionCounts.set(r.emoji,(reactionCounts.get(r.emoji)||0)+1));const reactionHtml=[...reactionCounts].map(([e,n])=>'<button class="reaction-chip" data-react="'+esc(e)+'" data-message="'+m.id+'" aria-label="تفاعل '+esc(e)+'">'+esc(e)+' <span>'+n+'</span></button>').join('');
  const time=new Date(m.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  const deliveryMark=mine?'<span class="message-delivery '+(m.read_at?'is-read':'is-sent')+'" aria-label="'+(m.read_at?'تمت قراءة الرسالة':'تم إرسال الرسالة')+'">'+(m.read_at?'✓✓':'✓')+'</span>':'';
  row.innerHTML=(mine?'':'<div class="message-avatar-wrap">'+avatarHtml+'</div>')+'<div class="message-content-wrap message-stack"><div class="message-bubble" data-message-bubble="'+m.id+'">'+content+'</div><div class="message-meta"><div class="message-time">'+time+'</div>'+deliveryMark+'<div class="message-actions"><button data-reply="'+m.id+'">رد</button>'+(mine&&!m.deleted_at?'<button data-delete="'+m.id+'">حذف</button>':'')+'</div></div></div>';
  if(reactionHtml){const reactionsEl=document.createElement('div');reactionsEl.className='message-reactions';reactionsEl.innerHTML=reactionHtml;row.querySelector('.message-content-wrap').append(reactionsEl)}fragment.append(row);
 }
 list.replaceChildren(fragment);
 if(preserveScroll)list.scrollTop=oldTop+(list.scrollHeight-oldHeight);else if(scrollToBottom||wasNearBottom||!list.dataset.hasRendered)list.scrollTop=list.scrollHeight;
 list.dataset.hasRendered='1';
 list.querySelectorAll('[data-reply]').forEach(b=>b.onclick=()=>{const m=byId.get(b.dataset.reply);replyTo=m;$('#replyText').textContent='رد على: '+(m.body||'مرفق');$('#replyBar').classList.remove('hidden');$('#messageInput').focus()});
 list.querySelectorAll('.message-bubble[data-message-bubble]').forEach(b=>{
  const openPicker=()=>{
   list.querySelectorAll('.reaction-picker').forEach(p=>p.remove());
   const picker=document.createElement('div');picker.className='reaction-picker';picker.dataset.forMessage=b.dataset.messageBubble;
   picker.innerHTML=reactionChoices.map(e=>'<button type="button" class="reaction-option" data-choice="'+e+'" aria-label="'+e+'">'+e+'</button>').join('')+'<button type="button" class="reaction-more" aria-label="إيموجيات أخرى">＋</button><div class="reaction-extra hidden">'+extraReactionChoices.map(e=>'<button type="button" class="reaction-option" data-choice="'+e+'">'+e+'</button>').join('')+'</div>';
   b.closest('.message-content-wrap').insertBefore(picker,b);
   picker.querySelectorAll('[data-choice]').forEach(option=>option.onclick=async()=>{picker.remove();await toggleReaction(b.dataset.messageBubble,option.dataset.choice)});
   picker.querySelector('.reaction-more').onclick=()=>{picker.querySelector('.reaction-extra').classList.toggle('hidden');picker.classList.toggle('expanded')};
  };
  const start=()=>{clearTimeout(reactionPressTimer);reactionPressTimer=setTimeout(openPicker,430)};
  const cancel=()=>clearTimeout(reactionPressTimer);
  b.addEventListener('pointerdown',start);['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,cancel));
  b.addEventListener('contextmenu',e=>{e.preventDefault();cancel();openPicker()});
 });
 list.querySelectorAll('[data-react]').forEach(b=>b.onclick=()=>toggleReaction(b.dataset.message,b.dataset.react));
 list.querySelectorAll('[data-voice-message]').forEach(card=>{
  const audio=card.querySelector('.voice-audio-source'),play=card.querySelector('[data-voice-play]'),speed=card.querySelector('[data-voice-speed]'),bars=card.querySelectorAll('[data-voice-bars] i'),current=card.querySelector('[data-voice-current]'),duration=card.querySelector('[data-voice-duration]');
  const paint=()=>{const ratio=audio.duration?audio.currentTime/audio.duration:0;bars.forEach((bar,i)=>bar.classList.toggle('played',i<ratio*bars.length));current.textContent=formatAudioTime(audio.currentTime)};
  audio.addEventListener('loadedmetadata',()=>{duration.textContent=formatAudioTime(audio.duration)});
  audio.addEventListener('timeupdate',paint);
  audio.addEventListener('ended',()=>{play.textContent='▶';play.setAttribute('aria-label','إعادة تشغيل الرسالة الصوتية');audio.currentTime=0;paint()});
  audio.addEventListener('play',()=>{play.textContent='Ⅱ';play.setAttribute('aria-label','إيقاف الرسالة الصوتية مؤقتاً')});
  audio.addEventListener('pause',()=>{play.textContent='▶';play.setAttribute('aria-label','تشغيل الرسالة الصوتية')});
  play.onclick=async()=>{if(audio.paused){list.querySelectorAll('.voice-audio-source').forEach(other=>{if(other!==audio){other.pause();other.currentTime=0}});try{await audio.play()}catch(_){status('تعذر تشغيل الرسالة الصوتية. حاول مجدداً.')}}else audio.pause()};
  let speeds=[1,1.25,1.5,2],speedIndex=0;
  speed.onclick=()=>{speedIndex=(speedIndex+1)%speeds.length;audio.playbackRate=speeds[speedIndex];speed.textContent=speeds[speedIndex]+'×'};
  paint();
 });
 list.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('هل تريد حذف هذه الرسالة؟'))return;const {error}=await db.rpc('luvora_delete_message',{p_message_id:b.dataset.delete});if(error)status(error.message);else{signedUrlCache.clear();await loadMessages()}});
}
function clearPendingAttachment(){
 if(pendingAttachmentUrl){URL.revokeObjectURL(pendingAttachmentUrl);pendingAttachmentUrl=null}
 pendingAttachment=null;
 const preview=$('#attachmentPreview');if(preview){preview.classList.add('hidden');preview.innerHTML=''}
}
function setPendingAttachment(file){
 if(!file)return;
 if(file.size>50*1024*1024){status('الحد الأقصى للمرفق 50 ميغابايت.');return}
 clearPendingAttachment();pendingAttachment=file;
 const preview=$('#attachmentPreview');if(!preview)return;
 pendingAttachmentUrl=URL.createObjectURL(file);
 const isImage=file.type.startsWith('image/'),isVideo=file.type.startsWith('video/')||/\\.(mp4|mov|qt|m4v|webm|mkv|avi|3gp|3g2|mpeg|mpg|ogv|ogg|ts|mts|m2ts|wmv|flv|asf|dv|vob)$/i.test(file.name),isAudio=file.type.startsWith('audio/');
 const visual=isImage?'<img class="attachment-preview-thumb" src="'+esc(pendingAttachmentUrl)+'" alt="معاينة الصورة">':isVideo?'<video class="attachment-preview-thumb" src="'+esc(pendingAttachmentUrl)+'" muted playsinline preload="metadata"></video>':isAudio?'<span class="attachment-preview-icon">♫</span>':'<span class="attachment-preview-icon">📄</span>';
 const size=file.size<1024*1024?(file.size/1024).toFixed(0)+' KB':(file.size/1024/1024).toFixed(1)+' MB';
 preview.innerHTML='<div class="attachment-preview-media">'+visual+'</div><div class="attachment-preview-info"><strong>'+esc(file.name||'مرفق')+'</strong><small>'+esc(size)+' · '+esc(file.type||'ملف')+'</small></div><button class="attachment-preview-cancel" type="button" aria-label="إلغاء المرفق">×</button><button class="attachment-preview-send" type="button">إرسال</button>';
 preview.classList.remove('hidden');
 preview.querySelector('.attachment-preview-cancel').onclick=clearPendingAttachment;
 preview.querySelector('.attachment-preview-send').onclick=()=>sendMessage($('#messageInput').value,pendingAttachment);
}
async function sendMessage(body,file=null){
 if(!active||busy)return;body=body.trim();if(!body&&!file)return;
 busy=true;$('#sendButton').disabled=true;$('#attachmentPreview')?.querySelectorAll('button').forEach(button=>button.disabled=true);status('جارٍ الإرسال...');
 try{
  let media_path=null,media_type=null,media_name=null;
  if(file){
   if(file.size>50*1024*1024)throw Error('الحد الأقصى للمرفق 50 ميغابايت.');
   const rawType=(file.type||'').split(';')[0].trim().toLowerCase();
   const ext=(file.name.split('.').pop()||'').toLowerCase().replace(/[^a-z0-9]/g,'');
   const videoExtMime={'mp4':'video/mp4','mov':'video/quicktime','qt':'video/quicktime','m4v':'video/x-m4v','webm':'video/webm','mkv':'video/x-matroska','avi':'video/x-msvideo','3gp':'video/3gpp','3g2':'video/3gpp2','mpeg':'video/mpeg','mpg':'video/mpeg','ogv':'video/ogg','ogg':'video/ogg','ts':'video/mp2t','mts':'video/mp2t','m2ts':'video/mp2t','wmv':'video/x-ms-wmv','flv':'video/x-flv','asf':'video/x-ms-asf','dv':'video/x-dv','vob':'video/mpeg'};
   const isVideo=rawType.startsWith('video/')||!!videoExtMime[ext];
   const allowedNonVideo=/^(image\/(jpeg|png|webp|gif)|audio\/(webm|ogg|mpeg|mp4|aac|wav|x-wav)|application\/pdf|text\/plain)$/;
   if(!isVideo&&!allowedNonVideo.test(rawType))throw Error('نوع الملف غير مدعوم.');
   const uploadFile=!isVideo&&rawType.startsWith('image/')?await window.LuvoraImageOptimizer.compress(file,{maxBytes:2*1024*1024,maxDimension:2560}):file;
   media_type=isVideo?(rawType.startsWith('video/')?rawType:videoExtMime[ext]):(uploadFile.type||rawType);
   media_name=uploadFile.name;
   const extMap={'audio/mp4':'m4a','audio/aac':'aac','audio/ogg':'ogg','audio/webm':'webm','audio/mpeg':'mp3','audio/wav':'wav','audio/x-wav':'wav','video/mp4':'mp4','video/quicktime':'mov','video/x-m4v':'m4v','video/webm':'webm','video/x-matroska':'mkv','video/x-msvideo':'avi','video/3gpp':'3gp','video/3gpp2':'3g2','video/mpeg':'mpg','video/ogg':'ogv','video/mp2t':'ts','video/x-ms-wmv':'wmv','video/x-flv':'flv'};
   const fileExt=(uploadFile.name.split('.').pop()||'').toLowerCase().replace(/[^a-z0-9]/g,'')||extMap[media_type]||(media_type.startsWith('video/')?'video':'bin');
   media_path=me.id+'/'+active+'/'+crypto.randomUUID()+'.'+fileExt;
   const {error}=await db.storage.from('luvora-chat-media').upload(media_path,uploadFile,{contentType:media_type,cacheControl:'3600',upsert:false});if(error)throw error;
  }
  const payload={sender_id:me.id,recipient_id:active,body:body||null,media_path,media_type,media_name,reply_to_id:replyTo?.id||null};
  const {data:sentMessage,error}=await db.from('direct_messages').insert(payload).select('id').single();if(error)throw error;
  $('#messageInput').value='';typingActive=false;sendTyping(false);$('#messageInput').style.height='44px';replyTo=null;$('#replyBar').classList.add('hidden');if(file&&file===pendingAttachment)clearPendingAttachment();await loadMessages();await loadConversations();status('');
  // Ask the AI reply function to handle the message; regular human recipients are ignored server-side.
  if(sentMessage?.id){
   const conversationId=active;
   const statusText=$('#activeStatusText');
   if(active===conversationId)setAiTyping(true);
   (async()=>{
    try{
     const {data:replyResult,error:replyError}=await db.functions.invoke('luvora-ai-chat-reply',{body:{message_id:sentMessage.id}});
     if(active===conversationId){
      setAiTyping(false);
      if(replyError||replyResult?.error)status('وصلت رسالتك، لكن تعذر على البوت الرد: '+(replyResult?.error||replyError?.message||'خطأ غير معروف'));
      else status('');
      await loadMessages();await loadConversations();await loadLastSeen();
     }
    }catch(replyFailure){
     if(active===conversationId){setAiTyping(false);status('وصلت رسالتك، لكن تعذر على البوت الرد حالياً. '+(replyFailure?.message||''));await loadLastSeen()}
    }
   })();
  }
  return true;
 }catch(e){status('تعذر الإرسال: '+(e.message||'حدث خطأ'));return false}finally{busy=false;$('#sendButton').disabled=false;$('#attachmentPreview')?.querySelectorAll('button').forEach(button=>button.disabled=false)}
}

let voiceStream=null,voiceAudioContext=null,voiceAnalyser=null,voiceFrame=0,voiceTimer=null,voiceStartedAt=0,voiceBlob=null,voiceFile=null,discardVoice=false,voiceDragX=null;
function voiceTime(ms){const total=Math.floor(ms/1000);return Math.floor(total/60)+':'+String(total%60).padStart(2,'0')}
function stopVoiceVisuals(){if(voiceFrame)cancelAnimationFrame(voiceFrame);voiceFrame=0;if(voiceTimer)clearInterval(voiceTimer);voiceTimer=null;if(voiceAudioContext){voiceAudioContext.close().catch(()=>{});voiceAudioContext=null}voiceAnalyser=null}
function releaseVoiceStream(){if(voiceStream){voiceStream.getTracks().forEach(t=>t.stop());voiceStream=null}}
function resetVoiceUI(keepDiscard=false){stopVoiceVisuals();releaseVoiceStream();const preview=$('#voicePreviewAudio');if(preview){if(preview.src.startsWith('blob:'))URL.revokeObjectURL(preview.src);preview.removeAttribute('src');preview.load()}recorder=null;recordChunks=[];voiceBlob=null;voiceFile=null;if(!keepDiscard)discardVoice=false;voiceDragX=null;const panel=$('#voiceRecordingBar');if(panel)panel.classList.add('hidden');const composer=$('.composer');composer?.classList.remove('voice-recording-active','voice-cancel-near');const button=$('#recordButton');if(button){button.classList.remove('recording');button.textContent='🎙';button.disabled=false}status('')}
function setVoiceBars(){const bars=$('#voiceWaveform');if(!bars)return;bars.innerHTML=Array.from({length:38},()=>'<i></i>').join('')}
function animateVoiceWave(){if(!voiceAnalyser)return;const values=new Uint8Array(voiceAnalyser.frequencyBinCount);const samples=new Uint8Array(voiceAnalyser.fftSize);const bars=$('#voiceWaveform i');let smoothLevel=0;const draw=()=>{if(!voiceAnalyser||!bars.length)return;voiceAnalyser.getByteFrequencyData(values);voiceAnalyser.getByteTimeDomainData(samples);let sum=0,peak=0;for(let i=0;i<samples.length;i++){const x=(samples[i]-128)/128;const a=Math.abs(x);sum+=x*x;if(a>peak)peak=a}const rms=Math.sqrt(sum/samples.length);const measured=Math.max(rms,peak*.48);const target=Math.max(0,Math.min(1,(measured-.006)*22));smoothLevel=smoothLevel+(target>smoothLevel?.48:.20)*(target-smoothLevel);bars.forEach((bar,i)=>{const start=Math.floor(i/bars.length*values.length);const end=Math.max(start+1,Math.floor((i+1)/bars.length*values.length));let energy=0;for(let k=start;k<end;k++)energy+=values[k]||0;const band=energy/Math.max(1,end-start)/255;const shape=.58+band*1.25;const height=3+Math.round(smoothLevel*shape*35);bar.style.height=Math.min(38,height)+'px';bar.style.opacity=String(.42+smoothLevel*.58)});voiceFrame=requestAnimationFrame(draw)};draw()}
function updateVoiceTimer(){const el=$('#voiceTimer');if(el)el.textContent=voiceTime(Date.now()-voiceStartedAt)}
function trashIcon(){return '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6.5h17M9 6.5V4h6v2.5m-9 0 1 14h10l1-14M10 10v7m4-7v7"/></svg>'}
function haptic(){try{if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function')navigator.vibrate(10)}catch(_){}}
function showVoicePanel(){const panel=$('#voiceRecordingBar');panel.classList.remove('hidden');$('.composer').classList.add('voice-recording-active');setVoiceBars();panel.classList.remove('is-preview','cancel-near');panel.style.transform='';panel.style.opacity='';$('#voiceCancelButton').innerHTML=trashIcon();$('#voiceCancelButton').setAttribute('aria-label','حذف التسجيل');$('#voiceStopButton').classList.remove('hidden');$('#voiceSendButton').classList.add('hidden');$('#voicePreviewAudio').classList.add('hidden');$('#voiceSwipeHint').innerHTML='اسحب لليسار للإلغاء <span class="voice-swipe-arrow" aria-hidden="true">←</span>';$('#voiceTimer').textContent='0:00'}
function cancelVoiceRecording(){const recording=recorder&&recorder.state!=='inactive';if(recording){haptic();discardVoice=true;try{recorder.stop()}catch(e){}resetVoiceUI(true)}else resetVoiceUI()}
async function startVoiceRecording(){
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){status('تسجيل الصوت غير مدعوم في هذا المتصفح.');return}
 try{
  voiceStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  recordChunks=[];voiceBlob=null;voiceFile=null;discardVoice=false;voiceStartedAt=Date.now();showVoicePanel();
  const mime=['audio/mp4;codecs=mp4a.40.2','audio/webm;codecs=opus','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported?.(t));
  recorder=new MediaRecorder(voiceStream,mime?{mimeType:mime}:undefined);
  recorder.ondataavailable=e=>{if(e.data?.size)recordChunks.push(e.data)};
  recorder.onerror=e=>{status('حدث خطأ أثناء التسجيل.');cancelVoiceRecording()};
  recorder.onstop=()=>{
   stopVoiceVisuals();releaseVoiceStream();
   if(discardVoice){recordChunks=[];discardVoice=false;return}
   const type=(recorder?.mimeType||recordChunks[0]?.type||'audio/webm').split(';')[0];
   voiceBlob=new Blob(recordChunks,{type});const ext=type==='audio/mp4'?'m4a':type==='audio/ogg'?'ogg':type==='audio/aac'?'aac':'webm';
   voiceFile=new File([voiceBlob],'luvora-voice.'+ext,{type});
   const audio=$('#voicePreviewAudio');audio.src=URL.createObjectURL(voiceBlob);audio.classList.remove('hidden');
   $('#voiceRecordingBar').classList.add('is-preview');$('#voiceStopButton').classList.add('hidden');$('#voiceSendButton').classList.remove('hidden');$('#voiceSwipeHint').textContent='استمع إلى التسجيل قبل إرساله';$('#voiceCancelButton').innerHTML=trashIcon();$('#voiceCancelButton').setAttribute('aria-label','حذف التسجيل');
   const send=$('#voiceSendButton');send.disabled=!voiceBlob.size;
  };
  recorder.start(200);haptic();
  const button=$('#recordButton');button.classList.add('recording');button.textContent='●';
  voiceTimer=setInterval(updateVoiceTimer,250);
  try{voiceAudioContext=new (window.AudioContext||window.webkitAudioContext)();await voiceAudioContext.resume();voiceAnalyser=voiceAudioContext.createAnalyser();voiceAnalyser.fftSize=512;voiceAnalyser.smoothingTimeConstant=.35;const micSource=voiceAudioContext.createMediaStreamSource(voiceStream);const silentOutput=voiceAudioContext.createGain();silentOutput.gain.value=0;micSource.connect(voiceAnalyser);voiceAnalyser.connect(silentOutput);silentOutput.connect(voiceAudioContext.destination);animateVoiceWave()}catch(e){console.warn('Luvora voice visualizer unavailable:',e)}
  status('');
 }catch(e){releaseVoiceStream();resetVoiceUI();status('لم نتمكن من استخدام الميكروفون: '+(e.message||'تحقق من إذن الميكروفون'))}
}
function stopVoiceRecording(){if(recorder&&recorder.state==='recording'){recorder.stop();$('#recordButton').classList.remove('recording');$('#recordButton').textContent='🎙';updateVoiceTimer()}}
function initVoiceRecorder(){
 const composer=$('.composer');if(!composer||$('#voiceRecordingBar'))return;
 composer.insertAdjacentHTML('afterbegin','<div id="voiceRecordingBar" class="voice-recording-bar hidden" dir="rtl"><div class="voice-cancel-group"><button id="voiceCancelButton" class="voice-cancel-button" type="button" aria-label="حذف التسجيل">'+trashIcon()+'</button><span class="voice-cancel-label">إلغاء</span></div><div class="voice-live-area"><div class="voice-live-meta"><span class="voice-live-dot"></span><strong id="voiceTimer">0:00</strong><span id="voiceSwipeHint">اسحب لليسار للإلغاء <span class="voice-swipe-arrow" aria-hidden="true">←</span></span></div><div id="voiceWaveform" class="voice-waveform" aria-label="موجات صوتية مباشرة"></div><audio id="voicePreviewAudio" class="voice-preview-audio hidden" controls playsinline></audio></div><button id="voiceStopButton" class="voice-stop-button" type="button" aria-label="إيقاف التسجيل"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/></svg></button><button id="voiceSendButton" class="voice-send-button hidden" type="button" aria-label="إرسال الرسالة الصوتية"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg></button></div>');
 $('#voiceCancelButton').onclick=()=>cancelVoiceRecording();
 $('#voiceStopButton').onclick=()=>stopVoiceRecording();
 $('#voiceSendButton').onclick=async()=>{if(!voiceFile||!voiceBlob?.size)return;const b=$('#voiceSendButton');b.disabled=true;const ok=await sendMessage('',voiceFile);if(ok){const audio=$('#voicePreviewAudio');if(audio.src.startsWith('blob:'))URL.revokeObjectURL(audio.src);resetVoiceUI()}else b.disabled=false};
 const panel=$('#voiceRecordingBar');
 panel.addEventListener('pointerdown',e=>{if(e.target.closest('button,audio'))return;voiceDragX=e.clientX;panel.setPointerCapture?.(e.pointerId)});
 panel.addEventListener('pointermove',e=>{if(voiceDragX===null||!recorder||recorder.state!=='recording')return;const dx=Math.min(0,e.clientX-voiceDragX);const near=dx < -42;panel.classList.toggle('cancel-near',near);$('.composer').classList.toggle('voice-cancel-near',near);panel.style.transform='translate3d('+Math.max(-46,dx*.38)+'px,0,0)';panel.style.opacity=String(Math.max(.58,1-Math.abs(dx)/360));$('#voiceSwipeHint').innerHTML=near?'اترك للإلغاء <span class="voice-swipe-arrow" aria-hidden="true">←</span>':'اسحب لليسار للإلغاء <span class="voice-swipe-arrow" aria-hidden="true">←</span>'});
 const finish=e=>{if(voiceDragX===null)return;const cancel=recorder?.state==='recording'&&e.clientX-voiceDragX < -90;voiceDragX=null;panel.style.transform='';panel.style.opacity='';panel.classList.remove('cancel-near');$('.composer').classList.remove('voice-cancel-near');if(cancel)cancelVoiceRecording();else $('#voiceSwipeHint').innerHTML=recorder?.state==='recording'?'اسحب لليسار للإلغاء <span class="voice-swipe-arrow" aria-hidden="true">←</span>':'استمع إلى التسجيل قبل إرساله'};
 panel.addEventListener('pointerup',finish);panel.addEventListener('pointercancel',()=>{voiceDragX=null;panel.style.transform='';panel.style.opacity='';panel.classList.remove('cancel-near');$('.composer').classList.remove('voice-cancel-near')});
}

function initMediaViewer(){
 if($('#chatMediaViewer'))return;
 document.body.insertAdjacentHTML('beforeend',`<div id="chatMediaViewer" class="chat-media-viewer hidden" role="dialog" aria-modal="true" aria-label="عارض الصور" dir="ltr"><button class="media-viewer-close" type="button" aria-label="إغلاق">×</button><button class="media-viewer-nav media-viewer-prev" type="button" aria-label="الصورة السابقة">‹</button><figure class="media-viewer-stage"><img id="mediaViewerImage" alt="صورة من المحادثة"><figcaption id="mediaViewerCounter"></figcaption></figure><button class="media-viewer-nav media-viewer-next" type="button" aria-label="الصورة التالية">›</button><a id="mediaViewerDownload" class="media-viewer-download" download aria-label="تنزيل الصورة" title="تنزيل الصورة">↓</a></div>`);
 const viewer=$('#chatMediaViewer'),image=$('#mediaViewerImage');
 let items=[],index=0,lastFocus=null;
 const paint=()=>{const item=items[index];if(!item)return;image.src=item.src;image.alt=item.alt||'صورة من المحادثة';$('#mediaViewerCounter').textContent=(index+1)+' / '+items.length;$('#mediaViewerDownload').href=item.src;$('#mediaViewerDownload').download='luvora-image-'+(index+1)+'.jpg';viewer.querySelector('.media-viewer-prev').disabled=items.length<2;viewer.querySelector('.media-viewer-next').disabled=items.length<2};
 const close=()=>{viewer.classList.add('hidden');document.body.classList.remove('media-viewer-open');image.removeAttribute('src');if(lastFocus?.isConnected)lastFocus.focus()};
 const open=(target)=>{items=[...$('#messageList').querySelectorAll('[data-viewer-image]')].map(el=>({src:el.currentSrc||el.src,alt:el.alt}));index=items.findIndex(x=>x.src===target.currentSrc||x.src===target.src);if(index<0)return;lastFocus=target;paint();viewer.classList.remove('hidden');document.body.classList.add('media-viewer-open');viewer.querySelector('.media-viewer-close').focus()};
 viewer.querySelector('.media-viewer-close').onclick=close;
 viewer.querySelector('.media-viewer-prev').onclick=()=>{index=(index-1+items.length)%items.length;paint()};
 viewer.querySelector('.media-viewer-next').onclick=()=>{index=(index+1)%items.length;paint()};
 viewer.addEventListener('click',e=>{if(e.target===viewer)close()});
 document.addEventListener('keydown',e=>{if(viewer.classList.contains('hidden'))return;if(e.key==='Escape')close();if(e.key==='ArrowLeft'){index=(index+1)%items.length;paint()}if(e.key==='ArrowRight'){index=(index-1+items.length)%items.length;paint()}});
 $('#messageList').addEventListener('click',e=>{const target=e.target.closest('[data-viewer-image]');if(target)open(target)});
 $('#messageList').addEventListener('keydown',e=>{const target=e.target.closest('[data-viewer-image]');if(target&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(target)}});
}
function initVideoViewer(){
 if($('#chatVideoViewer'))return;
 document.body.insertAdjacentHTML('beforeend',`<div id="chatVideoViewer" class="chat-video-viewer hidden" role="dialog" aria-modal="true" aria-label="مشغل الفيديو" dir="ltr"><button class="video-viewer-close" type="button" aria-label="إغلاق الفيديو">×</button><div class="video-viewer-stage"><video id="videoViewerPlayer" controls playsinline preload="metadata"></video><div id="videoViewerName" class="video-viewer-name"></div></div><button class="video-viewer-fullscreen" type="button" aria-label="عرض ملء الشاشة">⛶</button></div>`);
 const viewer=$('#chatVideoViewer'),player=$('#videoViewerPlayer'),closeButton=viewer.querySelector('.video-viewer-close');
 let lastFocus=null;
 const close=()=>{try{player.pause()}catch(_){};player.removeAttribute('src');player.load();viewer.classList.add('hidden');document.body.classList.remove('media-viewer-open');if(lastFocus?.isConnected)lastFocus.focus()};
 const open=async card=>{
  const src=card.dataset.videoSrc;if(!src)return;
  lastFocus=card.querySelector('.chat-video-open')||card;
  $('#videoViewerName').textContent=card.dataset.videoName||'فيديو من المحادثة';
  player.src=src;player.load();viewer.classList.remove('hidden');document.body.classList.add('media-viewer-open');closeButton.focus();
  try{await player.play()}catch(_){/* The native controls remain available if autoplay is blocked. */}
 };
 closeButton.onclick=close;
 viewer.addEventListener('click',e=>{if(e.target===viewer)close()});
 viewer.querySelector('.video-viewer-fullscreen').onclick=()=>{
  try{
   if(player.webkitEnterFullscreen){player.webkitEnterFullscreen();return}
   if(player.requestFullscreen){const result=player.requestFullscreen();if(result?.catch)result.catch(()=>{})}
  }catch(_){}
 };
 document.addEventListener('keydown',e=>{if(viewer.classList.contains('hidden'))return;if(e.key==='Escape'){if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});else close()}});
 $('#messageList').addEventListener('click',e=>{const button=e.target.closest('.chat-video-open');if(button){const card=button.closest('[data-video-card]');if(card)open(card)}});
}
function setup(){
 if(!$('#attachmentPreview'))$('.composer').insertAdjacentHTML('beforebegin','<div id="attachmentPreview" class="attachment-preview hidden" aria-live="polite"></div>');
 initMediaViewer();
 initVideoViewer();
 initVoiceRecorder();
 $('#chatBackButton').onclick=()=>{location.href='inbox.html'};
 $('#sendButton').onclick=()=>sendMessage($('#messageInput').value,pendingAttachment);
 $('#messageInput').addEventListener('input',e=>{if(!typingActive){typingActive=true;sendTyping(true)}clearTimeout(typingStopTimer);typingStopTimer=setTimeout(()=>{typingActive=false;sendTyping(false)},1400);e.target.style.height='44px';e.target.style.height=Math.min(e.target.scrollHeight,120)+'px'});
 $('#messageInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage($('#messageInput').value,pendingAttachment)}});
 $('#attachmentInput').onchange=e=>{const f=e.target.files?.[0];if(f)setPendingAttachment(f);e.target.value=''};
 $('#cameraInput').onchange=e=>{const f=e.target.files?.[0];if(f)setPendingAttachment(f);e.target.value=''};
 $('#peopleSearch').oninput=e=>searchPeople(e.target.value);
 $('#messageList').addEventListener('scroll',()=>{if($('#messageList').scrollTop<70)loadOlderMessages()});
 $('#cancelReply').onclick=()=>{replyTo=null;$('#replyBar').classList.add('hidden')};
 $('#stickerPicker').innerHTML='<div class="sticker-picker-head"><strong>ملصقات GIPHY</strong><span>ابحث واختر ملصقاً لإرساله</span></div><label class="sticker-search"><span>⌕</span><input id="stickerSearchInput" type="search" placeholder="ابحث عن ملصق..." autocomplete="off"></label><div id="stickerGrid" class="sticker-grid"><div class="sticker-loading">جارٍ تحميل الملصقات...</div></div><div class="sticker-attribution">Powered by GIPHY</div>';
 const stickerPanel=$('#stickerPicker'),stickerGrip=$('.sticker-picker-head');
  // Keep the floating picker outside the composer so ancestor clipping/stacking cannot hide it.
  if(stickerPanel.parentElement!==document.body)document.body.appendChild(stickerPanel);
 const stickerPositionKey='luvora-sticker-picker-position-v1';
 const clampSticker=(v,min,max)=>Math.min(Math.max(v,min),max);
 const applyStickerPosition=(left,top)=>{const maxLeft=Math.max(8,innerWidth-stickerPanel.offsetWidth-8),maxTop=Math.max(8,innerHeight-stickerPanel.offsetHeight-8);left=clampSticker(left,8,maxLeft);top=clampSticker(top,8,maxTop);stickerPanel.style.left=left+'px';stickerPanel.style.top=top+'px';stickerPanel.style.right='auto';stickerPanel.style.bottom='auto';return{left,top}};
 let savedStickerPos=null;try{savedStickerPos=JSON.parse(localStorage.getItem(stickerPositionKey)||'null')}catch{}
  let stickerPositionRestored=false;
 let stickerDrag=null;
 stickerGrip.style.cursor='grab';stickerGrip.style.touchAction='none';
 stickerGrip.addEventListener('pointerdown',e=>{if(e.button!==undefined&&e.button!==0)return;e.preventDefault();const rect=stickerPanel.getBoundingClientRect();stickerDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};stickerGrip.setPointerCapture?.(e.pointerId);stickerGrip.style.cursor='grabbing'});
 stickerGrip.addEventListener('pointermove',e=>{if(!stickerDrag||e.pointerId!==stickerDrag.id)return;const dx=e.clientX-stickerDrag.x,dy=e.clientY-stickerDrag.y;if(Math.abs(dx)+Math.abs(dy)>3)stickerDrag.moved=true;if(stickerDrag.moved)applyStickerPosition(stickerDrag.left+dx,stickerDrag.top+dy)});
 const finishStickerDrag=e=>{if(!stickerDrag||e.pointerId!==stickerDrag.id)return;if(stickerDrag.moved){const rect=stickerPanel.getBoundingClientRect(),pos=applyStickerPosition(rect.left,rect.top);try{localStorage.setItem(stickerPositionKey,JSON.stringify(pos))}catch{}}stickerDrag=null;stickerGrip.style.cursor='grab'};
 stickerGrip.addEventListener('pointerup',finishStickerDrag);stickerGrip.addEventListener('pointercancel',finishStickerDrag);
 window.addEventListener('resize',()=>{if(stickerPanel.style.left&&stickerPanel.style.top){const rect=stickerPanel.getBoundingClientRect();applyStickerPosition(rect.left,rect.top)}});
 $('#stickerSearchInput').addEventListener('input',e=>{clearTimeout(stickerSearchTimer);stickerSearchTimer=setTimeout(()=>loadOnlineStickers(e.target.value.trim()),350)});
  $('#emojiToggle').onclick=()=>{const panel=$('#stickerPicker');const opening=panel.classList.contains('hidden');panel.classList.toggle('hidden');$('#emojiToggle').setAttribute('aria-expanded',String(opening));if(opening){requestAnimationFrame(()=>{if(!stickerPositionRestored&&savedStickerPos&&Number.isFinite(savedStickerPos.left)&&Number.isFinite(savedStickerPos.top)){applyStickerPosition(savedStickerPos.left,savedStickerPos.top);stickerPositionRestored=true}else if(!stickerPositionRestored){panel.style.left='';panel.style.right='14px';panel.style.top='';panel.style.bottom='calc(92px + env(safe-area-inset-bottom))';stickerPositionRestored=true}});if(!$('#stickerGrid').dataset.loaded){$('#stickerGrid').dataset.loaded='1';loadOnlineStickers()}}};
 $('#recordButton').onclick=()=>{if(recorder?.state==='recording')stopVoiceRecording();else if(voiceFile)return;else startVoiceRecording()};
}
async function init(){
 if(!db){location.href='index.html';return}
 const {data,error}=await db.auth.getUser();if(error||!data.user){location.href='index.html';return}me=data.user;const {data:mp}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').eq('id',me.id).maybeSingle();meProfile=mp||{id:me.id,username:'أنت'};if(mp)allProfiles.set(me.id,mp);setup();startPresence();
 // Resolve a profile deep-link before loading the inbox so the visitor lands in the
 // requested conversation immediately instead of seeing the empty-state screen.
 const params=new URLSearchParams(location.search);const targetId=params.get('userId');const username=params.get('username')?.trim().replace(/^@/,'');
 if(targetId){const p=await profileById(targetId);if(p){await openConversation(targetId,p);await loadConversations()}else{status('لم نعثر على هذا المستخدم.');await loadConversations()}return}
 if(username){const {data:p,error:profileError}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').eq('username',username.toLowerCase()).maybeSingle();if(profileError)status('تعذر فتح المحادثة: '+profileError.message);else if(p){await openConversation(p.id,p);await loadConversations()}else{status('لم نعثر على هذا المستخدم.');await loadConversations()}return}
 await loadConversations();
}
init();
})();