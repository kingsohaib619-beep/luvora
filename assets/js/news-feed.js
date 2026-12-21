/* Luvora Home News Feed — Supabase-backed post cards.
   Uses the existing posts/comments viewer so nested replies, report and download
   stay consistent with the profile post experience. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s);
 const cfg=window.LUVORA_CONFIG||{};
 const configured=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
 const db=configured?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
 const host=()=>$('#luvNewsFeed');
 let currentUser=null,currentProfile=null,loading=false,loadingMore=false,feedOffset=0,feedHasMore=true,feedChannel=null,feedObserver=null,refreshQueued=false;
 const FEED_PAGE_SIZE=20;
 const toast=message=>{const node=$('#toast');if(!node)return;node.textContent=message;node.classList.add('show');clearTimeout(node._luvTimer);node._luvTimer=setTimeout(()=>node.classList.remove('show'),2600)};
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const svg={
  like:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 2 2 4l-1 4h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></svg>',
  comment:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8 8 0 0 1-3.7-.9L3 20l1.5-4.4A7.4 7.4 0 0 1 4 12a8 8 0 0 1 8-8 8 8 0 0 1 8 7.5Z"/></svg>',
  share:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7 8m5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  more:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/></svg>',
  refresh:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2"/></svg>'
 };
 const formatTime=value=>{
  if(!value)return 'الآن';
  const date=new Date(value),seconds=Math.max(0,(Date.now()-date.getTime())/1000);
  if(seconds<60)return 'الآن';
  if(seconds<3600)return 'قبل '+Math.floor(seconds/60)+' دقيقة';
  if(seconds<86400)return 'قبل '+Math.floor(seconds/3600)+' ساعة';
  if(seconds<604800)return 'قبل '+Math.floor(seconds/86400)+' يوم';
  return new Intl.DateTimeFormat('ar',{day:'numeric',month:'short'}).format(date);
 };

 async function loadEngagementCounts(ids){
  const {data,error}=await db.rpc('get_post_engagement_counts',{p_post_ids:ids});
  if(!error&&Array.isArray(data))return data;
  const [likes,reactions,comments,shares]=await Promise.all([
   db.from('post_likes').select('post_id').in('post_id',ids),
   db.from('post_reactions').select('post_id,emoji').in('post_id',ids),
   db.from('post_comments').select('post_id').in('post_id',ids),
   db.from('post_shares').select('post_id').in('post_id',ids)
  ]);
  for(const result of [likes,reactions,comments,shares])if(result.error)throw result.error;
  const counts=new Map(ids.map(id=>[id,{post_id:id,likes_count:0,dislikes_count:0,comments_count:0,shares_count:0}]));
  (likes.data||[]).forEach(row=>{const c=counts.get(row.post_id);if(c)c.likes_count++});
  (reactions.data||[]).forEach(row=>{if(row.emoji==='👎'){const c=counts.get(row.post_id);if(c)c.dislikes_count++}});
  (comments.data||[]).forEach(row=>{const c=counts.get(row.post_id);if(c)c.comments_count++});
  (shares.data||[]).forEach(row=>{const c=counts.get(row.post_id);if(c)c.shares_count++});
  return [...counts.values()];
 }
 const formatCount=n=>new Intl.NumberFormat('ar',{notation:n>=1000?'compact':'standard',maximumFractionDigits:1}).format(n||0);
 const avatar=(person)=>{
  const name=person?.display_name||person?.username||'عضو Luvora';
  const fallback='<span class="luv-feed-avatar-fallback">'+esc(name.trim().charAt(0)||'م')+'</span>';
  return window.LuvoraUserAvatar?.markup(person,'<span class="luv-feed-avatar-inner">'+(person?.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="" width="48" height="48" loading="lazy" data-luvora-image-fallback="next">'+fallback.replace('<span class="luv-feed-avatar-fallback">','<span class="luv-feed-avatar-fallback" hidden>'):fallback)+'</span>','luv-feed-avatar')||'<span class="luv-feed-avatar">'+fallback+'</span>';
 };
 const verified=p=>window.LuvoraBadges?.badge(p)||'';
 const profileUrl=username=>'profile.html?username='+encodeURIComponent(username||'');
 const postUrl=p=>{const u=new URL(profileUrl(p.author?.username),location.href);u.searchParams.set('post',p.id);return u.href};
 function mediaMarkup(p){
  if(!p.media_url)return '';
  if(p.media_type==='video')return '<div class="luv-feed-media video"><video src="'+esc(p.media_url)+'" width="1200" height="675" controls playsinline preload="metadata"></video></div>';
  return '<div class="luv-feed-media image"><img src="'+esc(p.media_url)+'" alt="صورة المنشور" width="1200" height="675" loading="lazy"></div>';
 }
 function pollMarkup(p){
  const poll=p.poll;if(!poll)return '';
  const options=Array.isArray(poll.options)?poll.options:[],votes=poll.votes||[],counts=options.map((_,i)=>votes.filter(v=>Number(v.option_index)===i).length),total=counts.reduce((a,b)=>a+b,0),myVote=votes.find(v=>v.user_id===currentUser?.id)?.option_index,showResults=myVote!==undefined;
  return '<section class="luv-poll-card" data-feed-poll="'+esc(p.id)+'"><div class="luv-poll-heading"><span>▤</span><b>استطلاع رأي</b></div><h3>'+esc(poll.question)+'</h3><div class="luv-poll-options">'+options.map((option,i)=>{const pct=total?Math.round(counts[i]/total*100):0,selected=Number(myVote)===i;return '<button type="button" class="luv-poll-option '+(selected?'selected':'')+'" data-feed-poll-vote="'+esc(p.id)+'" data-option-index="'+i+'" '+(!currentUser||p.author_id===currentUser.id?'disabled':'')+'><span class="luv-poll-option-label">'+esc(option)+'</span>'+(showResults?'<span class="luv-poll-option-bar"><i style="width:'+pct+'%"></i></span><span class="luv-poll-option-meta">'+pct+'% · '+counts[i]+'</span>':'')+(selected?'<span class="luv-poll-check">✓</span>':'')+'</button>'}).join('')+'</div><footer>'+formatCount(total)+' صوت · '+(showResults?'يمكنك تغيير تصويتك':'اختر إجابتك')+'</footer></section>';
 }
 function card(p){
  const author=p.author||{},name=author.display_name||author.username||'عضو Luvora';
  const text=String(p.content||''),long=text.length>260;
  const stats=p.stats||{likes:0,comments:0,shares:0};
  const own=!!currentUser&&p.author_id===currentUser.id;
  const canLike=!!currentUser&&!own;
  return '<article class="luv-feed-card" data-feed-card="'+esc(p.id)+'">'+
   '<header class="luv-feed-card-head">'+avatar(author)+
    '<div class="luv-feed-author-info"><a href="'+esc(profileUrl(author.username))+'" class="luv-feed-author-name">'+(window.LuvoraBadges?window.LuvoraBadges.name(name,author):esc(name))+'</a>'+'<time datetime="'+esc(p.created_at||'')+'">'+esc(formatTime(p.created_at))+'</time></div>'+
    '<button type="button" class="luv-feed-more" data-feed-more="'+esc(p.id)+'" aria-label="خيارات المنشور" title="خيارات المنشور" '+'>'+svg.more+'</button>'+
   '</header>'+
   (text?'<div class="luv-feed-copy"><p class="'+(long?'is-collapsed':'')+'" data-feed-copy>'+esc(text)+'</p>'+(long?'<button type="button" class="luv-feed-see-more" data-see-more>عرض المزيد</button>':'')+'</div>':'')+
   mediaMarkup(p)+pollMarkup(p)+
   '<div class="luv-feed-stats"><span>'+svg.like+'<b data-stat-likes>'+formatCount(stats.likes)+'</b></span><button type="button" data-open-comments="'+esc(p.id)+'" '+'>'+svg.comment+'<b data-stat-comments>'+formatCount(stats.comments)+'</b></button><span class="luv-feed-dislike-count"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 14V3h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3Zm0 0-5 8c-2 0-3-2-2-4l1-4H5a2 2 0 0 1-2-2l2-7a2 2 0 0 1 2-2h10v11Z"/></svg><b data-stat-dislikes>'+formatCount(stats.dislikes)+'</b></span><span>'+svg.share+'<b data-stat-shares>'+formatCount(stats.shares)+'</b></span></div>'+
   '<div class="luv-feed-actions">'+
    '<button type="button" class="luv-feed-action '+(p.liked?'active':'')+'" data-feed-like="'+esc(p.id)+'" '+(!canLike?'disabled title="'+(own?'لا يمكنك الإعجاب بمنشورك':'سجّل الدخول للتفاعل')+'"':'')+' aria-pressed="'+!!p.liked+'">'+svg.like+'<span>أعجبني</span></button>'+
    '<button type="button" class="luv-feed-action" data-open-comments="'+esc(p.id)+'" '+'>'+svg.comment+'<span>تعليق</span></button>'+
    '<button type="button" class="luv-feed-action '+(p.disliked?'active':'')+'" data-feed-dislike="'+esc(p.id)+'" '+(!canLike?'disabled':'')+' aria-pressed="'+!!p.disliked+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 14V3h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3Zm0 0-5 8c-2 0-3-2-2-4l1-4H5a2 2 0 0 1-2-2l2-7a2 2 0 0 1 2-2h10v11Z"/></svg><span>لم يعجبني</span></button>'+
    '<button type="button" class="luv-feed-action" data-feed-share="'+esc(p.id)+'" '+'>'+svg.share+'<span>مشاركة</span></button>'+
   '</div><section class="luv-feed-comments" data-inline-comments="'+esc(p.id)+'" hidden><div class="luv-inline-comments-loading">جارٍ تحميل التعليقات...</div></section></article>';
 }
 function renderComposerProfile(profile){
  const avatarEl=$('#luvFeedMyAvatar');if(!avatarEl)return;
  if(profile?.id){avatarEl.dataset.luvoraUserId=profile.id;avatarEl.setAttribute('role','button');avatarEl.tabIndex=0}avatarEl.innerHTML=profile?.avatar_url?'<img src="'+esc(profile.avatar_url)+'" alt="" data-luvora-image-fallback="hide">':'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
  const draft=$('#luvFeedDraft');if(draft)draft.placeholder=currentUser?'بم تفكر اليوم؟':'سجّل الدخول وشارك أفكارك مع المجتمع...';
 }
 function openComposer(type='post',focusMedia=false){
  if(!currentUser){$('#accountBtn')?.click();return}
  const content=$('#luvFeedDraft')?.value||'';
  if(!window.LuvoraPosts?.openComposer){toast('أداة إنشاء المنشور غير جاهزة. حدّث الصفحة.');return}
  window.LuvoraPosts.openComposer({content,type,focusMedia});
 }
 function insertDraft(value){
  const field=$('#luvFeedDraft');if(!field)return;
  const start=field.selectionStart??field.value.length,end=field.selectionEnd??field.value.length;
  field.value=field.value.slice(0,start)+value+field.value.slice(end);
  field.focus();field.setSelectionRange(start+value.length,start+value.length);
 }
 function render(list,notice='',append=false){
  const el=host();if(!el)return;
  if(!append){el._posts=new Map();el.innerHTML='';}
  if(!list.length&&!append){
   const signedOut=!!notice;
   el.innerHTML='<div class="luv-feed-empty"><span>✦</span><b>'+(signedOut?'سجّل الدخول لمشاهدة الموجز':'لا توجد منشورات بعد')+'</b><p>'+(signedOut?'سجّل الدخول لمشاهدة منشورات مجتمع Luvora والتفاعل معها.':'عندما يشارك أعضاء Luvora منشوراتهم ستظهر هنا.')+'</p>'+(signedOut?'<button type="button" class="luv-feed-login" id="luvFeedLogin">تسجيل الدخول</button>':'')+'</div>';
   return;
  }
  const cards=list.map(card).join('');
  if(append){
   el.querySelector('#luvFeedSentinel')?.remove();
   el.insertAdjacentHTML('beforeend',cards);
  }else el.innerHTML=(notice?'<div class="luv-feed-notice">'+esc(notice)+'</div>':'')+cards;
  list.forEach(p=>el._posts.set(String(p.id),p));
  ensureFeedSentinel();
 }
 function ensureFeedSentinel(){
  const el=host();if(!el)return;
  let sentinel=el.querySelector('#luvFeedSentinel');
  if(!sentinel){sentinel=document.createElement('div');sentinel.id='luvFeedSentinel';sentinel.className='luv-feed-sentinel';sentinel.setAttribute('aria-hidden','true');el.append(sentinel)}
  sentinel.hidden=!feedHasMore;
 }
 async function renderFeedPage(offset=0,append=false){
  const el=host();if(!el)return;
  const {data:rows,error}=await db.from('posts')
   .select('id,author_id,post_type,content,media_url,media_type,original_post_id,created_at')
   .in('post_type',['post','reel']).order('created_at',{ascending:false})
   .range(offset,offset+FEED_PAGE_SIZE-1);
  if(error)throw error;
  const page=rows||[];
  feedHasMore=page.length===FEED_PAGE_SIZE;
  if(!page.length){if(!append)render([]);else ensureFeedSentinel();return}
  const blockedResult=await db.from('profile_blocks').select('blocker_id,blocked_id')
   .or('blocker_id.eq.'+currentUser.id+',blocked_id.eq.'+currentUser.id);
  if(blockedResult.error)throw blockedResult.error;
  const blockedIds=new Set((blockedResult.data||[]).map(row=>row.blocker_id===currentUser.id?row.blocked_id:row.blocker_id));
  const posts=page.filter(post=>!blockedIds.has(post.author_id));
  if(!posts.length){feedOffset=offset+page.length;ensureFeedSentinel();if(feedHasMore)await renderFeedPage(feedOffset,true);return}
  const ids=posts.map(p=>p.id),authors=[...new Set(posts.map(p=>p.author_id))];
  const [profiles,myLikes,myDislikes]=await Promise.all([
   db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',authors),
   db.from('post_likes').select('post_id').eq('user_id',currentUser.id).in('post_id',ids),
   db.from('post_reactions').select('post_id').eq('user_id',currentUser.id).eq('emoji','👎').in('post_id',ids)
  ]);
  for(const result of [profiles,myLikes,myDislikes])if(result.error)throw result.error;
  const counts=await loadEngagementCounts(ids);
  const people=new Map((profiles.data||[]).map(p=>[p.id,p]));
  const stats=new Map((counts||[]).map(x=>[x.post_id,x]));
  const liked=new Set((myLikes.data||[]).map(x=>x.post_id)),disliked=new Set((myDislikes.data||[]).map(x=>x.post_id));
  const {data:polls,error:pollError}=await db.from('post_polls').select('id,post_id,question,options').in('post_id',ids);if(pollError)throw pollError;
  const pollIds=(polls||[]).map(x=>x.id),voteResult=pollIds.length?await db.from('post_poll_votes').select('poll_id,user_id,option_index').in('poll_id',pollIds):{data:[],error:null};if(voteResult.error)throw voteResult.error;
  const pollByPost=new Map((polls||[]).map(x=>[x.post_id,{...x,votes:(voteResult.data||[]).filter(v=>v.poll_id===x.id)}]));
  const normalized=posts.map(p=>{const n=stats.get(p.id)||{};return {...p,author:people.get(p.author_id)||{},liked:liked.has(p.id),disliked:disliked.has(p.id),poll:pollByPost.get(p.id)||null,stats:{likes:Number(n.likes_count)||0,dislikes:Number(n.dislikes_count)||0,comments:Number(n.comments_count)||0,shares:Number(n.shares_count)||0}}});
    render(normalized,'',append);
  feedOffset=offset+page.length;
 }
 function setupFeedObserver(){
  const el=host(),sentinel=el?.querySelector('#luvFeedSentinel');if(!sentinel||!('IntersectionObserver' in window))return;
  feedObserver?.disconnect();
  feedObserver=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))loadMoreFeed()},{rootMargin:'500px 0px'});
  feedObserver.observe(sentinel);
 }
 async function loadMoreFeed(){
  if(loading||loadingMore||!feedHasMore||!currentUser)return;
  loadingMore=true;
  try{await renderFeedPage(feedOffset,true);setupFeedObserver()}
  catch(error){console.error('Luvora feed pagination:',error);toast('تعذر تحميل المزيد من المنشورات')}
  finally{loadingMore=false}
 }
 function scheduleFeedRefresh(){
  if(refreshQueued)return;refreshQueued=true;
  setTimeout(()=>{refreshQueued=false;loadFeed()},350);
 }
 function showNewPostsNotice(){
  const el=host();if(!el||el.querySelector('#luvFeedNewPosts'))return;
  const button=document.createElement('button');button.type='button';button.id='luvFeedNewPosts';button.className='luv-feed-new-posts';button.textContent='هناك منشورات جديدة · تحديث الخلاصة';
  button.addEventListener('click',()=>{button.remove();loadFeed()});el.prepend(button);
 }
 const countRefreshTimers=new Map();
 function schedulePostCountRefresh(postId){
  if(!postId||!host()?.querySelector('[data-feed-card="'+postId+'"]'))return;
  clearTimeout(countRefreshTimers.get(postId));
  countRefreshTimers.set(postId,setTimeout(async()=>{
   countRefreshTimers.delete(postId);
   const data=await loadEngagementCounts([postId]);
   if(!data?.length)return;
   const stats=data[0],cardEl=host()?.querySelector('[data-feed-card="'+postId+'"]');
   const post=host()?._posts?.get(String(postId));if(!cardEl||!post)return;
   post.stats={likes:Number(stats.likes_count)||0,dislikes:Number(stats.dislikes_count)||0,comments:Number(stats.comments_count)||0,shares:Number(stats.shares_count)||0};
   const set=(selector,value)=>{const node=cardEl.querySelector(selector);if(node)node.textContent=formatCount(value)};
   set('[data-stat-likes]',post.stats.likes);set('[data-stat-dislikes]',post.stats.dislikes);
   set('[data-stat-comments]',post.stats.comments);set('[data-stat-shares]',post.stats.shares);
  },180));
 }
 function subscribeFeed(){
  if(!db||!currentUser)return;
  if(feedChannel){db.removeChannel(feedChannel);feedChannel=null}
  feedChannel=db.channel('luvora-home-feed-'+currentUser.id)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'posts'},showNewPostsNotice)
   .on('postgres_changes',{event:'*',schema:'public',table:'post_likes'},payload=>schedulePostCountRefresh((payload.new||payload.old)?.post_id))
   .on('postgres_changes',{event:'*',schema:'public',table:'post_reactions'},payload=>schedulePostCountRefresh((payload.new||payload.old)?.post_id))
   .on('postgres_changes',{event:'*',schema:'public',table:'post_comments'},payload=>schedulePostCountRefresh((payload.new||payload.old)?.post_id))
   .on('postgres_changes',{event:'*',schema:'public',table:'post_shares'},payload=>schedulePostCountRefresh((payload.new||payload.old)?.post_id))
   .on('postgres_changes',{event:'*',schema:'public',table:'post_poll_votes'},payload=>refreshPollCard((payload.new||payload.old)?.poll_id))
   .subscribe();
 }
 async function refreshPollCard(pollId){
  if(!pollId)return;const el=host(),post=[...(el?._posts?.values()||[])].find(x=>x.poll?.id===pollId);if(!post)return;
  const {data:votes,error}=await db.from('post_poll_votes').select('user_id,option_index').eq('poll_id',pollId);if(error)return;
  post.poll.votes=votes||[];const cardEl=el.querySelector('[data-feed-card="'+post.id+'"]');const old=cardEl?.querySelector('[data-feed-poll]');if(old)old.outerHTML=pollMarkup(post);
 }
 async function voteOnPoll(button){
  if(!currentUser){$('#accountBtn')?.click();return}const post=host()?._posts?.get(button.dataset.feedPoll);if(!post?.poll)return;
  button.disabled=true;const {error}=await db.from('post_poll_votes').upsert({poll_id:post.poll.id,user_id:currentUser.id,option_index:Number(button.dataset.optionIndex)},{onConflict:'poll_id,user_id'});
  if(error){toast('تعذر تسجيل التصويت: '+error.message);button.disabled=false;return}
  await refreshPollCard(post.poll.id);
 }
 async function loadFeed(){
  const el=host();if(!el||loading)return;loading=true;
  feedObserver?.disconnect();
  el.innerHTML='<div class="luv-feed-skeleton-list" aria-label="جارٍ تحميل المنشورات">'+Array.from({length:3},()=>'<article class="luv-feed-skeleton-card" aria-hidden="true"><div class="luv-feed-skeleton-head"><span class="luv-feed-skeleton-avatar"></span><span class="luv-feed-skeleton-lines"><i></i><i></i></span></div><span class="luv-feed-skeleton-copy"></span><span class="luv-feed-skeleton-copy short"></span><span class="luv-feed-skeleton-media"></span><span class="luv-feed-skeleton-actions"></span></article>').join('')+'</div>';
  try{
   if(!db){el.innerHTML='<div class="luv-feed-empty"><b>تعذر الاتصال بالخادم</b><p>تحقق من إعدادات Supabase ثم أعد المحاولة.</p></div>';return}
   const {data:auth,error:authError}=await db.auth.getUser();
   if(authError)throw authError;currentUser=auth?.user||null;
   if(!currentUser){currentProfile=null;renderComposerProfile(null);render([],'سجّل الدخول لعرض منشورات مجتمع Luvora والتفاعل معها.');return}
   const {data:myProfile,error:profileError}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').eq('id',currentUser.id).maybeSingle();
   if(profileError)throw profileError;
   currentProfile=myProfile||null;renderComposerProfile(currentProfile);
   feedOffset=0;feedHasMore=true;loadingMore=false;
   await renderFeedPage(0,false);
   setupFeedObserver();subscribeFeed();
  }catch(error){console.error('Luvora News Feed:',error);el.innerHTML='<div class="luv-feed-empty"><b>تعذر تحميل المنشورات</b><p>'+esc(error.message||'حدث خطأ غير متوقع')+'</p><button type="button" class="luv-feed-login" id="luvFeedRetry">إعادة المحاولة</button></div>'}
  finally{loading=false}
 }
 async function likePost(button){
  const el=host(),post=el?._posts?.get(button.dataset.feedLike);if(!post)return;
  if(!currentUser){$('#accountBtn')?.click();return}
  button.disabled=true;const wasLiked=!!post.liked;
  if(!wasLiked&&post.disliked){
   const removed=await db.from('post_reactions').delete().eq('post_id',post.id).eq('user_id',currentUser.id).eq('emoji','👎');
   if(removed.error){toast('تعذر تحديث التفاعل');button.disabled=false;return}
   post.disliked=false;post.stats.dislikes=Math.max(0,post.stats.dislikes-1);
  }
  const result=wasLiked
   ?await db.from('post_likes').delete().eq('post_id',post.id).eq('user_id',currentUser.id)
   :await db.from('post_likes').insert({post_id:post.id,user_id:currentUser.id});
  if(result.error){console.warn(result.error);toast('تعذر تحديث الإعجاب');button.disabled=false;return}
  post.liked=!wasLiked;post.stats.likes=Math.max(0,post.stats.likes+(wasLiked?-1:1));
  const cardEl=button.closest('.luv-feed-card'),dislike=cardEl.querySelector('[data-feed-dislike]');
  button.classList.toggle('active',post.liked);button.setAttribute('aria-pressed',String(post.liked));button.disabled=false;
  if(dislike){dislike.classList.toggle('active',post.disliked);dislike.setAttribute('aria-pressed',String(post.disliked))}
  cardEl.querySelector('[data-stat-likes]').textContent=formatCount(post.stats.likes);
  cardEl.querySelector('[data-stat-dislikes]').textContent=formatCount(post.stats.dislikes);
 }
 async function dislikePost(button){
  const el=host(),post=el?._posts?.get(button.dataset.feedDislike);if(!post)return;
  if(!currentUser){$('#accountBtn')?.click();return}
  button.disabled=true;const wasDisliked=!!post.disliked;
  if(!wasDisliked&&post.liked){
   const removed=await db.from('post_likes').delete().eq('post_id',post.id).eq('user_id',currentUser.id);
   if(removed.error){toast('تعذر تحديث التفاعل');button.disabled=false;return}
   post.liked=false;post.stats.likes=Math.max(0,post.stats.likes-1);
  }
  const result=wasDisliked
   ?await db.from('post_reactions').delete().eq('post_id',post.id).eq('user_id',currentUser.id).eq('emoji','👎')
   :await db.from('post_reactions').insert({post_id:post.id,user_id:currentUser.id,emoji:'👎'});
  if(result.error){toast('تعذر تحديث التفاعل');button.disabled=false;return}
  post.disliked=!wasDisliked;post.stats.dislikes=Math.max(0,post.stats.dislikes+(wasDisliked?-1:1));
  const cardEl=button.closest('.luv-feed-card'),like=cardEl.querySelector('[data-feed-like]');
  button.classList.toggle('active',post.disliked);button.setAttribute('aria-pressed',String(post.disliked));button.disabled=false;
  if(like){like.classList.toggle('active',post.liked);like.setAttribute('aria-pressed',String(post.liked))}
  cardEl.querySelector('[data-stat-likes]').textContent=formatCount(post.stats.likes);
  cardEl.querySelector('[data-stat-dislikes]').textContent=formatCount(post.stats.dislikes);
 }
 async function sharePost(button){
  const el=host(),post=el?._posts?.get(button.dataset.feedShare);if(!post)return;
  const url=postUrl(post),title='Luvora · '+(post.author?.display_name||post.author?.username||'منشور');
  try{
   if(navigator.share)await navigator.share({title,text:'شاهد هذا المنشور على Luvora',url});
   else if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(url);
   else{const input=document.createElement('textarea');input.value=url;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok)throw Error('تعذر نسخ الرابط')}
   if(currentUser){const {error}=await db.from('post_shares').insert({post_id:post.id,user_id:currentUser.id});if(error)console.warn('Share tracking:',error.message);else{post.stats.shares++;button.closest('.luv-feed-card').querySelector('[data-stat-shares]').textContent=formatCount(post.stats.shares)}}
   if(!navigator.share)toast('تم نسخ رابط المنشور');
  }catch(error){if(error?.name!=='AbortError')toast('تعذرت مشاركة المنشور')}
 }
 function inlineAvatar(person){
  const name=person?.display_name||person?.username||'مستخدم';
  return (window.LuvoraUserAvatar?.markup(person,'<span class="luv-inline-comment-avatar">'+(person?.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="" width="36" height="36" loading="lazy" data-luvora-image-fallback="next"><span hidden>'+esc(name.charAt(0))+'</span>':'<span>'+esc(name.charAt(0))+'</span>')+'</span>','luv-inline-comment-avatar-button')||'<span class="luv-inline-comment-avatar">'+(person?.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="" width="36" height="36" loading="lazy" data-luvora-image-fallback="next"><span hidden>'+esc(name.charAt(0))+'</span>':'<span>'+esc(name.charAt(0))+'</span>')+'</span>');
 }
 function renderInlineComment(comment,children,people,reactions,depth=0){
  const person=people.get(comment.user_id)||{},name=person.display_name||person.username||'مستخدم';
  const childRows=children.get(comment.id)||[];
  const mine=(reactions||[]).find(r=>r.comment_id===comment.id&&r.user_id===currentUser?.id)?.reaction_type||null;
  const count=type=>(reactions||[]).filter(r=>r.comment_id===comment.id&&r.reaction_type===type).length;
  return '<div class="luv-inline-thread" data-inline-thread="'+esc(comment.id)+'" style="--inline-depth:'+Math.min(depth,4)+'">'+
   '<article class="luv-inline-comment">'+inlineAvatar(person)+'<div class="luv-inline-comment-main">'+
   '<div class="luv-inline-comment-meta"><b>'+(window.LuvoraBadges?window.LuvoraBadges.name(name,person):esc(name))+'</b><time>'+esc(formatTime(comment.created_at))+'</time></div>'+
   '<p>'+esc(comment.body)+'</p>'+
   '<div class="luv-inline-comment-actions">'+
   '<button type="button" data-inline-react="like" data-comment-id="'+esc(comment.id)+'" class="'+(mine==='like'?'active':'')+'" aria-pressed="'+(mine==='like')+'">إعجاب <span>'+formatCount(count('like'))+'</span></button>'+
   '<button type="button" data-inline-react="dislike" data-comment-id="'+esc(comment.id)+'" class="'+(mine==='dislike'?'active':'')+'" aria-pressed="'+(mine==='dislike')+'">عدم إعجاب <span>'+formatCount(count('dislike'))+'</span></button>'+
   '<button type="button" data-inline-reply="'+esc(comment.id)+'">رد</button>'+
   (childRows.length?'<button type="button" data-inline-toggle="'+esc(comment.id)+'" aria-expanded="true">إخفاء الردود ('+childRows.length+')</button>':'')+
   '</div><form class="luv-inline-reply-form" data-inline-reply-form="'+esc(comment.id)+'" hidden><textarea name="body" rows="1" maxlength="2200" placeholder="اكتب ردك..." required></textarea><button type="submit">إرسال</button></form>'+
   '</div></article>'+
   (childRows.length?'<div class="luv-inline-replies" data-inline-replies="'+esc(comment.id)+'">'+childRows.map(child=>renderInlineComment(child,children,people,reactions,depth+1)).join('')+'</div>':'')+
  '</div>';
 }
 async function loadInlineComments(post,section){
  section.innerHTML='<div class="luv-inline-comments-loading">جارٍ تحميل التعليقات...</div>';
  const {data:comments,error}=await db.from('post_comments').select('id,post_id,user_id,parent_id,body,created_at').eq('post_id',post.id).order('created_at',{ascending:true}).limit(100);
  if(error){section.innerHTML='<p class="luv-inline-comments-error">تعذر تحميل التعليقات.</p>';return}
  const rows=comments||[],ids=rows.map(c=>c.id),users=[...new Set(rows.map(c=>c.user_id))];
  const [reactionResult,profileResult]=await Promise.all([
   ids.length?db.from('post_comment_reactions').select('id,comment_id,user_id,reaction_type').in('comment_id',ids):Promise.resolve({data:[],error:null}),
   users.length?db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',users):Promise.resolve({data:[],error:null})
  ]);
  if(reactionResult.error||profileResult.error){section.innerHTML='<p class="luv-inline-comments-error">تعذر تحميل التفاعلات.</p>';return}
  const reactions=reactionResult.data||[],people=new Map((profileResult.data||[]).map(p=>[p.id,p]));
  const children=new Map();rows.forEach(c=>{const key=c.parent_id||'__root__';if(!children.has(key))children.set(key,[]);children.get(key).push(c)});
  const roots=rows.filter(c=>!c.parent_id||!rows.some(parent=>parent.id===c.parent_id));
  section.innerHTML='<div class="luv-inline-comments-heading"><b>التعليقات</b><span>'+formatCount(rows.length)+'</span></div>'+
   '<form class="luv-inline-new-comment" data-inline-new-comment><textarea name="body" rows="1" maxlength="2200" placeholder="اكتب تعليقاً..." required></textarea><button type="submit">نشر</button></form>'+
   '<div class="luv-inline-comments-list">'+(roots.length?roots.map(c=>renderInlineComment(c,children,people,reactions)).join(''):'<div class="luv-inline-empty">كن أول من يعلّق على هذا المنشور.</div>')+'</div>';
  section.dataset.loaded='true';section._comments=rows;section._reactions=reactions;
  const cardEl=section.closest('.luv-feed-card');const stat=cardEl?.querySelector('[data-stat-comments]');if(stat)stat.textContent=formatCount(rows.length);
 }
 async function reactInlineComment(button){
  if(!currentUser){$('#accountBtn')?.click();return}
  const section=button.closest('[data-inline-comments]'),commentId=button.dataset.commentId,type=button.dataset.inlineReact;
  const reactions=section?._reactions||[];
  const existing=reactions.find(r=>r.comment_id===commentId&&r.user_id===currentUser.id);
  button.disabled=true;
  let result;
  if(existing?.reaction_type===type)result=await db.from('post_comment_reactions').delete().eq('id',existing.id);
  else if(existing)result=await db.from('post_comment_reactions').update({reaction_type:type}).eq('id',existing.id).eq('user_id',currentUser.id);
  else result=await db.from('post_comment_reactions').insert({comment_id:commentId,user_id:currentUser.id,reaction_type:type}).select('id,comment_id,user_id,reaction_type').single();
  if(result.error){toast('تعذر تحديث التفاعل');button.disabled=false;return}
  const index=reactions.indexOf(existing);
  if(existing&&existing.reaction_type===type)reactions.splice(index,1);
  else if(existing)existing.reaction_type=type;
  else if(result.data)reactions.push(result.data);
  const thread=button.closest('[data-inline-thread]');
  const mine=reactions.find(r=>r.comment_id===commentId&&r.user_id===currentUser.id)?.reaction_type||null;
  ['like','dislike'].forEach(kind=>{const b=thread.querySelector('[data-inline-react="'+kind+'"]');b.classList.toggle('active',mine===kind);b.setAttribute('aria-pressed',String(mine===kind));b.querySelector('span').textContent=formatCount(reactions.filter(r=>r.comment_id===commentId&&r.reaction_type===kind).length);b.disabled=false});
 }
  async function submitInlineComment(form,parentId=null){
  if(!currentUser){$('#accountBtn')?.click();return}
  const section=form.closest('[data-inline-comments]'),cardEl=form.closest('.luv-feed-card'),post=host()?._posts?.get(cardEl?.dataset.feedCard);
  if(!post)return;
  const input=form.elements.body,button=form.querySelector('[type=submit]'),body=input.value.trim();if(!body)return;
  button.disabled=true;
  const {error}=await db.from('post_comments').insert({post_id:post.id,user_id:currentUser.id,parent_id:parentId,body});
  if(error){toast('تعذر إرسال التعليق: '+error.message);button.disabled=false;return}
  await loadInlineComments(post,section);
 }
 async function openComments(id){
  const post=host()?._posts?.get(id),cardEl=host()?.querySelector('[data-feed-card="'+id+'"]');if(!post||!cardEl)return;
  const section=cardEl.querySelector('[data-inline-comments]');if(!section)return;
  section.hidden=!section.hidden;
  if(!section.hidden&&!section.dataset.loaded)await loadInlineComments(post,section);
 }
 async function openMore(id){
  const post=host()?._posts?.get(id);if(!post)return;
  if(!window.LuvoraPosts?.openPostAndMenu){toast('قائمة المنشور غير جاهزة، أعد تحميل الصفحة.');return}
  await window.LuvoraPosts.openPostAndMenu(post);
 }
 function handleClick(event){
  const account=event.target.closest('#luvMobileAccount');if(account){$('#accountBtn')?.click();return}
  const media=event.target.closest('[data-compose-media]');if(media){openComposer(media.dataset.composeMedia==='video'?'reel':'post',true);return}
  const insert=event.target.closest('[data-compose-insert]');if(insert){insertDraft(insert.dataset.composeInsert==='mention'?'@':' 😊');return}
  const retry=event.target.closest('#luvFeedRetry');if(retry){loadFeed();return}
  const login=event.target.closest('#luvFeedLogin');if(login){$('#accountBtn')?.click();return}
  const more=event.target.closest('[data-feed-more]');if(more){openMore(more.dataset.feedMore);return}
  const pollVote=event.target.closest('[data-feed-poll-vote]');if(pollVote){voteOnPoll(pollVote);return}
  const like=event.target.closest('[data-feed-like]');if(like){likePost(like);return}
  const dislike=event.target.closest('[data-feed-dislike]');if(dislike){dislikePost(dislike);return}
  const comment=event.target.closest('[data-open-comments]');if(comment){openComments(comment.dataset.openComments);return}
  const share=event.target.closest('[data-feed-share]');if(share){sharePost(share);return}
  const expand=event.target.closest('[data-see-more]');if(expand){const p=expand.parentElement.querySelector('[data-feed-copy]');p?.classList.toggle('is-collapsed');expand.textContent=p?.classList.contains('is-collapsed')?'عرض المزيد':'عرض أقل';return}
  const reply=event.target.closest('[data-inline-reply]');if(reply){const form=host()?.querySelector('[data-inline-reply-form="'+reply.dataset.inlineReply+'"]');if(form){form.hidden=!form.hidden;if(!form.hidden)form.querySelector('textarea')?.focus()}return}
  const toggle=event.target.closest('[data-inline-toggle]');if(toggle){const replies=host()?.querySelector('[data-inline-replies="'+toggle.dataset.inlineToggle+'"]');if(replies){const expanded=toggle.getAttribute('aria-expanded')==='true';replies.hidden=expanded;toggle.setAttribute('aria-expanded',String(!expanded));const count=replies.children.length;toggle.textContent=(expanded?'عرض':'إخفاء')+' الردود ('+count+')'}return}
  const react=event.target.closest('[data-inline-react]');if(react){reactInlineComment(react);return}
  const replyForm=event.target.closest('[data-inline-reply-form]');if(replyForm&&event.type==='submit'){event.preventDefault();submitInlineComment(replyForm,replyForm.dataset.inlineReplyForm);return}
  const newComment=event.target.closest('[data-inline-new-comment]');if(newComment&&event.type==='submit'){event.preventDefault();submitInlineComment(newComment,null);return}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  host()?.addEventListener('click',handleClick);host()?.addEventListener('submit',handleClick);
  const composer=$('#luvFeedComposer');
  composer?.addEventListener('submit',event=>{event.preventDefault();openComposer('post',false)});
  $('#luvFeedDraft')?.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();openComposer('post',false)}});
  composer?.addEventListener('click',event=>{const action=event.target.closest('[data-compose-media],[data-compose-insert]');if(action)handleClick(event)});
  $('#luvMobileAccount')?.addEventListener('click',()=>$('#accountBtn')?.click());
  $('#luvFeedRefresh')?.addEventListener('click',loadFeed);
  document.addEventListener('luvora:feed-refresh',loadFeed);
  loadFeed();
  $('#luvPostViewer')?.addEventListener('close',loadFeed);
  // Counts and new-post notices are synchronized by targeted Realtime events.
 });
 // Keep the examples available for a deliberate visual preview without polluting live feeds.
 window.LuvoraNewsFeed={refresh:loadFeed};
})();