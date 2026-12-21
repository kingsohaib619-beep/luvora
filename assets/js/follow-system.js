(()=>{
 const $=s=>document.querySelector(s);
 const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const msg=s=>{const el=$('#followStatus');if(el)el.textContent=s};
 const avatar=p=>window.LuvoraUserAvatar?.markup(p,p.avatar_url?'<img class="follow-avatar" src="'+esc(p.avatar_url)+'" alt="">':'<span class="follow-avatar follow-avatar-fallback">♡</span>','follow-user-avatar-button')||(p.avatar_url?'<img class="follow-avatar" src="'+esc(p.avatar_url)+'" alt="">':'<span class="follow-avatar follow-avatar-fallback">♡</span>');
 function ensureDialog(){let d=$('#followDialog');if(d)return d;d=document.createElement('dialog');d.id='followDialog';d.className='follow-dialog';d.innerHTML='<div class="follow-dialog-head"><h3 id="followDialogTitle">المتابعون</h3><button type="button" class="ghost" id="closeFollowDialog" aria-label="إغلاق">✕</button></div><div id="followDialogBody" class="follow-dialog-body"></div>';document.body.appendChild(d);$('#closeFollowDialog').onclick=()=>d.close();return d}
 async function showList(db,username,kind){const d=ensureDialog();$('#followDialogTitle').textContent=(kind==='followers'?'المتابعون':'يتابع')+' · @'+username;$('#followDialogBody').innerHTML='<p class="muted">جارٍ التحميل...</p>';d.showModal();const {data,error}=await db.rpc('get_follow_list',{target_username:username,list_kind:kind});if(error){$('#followDialogBody').textContent=error.message;return}const rows=Array.isArray(data)?data:[];const ids=rows.map(p=>p.id||p.user_id).filter(Boolean);let badgePeople=new Map();if(ids.length){const {data:profiles}=await db.from('public_profiles').select('id,username,display_name,verified,is_admin').in('id',ids);badgePeople=new Map((profiles||[]).map(p=>[p.id,p]))}$('#followDialogBody').innerHTML=rows.length?rows.map(p=>'<a class="follow-user-row" href="profile.html?username='+encodeURIComponent(p.username)+'">'+(window.LuvoraUserAvatar?.markup({...p,...(badgePeople.get(p.id||p.user_id)||{}),id:p.id||p.user_id},avatar(p),'follow-user-avatar-button')||avatar(p))+'<span><b>'+(window.LuvoraBadges?window.LuvoraBadges.name(p.display_name||p.username,badgePeople.get(p.id||p.user_id)||p):esc(p.display_name||p.username))+'</b><small>@'+esc(p.username)+'</small></span>'+'</a>').join(''):'<p class="muted">لا توجد حسابات هنا بعد.</p>'}
 async function initPublic(db,username){const {data:s,error}=await db.rpc('get_follow_overview',{target_username:username});if(error||!s){msg('تعذر تحميل بيانات المتابعة.');return}$('#publicFollowersCount').textContent=s.followers_count;$('#publicFollowingCount').textContent=s.following_count;$('#publicFollowStats').classList.remove('hidden');const btn=$('#publicFollowButton');if(s.is_following){btn.textContent='تتابعه ✓';btn.classList.add('is-following')}else if(s.request_status==='pending'){btn.textContent='تم إرسال الطلب';btn.classList.add('is-following')}else btn.textContent='متابعة';if(s.follows_you)$('#publicFollowsYou').classList.remove('hidden');btn.classList.remove('hidden');if(s.is_private&&!s.is_following&&!s.is_self){$('#publicPrivateHint').classList.remove('hidden');$('#publicBio').classList.add('hidden');$('#publicCoverImage').classList.add('hidden');$('#publicMusicPlayer').classList.add('hidden')}
  if(s.is_self){btn.classList.add('hidden');const messageButton=$('#publicMessageButton');if(messageButton)messageButton.classList.add('hidden');}$('#publicFollowersStat').onclick=()=>showList(db,username,'followers');$('#publicFollowingStat').onclick=()=>showList(db,username,'following');btn.onclick=async()=>{btn.disabled=true;try{if(s.is_following||s.request_status==='pending'){if(!confirm(s.request_status==='pending'?'هل تريد إلغاء طلب المتابعة؟':'هل تريد إلغاء متابعة هذا المستخدم؟'))return;const {error:e}=await db.rpc('unfollow_user',{target_username:username});if(e)throw e}else{const {data,error:e}=await db.rpc('follow_user',{target_username:username});if(e)throw e;if(data?.status==='pending')msg('تم إرسال طلب المتابعة.')}await initPublic(db,username)}catch(e){msg(e.message||'تعذر تنفيذ العملية.')}finally{btn.disabled=false}}}
 async function initOwn(db,username){
  const {data:s,error}=await db.rpc('get_follow_overview',{target_username:username});
  if(error||!s)return;
  // Own-profile counters must be selected inside #profileCard only.
  // The public profile has its own independent #publicFollowStats elements.
  const stats=document.querySelector('#profileCard #myFollowStats');
  const followers=document.querySelector('#profileCard #myFollowersCount');
  const following=document.querySelector('#profileCard #myFollowingCount');
  const followersButton=document.querySelector('#profileCard #myFollowersStat');
  const followingButton=document.querySelector('#profileCard #myFollowingStat');
  if(!stats||!followers||!following)return;
  followers.textContent=Number(s.followers_count)||0;
  following.textContent=Number(s.following_count)||0;
  stats.classList.remove('hidden');
  if(followersButton)followersButton.onclick=()=>showList(db,username,'followers');
  if(followingButton)followingButton.onclick=()=>showList(db,username,'following');
 }
 window.LuvoraFollow={initPublic,initOwn};
})();