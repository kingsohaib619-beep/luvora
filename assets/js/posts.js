(()=> {
 const $=s=>document.querySelector(s), cfg=window.LUVORA_CONFIG||{};
 const ready=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
 const db=ready?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icon={posts:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="10" y="3" width="5" height="5" rx="1"/><rect x="17" y="3" width="4" height="5" rx="1"/><rect x="3" y="10" width="5" height="5" rx="1"/><rect x="10" y="10" width="5" height="5" rx="1"/><rect x="17" y="10" width="4" height="5" rx="1"/><rect x="3" y="17" width="5" height="4" rx="1"/><rect x="10" y="17" width="5" height="4" rx="1"/><rect x="17" y="17" width="4" height="4" rx="1"/></svg>',reels:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="m10 8 6 4-6 4z"/></svg>',reposts:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/></svg>'};
 const state={user:null,username:null,own:false,tab:'posts'};
 let viewerPollChannel=null;
 function mediaMarkup(p){if(p.poll)return '<div class="luv-post-poll-tile"><span>▤</span><b>استطلاع رأي</b><small>'+esc(p.poll.question)+'</small></div>';if(!p.media_url)return '<div class="luv-post-text">'+esc(p.content)+'</div>';return p.media_type==='video'?'<video src="'+esc(p.media_url)+'" muted playsinline preload="metadata"></video><span class="luv-video-mark">▶</span>':'<img src="'+esc(p.media_url)+'" loading="lazy" alt="">'}
 function card(p){const repost=p.post_type==='repost';const item=repost?{id:p.original_id,post_type:p.original_type,content:p.original_content,media_url:p.media_url,media_type:p.media_type,author_username:p.original_username,author_name:p.original_name,author_avatar:p.original_avatar}:p;return '<article class="luv-post-tile" data-post-id="'+esc(item.id)+'">'+(repost?'<span class="luv-repost-tag">↻ أعاد النشر</span>':'')+mediaMarkup(item)+'</article>'}
 function renderTabs(){const host=$('#luvPostsTabs');if(!host)return;host.innerHTML=['posts','reels','reposts'].map(k=>'<button type="button" class="luv-post-tab '+(state.tab===k?'active':'')+'" data-tab="'+k+'" aria-label="'+({posts:'المنشورات',reels:'الريلز',reposts:'إعادة النشر'}[k])+'">'+icon[k]+'</button>').join('');host.querySelectorAll('button').forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;renderTabs();loadPosts()})}
 async function loadPosts(){const grid=$('#luvPostsGrid'),empty=$('#luvPostsEmpty');if(!grid)return;grid.innerHTML='<p class="luv-post-loading">جارٍ تحميل المحتوى...</p>';empty?.classList.add('hidden');const {data,error}=await db.rpc('get_profile_posts',{target_username:state.username,tab_name:state.tab});if(error){grid.innerHTML='<p class="luv-post-loading">تعذر تحميل المنشورات.</p>';return}const rows=Array.isArray(data)?data:[];if(rows.length){const ids=rows.filter(x=>x.post_type!=='repost').map(x=>x.id);if(ids.length){const {data:polls}=await db.from('post_polls').select('id,post_id,question,options').in('post_id',ids);const byPost=new Map((polls||[]).map(x=>[x.post_id,x]));rows.forEach(x=>{if(x.post_type!=='repost')x.poll=byPost.get(x.id)||null})}}grid.innerHTML=rows.map(card).join('');if(!rows.length){grid.innerHTML='';empty?.classList.remove('hidden')}grid.querySelectorAll('.luv-post-tile').forEach(el=>el.onclick=()=>openPost(rows.find(p=>String(p.id)===el.dataset.postId)))}
 async function openPost(p){
 if(!p)return;
 const dlg=$('#luvPostViewer'),body=$('#luvPostViewerBody'),postId=p.post_type==='repost'?p.original_id:p.id;
 const original=p.post_type==='repost'?{...p,content:p.original_content,media_url:p.media_url,media_type:p.media_type,author_name:p.original_name,author_username:p.original_username,author_avatar:p.original_avatar,created_at:p.created_at}:p;
 const [{data:post},{count:likeCount},{data:myLike},{data:reactions},{data:comments}]=await Promise.all([
  db.from('posts').select('author_id,created_at').eq('id',postId).maybeSingle(),
  db.from('post_likes').select('id',{count:'exact',head:true}).eq('post_id',postId),
  state.user?db.from('post_likes').select('id').eq('post_id',postId).eq('user_id',state.user.id).maybeSingle():Promise.resolve({data:null}),
  db.from('post_reactions').select('emoji,user_id').eq('post_id',postId),
  db.from('post_comments').select('id,user_id,parent_id,body,created_at').eq('post_id',postId).order('created_at',{ascending:true}).limit(80)
 ]);
 const rows=comments||[];
 const {data:poll}=await db.from('post_polls').select('id,question,options').eq('post_id',postId).maybeSingle();
 const {data:pollVotes}=poll?await db.from('post_poll_votes').select('user_id,option_index').eq('poll_id',poll.id):{data:[]};
 const pollRows=Array.isArray(poll?.options)?poll.options:[];
 const pollCounts=pollRows.map((_,i)=>(pollVotes||[]).filter(v=>Number(v.option_index)===i).length);
 const pollTotal=pollCounts.reduce((a,b)=>a+b,0);
 const myPollVote=(pollVotes||[]).find(v=>v.user_id===state.user?.id)?.option_index;
 const pollMarkup=poll?'<section class="luv-poll-card" data-viewer-poll="'+esc(poll.id)+'"><div class="luv-poll-heading"><span>▤</span><b>استطلاع رأي</b></div><h3>'+esc(poll.question)+'</h3><div class="luv-poll-options">'+pollRows.map((option,i)=>{const count=pollCounts[i]||0,pct=pollTotal?Math.round(count/pollTotal*100):0,selected=Number(myPollVote)===i;return '<button type="button" class="luv-poll-option '+(selected?'selected':'')+'" data-viewer-poll-vote="'+i+'" '+(!state.user||post?.author_id===state.user.id?'disabled':'')+'><span class="luv-poll-option-label">'+esc(option)+'</span><span class="luv-poll-option-bar"><i style="width:'+pct+'%"></i></span><span class="luv-poll-option-meta">'+pct+'% · '+count+'</span>'+(selected?'<span class="luv-poll-check">✓</span>':'')+'</button>'}).join('')+'</div><footer>'+pollTotal+' صوت · '+(myPollVote!==undefined?'صوّتت بالفعل':'اختر إجابتك')+'</footer></section>':'';

 const {data:commentReactions}=rows.length
  ?await db.from('post_comment_reactions').select('id,comment_id,user_id,reaction_type').in('comment_id',rows.map(x=>x.id))
  :{data:[]};
 const ids=[...new Set([post?.author_id,...rows.map(x=>x.user_id)].filter(Boolean))];
 const people=new Map();
 if(ids.length){const {data}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',ids);(data||[]).forEach(x=>people.set(x.id,x))}
 const owner=people.get(post?.author_id)||{};
 const publicPeople=new Map();
 if(ids.length){const {data}=await db.from('public_profiles').select('id,verified,is_admin').in('id',ids);(data||[]).forEach(x=>publicPeople.set(x.id,x))}
 const authorPublic=publicPeople.get(post?.author_id)||{};
 const authorName=owner.display_name||owner.username||original.author_name||original.author_username||'عضو Luvora';
 const authorAvatar=owner.avatar_url||original.author_avatar||'';
 const renderVerifiedBadge=user=>{
   if(!user)return '';
   const isAdmin=user.role==='admin'||user.isAdmin===true||user.is_admin===true;
   const isVerified=user.isVerified===true||user.verified===true;
   if(isAdmin)return '<span class="luv-verified-badge luv-verified-admin" title="المدير" aria-label="المدير"><svg viewBox="0 0 20 20" aria-hidden="true"><defs><linearGradient id="luvGoldBadge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd54f"/><stop offset="1" stop-color="#d4a017"/></linearGradient></defs><circle cx="10" cy="10" r="9" fill="url(#luvGoldBadge)"/><path d="m5.6 10.2 2.8 2.7 6-6" fill="none" stroke="#382300" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
   if(isVerified)return '<span class="luv-verified-badge luv-verified-user" title="حساب موثق" aria-label="حساب موثق"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#3b82f6"/><path d="m5.6 10.2 2.8 2.7 6-6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
   return '';
 };
 const relativeTime=value=>{if(!value)return 'منشور';const seconds=Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/1000));if(seconds<60)return 'الآن';if(seconds<3600)return 'قبل '+Math.floor(seconds/60)+' د';if(seconds<86400)return 'قبل '+Math.floor(seconds/3600)+' س';if(seconds<30*86400)return 'قبل '+Math.floor(seconds/86400)+' ي';return new Intl.DateTimeFormat('ar',{day:'numeric',month:'short'}).format(new Date(value))};
 const avatar=(url,name)=>url?'<img src="'+esc(url)+'" alt="" loading="lazy" data-luvora-image-fallback="next"><span class="luv-avatar-fallback" hidden>'+esc((name||'م').trim().charAt(0)||'م')+'</span>':'<span class="luv-avatar-fallback">'+esc((name||'م').trim().charAt(0)||'م')+'</span>';
 const reactionCounts={};(reactions||[]).forEach(x=>reactionCounts[x.emoji]=(reactionCounts[x.emoji]||0)+1);
 const mine=new Set((reactions||[]).filter(x=>x.user_id===state.user?.id).map(x=>x.emoji));
 const canEngage=!!state.user&&post?.author_id!==state.user.id;
 const canDeletePost=!!state.user&&post?.author_id===state.user.id;
 const commentChildren=new Map();
 rows.forEach(x=>{const key=x.parent_id||'__root__';if(!commentChildren.has(key))commentChildren.set(key,[]);commentChildren.get(key).push(x)});
 const getCommentReactionState=id=>{
  const items=(commentReactions||[]).filter(x=>x.comment_id===id);
  return {like:items.filter(x=>x.reaction_type==='like').length,dislike:items.filter(x=>x.reaction_type==='dislike').length,mine:items.find(x=>x.user_id===state.user?.id)?.reaction_type||null};
 };
 const renderCommentNode=(x,depth=0)=>{
  const person=people.get(x.user_id)||{},name=person.display_name||person.username||'مستخدم';
  const canDelete=!!state.user&&(x.user_id===state.user.id||canDeletePost);
  const children=commentChildren.get(x.id)||[],reaction=getCommentReactionState(x.id),indent=Math.min(depth,4)*16;
  const verified=renderVerifiedBadge({...person,verified:publicPeople.get(x.user_id)?.verified===true||person.verified===true,isVerified:publicPeople.get(x.user_id)?.verified===true||person.verified===true,is_admin:person.is_admin===true});
  return '<div class="luv-comment-thread" data-comment-thread="'+esc(x.id)+'" style="--luv-comment-depth:'+depth+';--luv-comment-indent:'+indent+'px">'+
   '<article class="luv-comment-card" data-comment-id="'+esc(x.id)+'"><div class="luv-comment-avatar">'+avatar(person.avatar_url,name)+'</div><div class="luv-comment-content">'+
   '<div class="luv-comment-meta"><b>'+esc(name)+'</b>'+verified+(x.user_id===post?.author_id?'<span class="luv-comment-author-label">صاحب المنشور</span>':'')+'<time>'+esc(relativeTime(x.created_at))+'</time>'+(canDelete?'<button type="button" class="luv-comment-delete" data-delete-comment="'+esc(x.id)+'" aria-label="حذف التعليق" title="حذف التعليق">⋯</button>':'')+'</div>'+
   '<p dir="auto">'+esc(x.body)+'</p>'+
   '<div class="luv-comment-actions" dir="rtl">'+
    '<button type="button" class="luv-comment-action '+(reaction.mine==='like'?'active':'')+'" data-comment-reaction="like" data-comment-id="'+esc(x.id)+'" aria-pressed="'+(reaction.mine==='like')+'" aria-label="إعجاب"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 2 2 4l-1 4h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></svg><span>'+reaction.like+'</span></button>'+
    '<button type="button" class="luv-comment-action '+(reaction.mine==='dislike'?'active':'')+'" data-comment-reaction="dislike" data-comment-id="'+esc(x.id)+'" aria-pressed="'+(reaction.mine==='dislike')+'" aria-label="عدم إعجاب"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 5 8c2 0 3-2 2-4l-1-4h6a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-2H7"/></svg><span>'+reaction.dislike+'</span></button>'+
    (state.user?'<button type="button" class="luv-comment-reply" data-reply="'+esc(x.id)+'">رد</button>':'')+
    (children.length?'<button type="button" class="luv-comment-toggle" data-toggle-replies="'+esc(x.id)+'" aria-expanded="true">إخفاء الردود ('+children.length+')</button>':'')+
   '</div>'+
   (state.user?'<form class="luv-inline-reply hidden" data-reply-form="'+esc(x.id)+'"><textarea name="body" rows="1" maxlength="2200" dir="auto" placeholder="اكتب ردك..." required></textarea><button type="submit" aria-label="إرسال الرد">➤</button></form>':'')+
   '</div></article>'+
   (children.length?'<div class="luv-comment-replies" data-replies-list="'+esc(x.id)+'">'+children.map(child=>renderCommentNode(child,depth+1)).join('')+'</div>':'')+
  '</div>';
 };
 const rootComments=rows.filter(x=>!x.parent_id||!rows.some(parent=>parent.id===x.parent_id));
 const commentMarkup=rootComments.map(x=>renderCommentNode(x)).join('');
 body.innerHTML='<div class="luv-viewer-media">'+(original.media_url?(original.media_type==='video'?'<video src="'+esc(original.media_url)+'" controls playsinline></video>':'<img src="'+esc(original.media_url)+'" alt="">'):'')+'</div>'+pollMarkup+'<div class="luv-viewer-copy">'+(original.content?'<p>'+esc(original.content)+'</p>':'')+'</div>'+
 '<section class="luv-engagement"><div class="luv-engagement-actions"><button type="button" id="luvLikePost" class="'+(myLike?'active':'')+'" '+(!canEngage?'disabled':'')+'>'+(myLike?'♥ أعجبك':'♡ إعجاب')+' <span>'+Number(likeCount||0)+'</span></button>'+
 ['❤️','😂','🔥','😍'].map(e=>'<button type="button" class="luv-reaction '+(mine.has(e)?'active':'')+'" data-reaction="'+e+'" '+(!canEngage?'disabled':'')+'>'+e+' <small>'+(reactionCounts[e]||0)+'</small></button>').join('')+
 '</div><div class="luv-comments"><div class="luv-comments-heading"><strong>التعليقات</strong><span id="luvCommentCount">'+rows.length+'</span></div><div class="luv-comment-list">'+(rows.length?commentMarkup:'<div class="luv-comments-empty"><span>♡</span><b>لا توجد تعليقات بعد</b><small>كن أول من يشارك رأيه في هذا المنشور.</small></div>')+'</div>'+(state.user?'<form id="luvCommentForm"><textarea name="body" dir="auto" maxlength="2200" rows="1" placeholder="اكتب تعليقاً..." required></textarea><button type="submit" disabled aria-label="إرسال التعليق">➤</button></form>':'<p class="luv-comment-login">سجّل الدخول لإضافة تعليق.</p>')+'</div></section>'+
 (canDeletePost?'<button type="button" class="luv-repost-button" id="luvDeletePost">حذف المنشور</button>':(state.user?'<button type="button" class="luv-repost-button" id="luvRepostButton">↻ إعادة النشر</button>':''));
 if(viewerPollChannel){db.removeChannel(viewerPollChannel);viewerPollChannel=null}
 if(poll){viewerPollChannel=db.channel('luvora-post-poll-'+poll.id).on('postgres_changes',{event:'*',schema:'public',table:'post_poll_votes',filter:'poll_id=eq.'+poll.id},()=>{if(dlg.open)openPost(p)}).subscribe();body.querySelectorAll('[data-viewer-poll-vote]').forEach(button=>button.addEventListener('click',async()=>{if(!state.user){window.luvoraToast?.('سجّل الدخول للتصويت');return}button.disabled=true;const {error}=await db.from('post_poll_votes').upsert({poll_id:poll.id,user_id:state.user.id,option_index:Number(button.dataset.viewerPollVote)},{onConflict:'poll_id,user_id'});if(error){window.luvoraToast?.('تعذر تسجيل التصويت: '+error.message);button.disabled=false;return}await openPost(p)}))}
 const header=$('#luvPostViewerHeader');
 if(header)header.innerHTML='<div class="luv-viewer-author"><div class="luv-viewer-avatar">'+avatar(authorAvatar,authorName)+'</div><div class="luv-viewer-author-name"><b>'+esc(authorName)+'</b>'+renderVerifiedBadge({...owner,verified:authorPublic.verified===true||owner.verified===true,isVerified:authorPublic.verified===true||owner.verified===true,is_admin:owner.is_admin===true})+'<time>'+esc(relativeTime(post?.created_at||original.created_at))+'</time></div></div><div class="luv-viewer-tools">'+'<button type="button" id="luvPostMore" aria-label="خيارات المنشور" aria-expanded="false">⋮</button>'+'<button type="button" class="luv-dialog-close" id="luvViewerClose" aria-label="إغلاق">×</button></div>';
 $('#luvViewerClose')?.addEventListener('click',()=>dlg.close());
 const more=$('#luvPostMore');
  if(more)more.onclick=async e=>{
   e.stopPropagation();const existing=$('#luvPostOwnerMenu');
   if(existing){existing.remove();more.setAttribute('aria-expanded','false');return}
   const menu=document.createElement('div');menu.id='luvPostOwnerMenu';menu.className='luv-post-owner-menu';
   menu.innerHTML='<button type="button" id="luvDownloadPostMedia"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 5-5m-5 5-5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>تحميل صورة أو فيديو المنشور</span></button>'+
    (state.user&&!canDeletePost?'<button type="button" id="luvReportPost"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 0c5-4 9 4 14 0v11c-5 4-9-4-14 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>الإبلاغ عن المنشور</span></button>':'')+
    '<button type="button" id="luvSavePost" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.8A1.8 1.8 0 0 1 7.8 2h8.4A1.8 1.8 0 0 1 18 3.8V22l-6-4-6 4V3.8Z"/></svg><span>حفظ المنشور</span></button>'+'<a class="luv-post-menu-link" href="saved-posts.html"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Zm0 13A2.5 2.5 0 0 1 6.5 16H20"/></svg><span>المنشورات المحفوظة</span></a>'+'<button type="button" id="luvCopyPostLink"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3A5 5 0 0 0 13 2.93l-1.72 1.72M14 11a5 5 0 0 0-7.07 0l-3 3A5 5 0 0 0 11 21.07l1.72-1.72"/></svg><span>نسخ رابط المنشور</span></button>'+(canDeletePost?'<div class="luv-post-menu-divider"></div><button type="button" id="luvDeletePostMenu" class="danger"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg><span>حذف المنشور</span></button>':'');
   menu.addEventListener('click',ev=>ev.stopPropagation());header.append(menu);more.setAttribute('aria-expanded','true');
   const saveButton=$('#luvSavePost');
   let savedRecord=null;
   if(saveButton&&state.user){
    const {data:existingSave}=await db.from('saved_posts').select('id').eq('user_id',state.user.id).eq('post_id',postId).maybeSingle();
    savedRecord=existingSave||null;
   }
   if(saveButton){
    const label=saveButton.querySelector('span');
    saveButton.classList.toggle('is-saved',!!savedRecord);
    saveButton.setAttribute('aria-pressed',String(!!savedRecord));
    label.textContent=savedRecord?'إزالة من المحفوظات':'حفظ المنشور';
    saveButton.onclick=async()=>{
     if(!state.user){window.luvoraToast?.('سجّل الدخول لحفظ المنشورات');return}
     saveButton.disabled=true;
     const result=savedRecord
      ?await db.from('saved_posts').delete().eq('id',savedRecord.id).eq('user_id',state.user.id)
      :await db.from('saved_posts').insert({user_id:state.user.id,post_id:postId}).select('id').single();
     if(result.error){window.luvoraToast?.('تعذر تحديث المحفوظات: '+result.error.message);saveButton.disabled=false;return}
     savedRecord=savedRecord?null:result.data;
     saveButton.classList.toggle('is-saved',!!savedRecord);
     saveButton.setAttribute('aria-pressed',String(!!savedRecord));
     label.textContent=savedRecord?'إزالة من المحفوظات':'حفظ المنشور';
     window.luvoraToast?.(savedRecord?'تم حفظ المنشور':'تمت إزالة المنشور من المحفوظات');
     saveButton.disabled=false;
    };
   }
   const downloadButton=$('#luvDownloadPostMedia');
   if(downloadButton)downloadButton.onclick=async()=>{
    const mediaUrl=original.media_url;
    if(!mediaUrl){downloadButton.disabled=true;downloadButton.querySelector('span').textContent='لا توجد وسائط للتحميل';setTimeout(()=>{downloadButton.disabled=false;downloadButton.querySelector('span').textContent='تحميل صورة أو فيديو المنشور'},1800);return}
    const oldLabel=downloadButton.querySelector('span').textContent;downloadButton.disabled=true;downloadButton.querySelector('span').textContent='جارٍ تجهيز الملف...';
    try{
     const response=await fetch(mediaUrl,{mode:'cors',credentials:'omit'});
     if(!response.ok)throw new Error('download_failed');
     const blob=await response.blob();if(!blob.size)throw new Error('empty_file');
     const path=new URL(mediaUrl,window.location.href).pathname;
     const extFromPath=(path.match(/\.([a-z0-9]{2,5})$/i)||[])[1];
     const mimeExt={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'};
     const ext=mimeExt[blob.type]||extFromPath||(original.media_type==='video'?'mp4':'jpg');
     const base=(original.author_username||authorName||'luvora').toString().normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,35)||'luvora';
     const link=document.createElement('a'),objectUrl=URL.createObjectURL(blob);
     link.href=objectUrl;link.download='luvora-'+base+'-post-'+String(postId).slice(0,8)+'.'+ext;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);
     downloadButton.querySelector('span').textContent='تم بدء التحميل';
    }catch(error){
     const fallback=document.createElement('a');fallback.href=mediaUrl;fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.click();
     downloadButton.querySelector('span').textContent='تعذر التنزيل المباشر؛ فُتح الملف';
    }
    setTimeout(()=>{if(downloadButton.isConnected){downloadButton.disabled=false;downloadButton.querySelector('span').textContent=oldLabel}},2200);
   };
   const reportButton=$('#luvReportPost');
   if(reportButton)reportButton.onclick=()=>{
    menu.remove();more.setAttribute('aria-expanded','false');document.removeEventListener('click',closePostMenu);
    $('#luvPostReportDialog')?.remove();
    const report=document.createElement('div');report.id='luvPostReportDialog';report.className='luv-report-backdrop';report.innerHTML='<form class="luv-report-dialog" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="luvReportTitle"><button type="button" class="luv-report-close" aria-label="إغلاق">×</button><div class="luv-report-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 0c5-4 9 4 14 0v11c-5 4-9-4-14 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h3 id="luvReportTitle">الإبلاغ عن المنشور</h3><p>اختر السبب الذي يجعلك تبلغ عن هذا المنشور.</p><label for="luvReportReason">سبب الإبلاغ</label><select id="luvReportReason" name="reason" required><option value="محتوى مسيء">محتوى مسيء</option><option value="سبام">سبام</option><option value="حقوق نشر">حقوق نشر</option><option value="أخرى">أخرى</option></select><label for="luvReportDetails">تفاصيل إضافية <small>(اختياري)</small></label><textarea id="luvReportDetails" name="details" rows="3" maxlength="1000" placeholder="اكتب تفاصيل تساعدنا على مراجعة البلاغ..."></textarea><button type="submit" class="luv-report-submit">إرسال البلاغ</button></form>';
    dlg.append(report);const form=report.querySelector('form');
    const close=()=>{report.remove();document.removeEventListener('keydown',closeReportOnEscape)};
    const closeReportOnEscape=ev=>{if(ev.key==='Escape')close()};
    document.addEventListener('keydown',closeReportOnEscape);
    report.querySelector('.luv-report-close').onclick=close;report.addEventListener('click',ev=>{if(ev.target===report)close()});
    form.onsubmit=async ev=>{
     ev.preventDefault();if(!state.user)return;
     const submit=form.querySelector('[type="submit"]'),reason=form.elements.reason.value,details=form.elements.details.value.trim();
     submit.disabled=true;submit.textContent='جارٍ إرسال البلاغ...';
     const {error}=await db.from('post_reports').insert({reporter_id:state.user.id,post_id:postId,reason,details});
     if(error){
      const duplicate=error.code==='23505';
      submit.disabled=false;submit.textContent=duplicate?'تم الإبلاغ عن هذا المنشور سابقاً':'تعذر إرسال البلاغ، حاول مرة أخرى';
      if(duplicate)setTimeout(close,1500);
      return;
     }
     close();$('#luvPostReportToast')?.remove();const toast=document.createElement('div');toast.id='luvPostReportToast';toast.className='luv-post-link-toast';toast.textContent='تم إرسال بلاغك، شكراً لمساعدتنا';dlg.append(toast);setTimeout(()=>toast.remove(),2600);
    };
    form.querySelector('select')?.focus();
   };
   $('#luvCopyPostLink').onclick=async ev=>{
    ev.stopPropagation();const postUrl=(()=>{const url=new URL('profile.html',window.location.href);url.search='';url.hash='';const authorUsername=owner.username||original.author_username||p.author_username||p.original_username||state.username;if(authorUsername)url.searchParams.set('username',authorUsername);url.searchParams.set('post',String(postId));return url.toString()})();
    let copied=false;try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(postUrl);copied=true}}catch(_){}
    if(!copied){let temp;try{temp=document.createElement('textarea');temp.value=postUrl;temp.setAttribute('readonly','');temp.style.position='fixed';temp.style.opacity='0';temp.style.pointerEvents='none';document.body.append(temp);temp.select();temp.setSelectionRange(0,temp.value.length);copied=document.execCommand('copy')}catch(_){copied=false}finally{temp?.remove()}}
    document.removeEventListener('click',closePostMenu);menu.remove();more.setAttribute('aria-expanded','false');$('#luvPostLinkToast')?.remove();const toast=document.createElement('div');toast.id='luvPostLinkToast';toast.className='luv-post-link-toast';toast.textContent=copied?'تم نسخ رابط المنشور':'تعذر نسخ الرابط، حاول مرة أخرى';dlg.append(toast);setTimeout(()=>toast.remove(),2200);
   };
   const deleteButton=$('#luvDeletePostMenu');if(deleteButton)deleteButton.onclick=async ev=>{ev.stopPropagation();document.removeEventListener('click',closePostMenu);if(!canDeletePost)return;if(!confirm('هل تريد حذف هذا المنشور نهائياً؟'))return;const {data:mediaRow,error:mediaReadError}=await db.from('posts').select('media_url').eq('id',postId).eq('author_id',state.user.id).maybeSingle();if(mediaReadError){window.luvoraToast(mediaReadError.message);return}if(mediaRow?.media_url){const marker='/storage/v1/object/public/gift-media/',url=String(mediaRow.media_url),at=url.indexOf(marker),path=at>=0?decodeURIComponent(url.slice(at+marker.length)):null;if(path&&path.startsWith(state.user.id+'/')){const {error:storageError}=await db.storage.from('gift-media').remove([path]);if(storageError){window.luvoraToast('تعذر حذف ملف المنشور: '+storageError.message);return}}}const {error}=await db.from('posts').delete().eq('id',postId).eq('author_id',state.user.id);if(error){window.luvoraToast(error.message);return}dlg.close();loadPosts()};
  };
  const closePostMenu=ev=>{const activeMenu=$('#luvPostOwnerMenu');if(activeMenu&&!activeMenu.contains(ev.target)&&ev.target!==more){activeMenu.remove();more?.setAttribute('aria-expanded','false');document.removeEventListener('click',closePostMenu);document.removeEventListener('keydown',closePostMenuEscape)}};
  const closePostMenuEscape=ev=>{if(ev.key==='Escape'){const activeMenu=$('#luvPostOwnerMenu');activeMenu?.remove();more?.setAttribute('aria-expanded','false');document.removeEventListener('click',closePostMenu);document.removeEventListener('keydown',closePostMenuEscape)}};
  document.addEventListener('click',closePostMenu);document.addEventListener('keydown',closePostMenuEscape);
  if(canDeletePost)$('#luvDeletePost')?.remove();
 else if(state.user)$('#luvRepostButton').onclick=async()=>{const {error}=await db.from('posts').insert({author_id:state.user.id,post_type:'repost',original_post_id:postId,content:''});if(error)window.luvoraToast(error.message);else window.luvoraToast('تمت إعادة النشر بنجاح')};
 if(canEngage)$('#luvLikePost').onclick=async()=>{const b=$('#luvLikePost');b.disabled=true;const result=myLike?await db.from('post_likes').delete().eq('id',myLike.id):await db.from('post_likes').insert({post_id:postId,user_id:state.user.id});if(result.error){window.luvoraToast(result.error.message);b.disabled=false}else await openPost(p)};
 body.querySelectorAll('[data-reaction]').forEach(b=>b.onclick=async()=>{b.disabled=true;const emoji=b.dataset.reaction,existing=(reactions||[]).find(x=>x.user_id===state.user.id&&x.emoji===emoji);const result=existing?await db.from('post_reactions').delete().eq('post_id',postId).eq('user_id',state.user.id).eq('emoji',emoji):await db.from('post_reactions').insert({post_id:postId,user_id:state.user.id,emoji});if(result.error){window.luvoraToast(result.error.message);b.disabled=false}else await openPost(p)});
 const commentList=body.querySelector('.luv-comment-list');
 if(commentList){
  commentList.onclick=async event=>{
   const replyButton=event.target.closest('[data-reply]');
   if(replyButton){const form=commentList.querySelector('[data-reply-form="'+replyButton.dataset.reply+'"]');if(form){form.classList.toggle('hidden');if(!form.classList.contains('hidden'))form.querySelector('textarea')?.focus()}return}
   const toggleButton=event.target.closest('[data-toggle-replies]');
   if(toggleButton){const replies=commentList.querySelector('[data-replies-list="'+toggleButton.dataset.toggleReplies+'"]');if(replies){const expanded=toggleButton.getAttribute('aria-expanded')==='true';replies.hidden=expanded;toggleButton.setAttribute('aria-expanded',String(!expanded));const count=(commentChildren.get(toggleButton.dataset.toggleReplies)||[]).length;toggleButton.textContent=(expanded?'عرض':'إخفاء')+' الردود ('+count+')'}return}
   const reactionButton=event.target.closest('[data-comment-reaction]');
   if(!reactionButton||!state.user)return;
   const commentId=reactionButton.dataset.commentId,type=reactionButton.dataset.commentReaction;
   const existing=(commentReactions||[]).find(x=>x.comment_id===commentId&&x.user_id===state.user.id);
   reactionButton.disabled=true;
   if(existing?.reaction_type===type){
    const {error}=await db.from('post_comment_reactions').delete().eq('id',existing.id);
    if(error){window.luvoraToast(error.message);await openPost(p);return}
    commentReactions.splice(commentReactions.indexOf(existing),1);
   }else if(existing){
    const {error}=await db.from('post_comment_reactions').update({reaction_type:type}).eq('id',existing.id).eq('user_id',state.user.id);
    if(error){window.luvoraToast(error.message);await openPost(p);return}
    existing.reaction_type=type;
   }else{
    const {data,error}=await db.from('post_comment_reactions').insert({comment_id:commentId,user_id:state.user.id,reaction_type:type}).select('id,comment_id,user_id,reaction_type').single();
    if(error){window.luvoraToast(error.message);await openPost(p);return}
    commentReactions.push(data);
   }
   const card=commentList.querySelector('[data-comment-id="'+commentId+'"]');
   if(card){const mine=(commentReactions||[]).find(x=>x.comment_id===commentId&&x.user_id===state.user.id)?.reaction_type||null;
    ['like','dislike'].forEach(kind=>{const button=card.querySelector('[data-comment-reaction="'+kind+'"]');if(!button)return;const count=(commentReactions||[]).filter(x=>x.comment_id===commentId&&x.reaction_type===kind).length;button.classList.toggle('active',mine===kind);button.setAttribute('aria-pressed',String(mine===kind));button.querySelector('span').textContent=count;button.disabled=false});
   }
  };
  commentList.querySelectorAll('[data-reply-form]').forEach(form=>form.onsubmit=async event=>{
   event.preventDefault();const input=form.elements.body,button=form.querySelector('button'),bodyText=input.value.trim();if(!bodyText||!state.user)return;
   button.disabled=true;
   const {error}=await db.from('post_comments').insert({post_id:postId,user_id:state.user.id,parent_id:form.dataset.replyForm,body:bodyText});
   if(error){window.luvoraToast(error.message);button.disabled=false;return}
   await openPost(p);
  });
 }
 body.querySelectorAll('[data-delete-comment]').forEach(b=>b.onclick=async()=>{if(!confirm('هل تريد حذف هذا التعليق وجميع ردوده؟'))return;b.disabled=true;const {error}=await db.from('post_comments').delete().eq('id',b.dataset.deleteComment);if(error){window.luvoraToast(error.message);b.disabled=false;return}await openPost(p)});
 const form=$('#luvCommentForm');if(form){const input=form.elements.body,send=form.querySelector('button');const resize=()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,112)+'px';send.disabled=!input.value.trim()};input.addEventListener('input',resize);resize();form.onsubmit=async e=>{e.preventDefault();const bodyText=input.value.trim();if(!bodyText)return;send.disabled=true;const {error}=await db.from('post_comments').insert({post_id:postId,user_id:state.user.id,parent_id:null,body:bodyText});if(error){window.luvoraToast(error.message);resize();return}await openPost(p);const next=$('#luvCommentForm textarea');next?.focus();}};
 dlg.showModal();
 }
 async function openSharedPost(sharedPostId){
  const {data:post,error}=await db.from('posts').select('id,author_id,post_type,content,media_url,media_type,created_at,original_post_id').eq('id',sharedPostId).maybeSingle();
  if(error||!post){const grid=$('#luvPostsGrid');if(grid)grid.innerHTML='<p class="luv-post-loading">تعذر العثور على المنشور أو ليست لديك صلاحية لعرضه.</p>';return}
  const {data:author}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').eq('id',post.author_id).maybeSingle();
  const sharedPost={...post,author_username:author?.username||state.username,author_name:author?.display_name||author?.username||'عضو Luvora',author_avatar:author?.avatar_url||''};
  await openPost(sharedPost);
 }
 function addComposer(){if(!state.own)return;const bar=$('#luvPostsComposer');bar.classList.remove('hidden');bar.innerHTML='<button type="button" id="luvCreatePost">＋ إنشاء منشور</button>';$('#luvCreatePost').onclick=()=>$('#luvPostComposer').showModal()}
 async function init(){if(!db)return;const {data:{session}}=await db.auth.getSession();state.user=session?.user||null;const query=new URLSearchParams(location.search).get('username')?.trim().replace(/^@/,'').toLowerCase();if(query){state.username=query;const {data}=await db.from('public_profiles').select('username').eq('username',query).maybeSingle();state.own=!!state.user&&!!data&&await isOwn(query)}else if(state.user){const {data}=await db.from('profiles').select('username').eq('id',state.user.id).maybeSingle();state.username=data?.username;state.own=true}if(!state.username)return;renderTabs();addComposer();await loadPosts();const sharedPostId=new URLSearchParams(location.search).get('post');if(sharedPostId)await openSharedPost(sharedPostId)}
 async function isOwn(username){const {data}=await db.from('profiles').select('username').eq('id',state.user.id).maybeSingle();return data?.username===username}
 document.addEventListener('DOMContentLoaded',()=>{const tabs=document.createElement('div');tabs.id='luvPostsTabs';tabs.className='luv-posts-tabs';const composer=document.createElement('div');composer.id='luvPostsComposer';composer.className='luv-posts-composer hidden';const grid=document.createElement('div');grid.id='luvPostsGrid';grid.className='luv-posts-grid';const empty=document.createElement('p');empty.id='luvPostsEmpty';empty.className='luv-posts-empty hidden';empty.textContent='لا توجد منشورات هنا بعد.';const section=document.createElement('section');section.id='luvPostsSection';section.className='luv-posts-section';section.append(tabs,composer,grid,empty);const viewer=document.createElement('dialog');viewer.id='luvPostViewer';viewer.className='luv-post-viewer';viewer.innerHTML='<div id="luvPostViewerHeader" class="luv-post-viewer-header"></div><div id="luvPostViewerBody"></div>';const modal=document.createElement('dialog');modal.id='luvPostComposer';modal.className='luv-post-composer-dialog';modal.innerHTML='<form id="luvPostForm"><button class="luv-dialog-close" type="button" onclick="this.closest(\'dialog\').close()">×</button><h3>إنشاء منشور</h3><label>نوع المحتوى<select name="type"><option value="post">منشور</option><option value="reel">ريلز / فيديو</option></select></label><label>اكتب شيئاً...<textarea name="content" maxlength="2200" rows="4"></textarea></label><label>إضافة صورة أو فيديو<input name="media" type="file" accept="image/*,video/*,.mov,.mp4,.m4v,.webm"></label><label class="luv-poll-toggle"><input type="checkbox" name="poll_enabled"> إضافة استطلاع رأي</label><div class="luv-poll-compose-fields" id="luvPollComposeFields" hidden><label>سؤال الاستطلاع<input name="poll_question" maxlength="180" placeholder="ما رأيكم؟"></label><label>الخيارات <small>اكتب كل خيار في سطر منفصل (2 إلى 6 خيارات)</small><textarea name="poll_options" rows="4" maxlength="360" placeholder="الخيار الأول&#10;الخيار الثاني"></textarea></label></div><p class="luv-upload-note">الصور للمنشورات، والفيديوهات للريلز. الحد الأقصى 50 ميغابايت.</p><button class="luv-publish" type="submit">نشر</button><p id="luvPostFormStatus" role="status"></p></form>';const viewingOther=new URLSearchParams(location.search).has('username');const profileCard=viewingOther?$('#publicProfileCard'):$('#profileCard');if(profileCard){profileCard.after(section)}document.body.append(viewer,modal);modal.querySelector('[data-close-dialog]')?.addEventListener('click',()=>modal.close());$('#luvPostForm').onsubmit=publish;$('#luvPostForm').elements.poll_enabled.addEventListener('change',e=>{$('#luvPollComposeFields').hidden=!e.target.checked});$('#luvPostForm').elements.media.addEventListener('change',e=>{const file=e.target.files?.[0];if(file){const ext=file.name.split('.').pop().toLowerCase();$('#luvPostForm').elements.type.value=(file.type.startsWith('video/')||['mov','mp4','m4v','webm'].includes(ext))?'reel':'post'}});init().catch(e=>console.error('Luvora posts:',e))});
 // Public bridge used by the Home News Feed to reuse the existing post viewer,
 // including its established download/report menu and nested comments.
 window.LuvoraPosts={
  openPost,
  openSharedPost,
  openPostAndMenu:async post=>{await openPost(post);document.querySelector('#luvPostMore')?.click()},
  openComposer:({content='',type='post',focusMedia=false}={})=>{
   const dialog=document.querySelector('#luvPostComposer');
   if(!dialog)return false;
   const form=dialog.querySelector('#luvPostForm');
   if(form){form.elements.content.value=content;form.elements.type.value=type}
   if(!dialog.open)dialog.showModal();
   if(focusMedia)setTimeout(()=>form?.elements.media?.click(),80);
   else form?.elements.content?.focus();
   return true;
  }
 };
 async function publish(e){e.preventDefault();const form=e.currentTarget,status=$('#luvPostFormStatus'),button=form.querySelector('[type=submit]');button.disabled=true;status.textContent='جارٍ تجهيز الوسائط...';try{if(!state.user)throw Error('يجب تسجيل الدخول أولاً.');const type=form.elements.type.value,content=form.elements.content.value.trim(),file=form.elements.media.files[0],pollEnabled=form.elements.poll_enabled.checked,pollQuestion=form.elements.poll_question.value.trim(),pollOptions=form.elements.poll_options.value.split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean);if(!content&&!file&&!pollEnabled)throw Error('أضف نصاً أو صورة أو فيديو أو استطلاعاً.');if(pollEnabled&&(pollQuestion.length<3||pollOptions.length<2||pollOptions.length>6))throw Error('اكتب سؤالاً واضحاً وأضف من خيارين إلى 6 خيارات.');if(pollEnabled&&new Set(pollOptions).size!==pollOptions.length)throw Error('لا تكرر خيارات الاستطلاع.');if(file&&file.size>50*1024*1024)throw Error('حجم الملف يتجاوز 50 ميغابايت.');const fileExt=file?.name.split('.').pop().toLowerCase();const videoMime=file?.type||({mov:'video/quicktime',mp4:'video/mp4',m4v:'video/x-m4v',webm:'video/webm'}[fileExt]||'');const isVideo=videoMime.startsWith('video/');if(type==='reel'&&file&&!isVideo)throw Error('اختر فيديو بصيغة MOV أو MP4 أو M4V أو WebM.');if(type==='post'&&file&&!file.type.startsWith('image/'))throw Error('المنشور يقبل الصور. اختر ريلز للفيديو.');let url=null,mediaType=null;if(file){const uploadFile=file.type.startsWith('image/')?await window.LuvoraImageOptimizer.compress(file,{maxBytes:2*1024*1024,maxDimension:2560}):file;const ext=uploadFile.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'bin',path=state.user.id+'/posts/'+crypto.randomUUID()+'.'+ext;const {data,error}=await db.storage.from('gift-media').upload(path,uploadFile,{upsert:false,cacheControl:'31536000',contentType:uploadFile.type});if(error)throw error;url=db.storage.from('gift-media').getPublicUrl(data.path).data.publicUrl;mediaType=(uploadFile.type||videoMime).startsWith('video/')?'video':'image'}const {data:createdPost,error}=await db.from('posts').insert({author_id:state.user.id,post_type:type,content,media_url:url,media_type:mediaType}).select('id').single();if(error)throw error;if(pollEnabled){const {error:pollError}=await db.from('post_polls').insert({post_id:createdPost.id,question:pollQuestion,options:pollOptions});if(pollError)throw pollError}form.reset();$('#luvPollComposeFields').hidden=true;$('#luvPostComposer').close();state.tab=type==='reel'?'reels':'posts';renderTabs();await loadPosts();document.dispatchEvent(new Event('luvora:feed-refresh'))}catch(err){status.textContent='تعذر النشر: '+err.message}finally{button.disabled=false}}
})();