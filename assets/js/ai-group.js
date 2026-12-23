(()=>{
const $=s=>document.querySelector(s),cfg=window.LUVORA_CONFIG||{},params=new URLSearchParams(location.search),groupId=params.get('groupId');
const db=window.supabase?.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
let me=null,group=null,members=[],channel=null,profiles=new Map(),busy=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const avatar=p=>p?.avatar_url||'assets/avatar-default-male.svg',label=p=>p?.display_name||p?.username||'عضو Luvora';
function status(s){$('#groupStatus').textContent=s||''}
async function init(){
 if(!db||!groupId){location.href='inbox.html';return}
 const {data:session}=await db.auth.getSession();me=session.session?.user;if(!me){location.href='index.html';return}
 const {data:admin}=await db.from('public_profiles').select('is_admin').eq('id',me.id).maybeSingle();
 if(!admin?.is_admin){location.href='inbox.html';return}
 const {data:g,error}=await db.from('luvora_ai_groups').select('id,name,owner_id').eq('id',groupId).eq('owner_id',me.id).maybeSingle();
 if(error||!g){status('المجموعة غير موجودة أو لا تملك صلاحية الوصول إليها.');$('#groupMessages').innerHTML='';return}
 group=g;$('#groupTitle').textContent=g.name;await loadMembers();await loadMessages();
 channel=db.channel('luvora-ai-group-'+groupId).on('postgres_changes',{event:'*',schema:'public',table:'luvora_ai_group_messages',filter:'group_id=eq.'+groupId},loadMessages).subscribe();
 $('#groupComposer').addEventListener('submit',sendMessage);
}
async function loadMembers(){
 const {data,error}=await db.from('luvora_ai_group_members').select('user_id,member_type').eq('group_id',groupId).order('added_at');
 if(error){status('تعذر تحميل أعضاء المجموعة.');return}
 members=data||[];const ids=members.map(m=>m.user_id);
 const {data:rows}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',ids);
 (rows||[]).forEach(p=>profiles.set(p.id,p));
 $('#groupMembersLabel').textContent=members.length+' أعضاء';
 $('#groupMemberList').innerHTML=members.map(m=>{const p=profiles.get(m.user_id)||{};return '<span class="ai-group-member" title="'+esc(label(p))+'"><img src="'+esc(avatar(p))+'" alt=""><small>'+esc(label(p))+'</small></span>'}).join('');
}
async function loadMessages(){
 const {data,error}=await db.from('luvora_ai_group_messages').select('id,sender_id,body,created_at').eq('group_id',groupId).order('created_at',{ascending:true}).limit(200);
 if(error){status('تعذر تحميل الرسائل: '+error.message);return}
 const root=$('#groupMessages'),rows=data||[];
 if(!rows.length){root.innerHTML='<div class="ai-group-empty"><span>✦</span><strong>بدأت غرفة النقاش!</strong><small>أرسل أول رسالة إلى حسابات AI المضافة. هذه المرحلة تتيح لك إنشاء الغرفة وتجميع الحسابات.</small></div>';return}
 root.innerHTML=rows.map(m=>{const p=profiles.get(m.sender_id)||{},mine=m.sender_id===me.id;return '<article class="ai-group-message '+(mine?'mine':'')+'"><div class="ai-group-message-meta"><strong>'+esc(mine?'أنت':label(p))+'</strong><time>'+esc(new Date(m.created_at).toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'}))+'</time></div><p>'+esc(m.body)+'</p></article>'}).join('');
 root.scrollTop=root.scrollHeight;
}
async function sendMessage(e){
 e.preventDefault();if(busy)return;const body=$('#groupMessageInput').value.trim();if(!body)return;
 busy=true;$('#groupComposer button').disabled=true;
 const {data:inserted,error}=await db.from('luvora_ai_group_messages').insert({group_id:groupId,sender_id:me.id,body}).select('id').single();
 if(error){status('تعذر إرسال الرسالة: '+error.message)}
 else{$('#groupMessageInput').value='';status('وصلت الرسالة إلى المجموعة، والبوتات تجهّز ردودها...');await loadMessages();
  const {data:reply,error:replyError}=await db.functions.invoke('luvora-ai-group',{body:{action:'reply_group',group_id:groupId,message_id:inserted.id}});
  if(replyError||reply?.error)status('تم إرسال رسالتك، لكن تعذر رد البوتات: '+(reply?.error||replyError?.message||'خطأ غير معروف'));
  else status(reply?.replies?('ردّ '+reply.replies+' من حسابات AI.'):'لم يصدر رد؛ تحقق من أن حسابات AI نشطة ومضافة للمجموعة.');
  await loadMembers();await loadMessages();
 }
 busy=false;$('#groupComposer button').disabled=false;
}
init();
})();