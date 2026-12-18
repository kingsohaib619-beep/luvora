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
 let currentUser=null,loading=false;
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
 const formatCount=n=>new Intl.NumberFormat('ar',{notation:n>=1000?'compact':'standard',maximumFractionDigits:1}).format(n||0);
 const avatar=(person)=>{
  const name=person?.display_name||person?.username||'عضو Luvora';
  const fallback='<span class="luv-feed-avatar-fallback">'+esc(name.trim().charAt(0)||'م')+'</span>';
  return '<span class="luv-feed-avatar">'+(person?.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false">'+fallback.replace('<span class="luv-feed-avatar-fallback">','<span class="luv-feed-avatar-fallback" hidden>'):fallback)+'</span>';
 };
 const verified=p=>p?.is_admin?'<span class="luv-feed-verified admin" title="إدارة">✓</span>':p?.verified?'<span class="luv-feed-verified" title="حساب موثق">✓</span>':'';
 const profileUrl=username=>'profile.html?username='+encodeURIComponent(username||'');
 const postUrl=p=>{const u=new URL(profileUrl(p.author?.username),location.href);u.searchParams.set('post',p.id);return u.href};
 const demoPosts=[
  {id:'demo-text',content:'أحياناً أجمل اللحظات هي تلك البسيطة التي لا نخطط لها. أتمنى لكم يوماً مليئاً بالطمأنينة والأشياء الجميلة. ✨',media_url:null,media_type:null,created_at:new Date().toISOString(),author:{username:'luvora_community',display_name:'مجتمع Luvora'},demo:true,stats:{likes:24,comments:5,shares:2}},
  {id:'demo-image',content:'تفاصيل صغيرة تصنع فرقاً كبيراً. 🌿',media_url:'https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1200&q=85',media_type:'image',created_at:new Date(Date.now()-3600000).toISOString(),author:{username:'daily_moments',display_name:'لحظات يومية'},demo:true,stats:{likes:86,comments:12,shares:8}},
  {id:'demo-video',content:'لحظة هادئة تستحق المشاهدة.',media_url:'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',media_type:'video',created_at:new Date(Date.now()-7200000).toISOString(),author:{username:'visual_diary',display_name:'دفتر بصري'},demo:true,stats:{likes:43,comments:7,shares:4}}
 ];
 function mediaMarkup(p){
  if(!p.media_url)return '';
  if(p.media_type==='video')return '<div class="luv-feed-media video"><video src="'+esc(p.media_url)+'" controls playsinline preload="metadata"></video></div>';
  return '<div class="luv-feed-media image"><img src="'+esc(p.media_url)+'" alt="صورة المنشور" loading="lazy"></div>';
 }
 function card(p){
  const author=p.author||{},name=author.display_name||author.username||'عضو Luvora';
  const text=String(p.content||''),long=text.length>260;
  const stats=p.stats||{likes:0,comments:0,shares:0};
  const own=!!currentUser&&p.author_id===currentUser.id;
  const canLike=!!currentUser&&!own&&!p.demo;
  return '<article class="luv-feed-card" data-feed-card="'+esc(p.id)+'">'+
   '<header class="luv-feed-card-head">'+avatar(author)+
    '<div class="luv-feed-author-info"><a href="'+esc(profileUrl(author.username))+'" class="luv-feed-author-name">'+esc(name)+'</a>'+verified(author)+(p.demo?'<span class="luv-feed-demo-tag">معاينة تجريبية</span>':'')+'<time datetime="'+esc(p.created_at||'')+'">'+esc(formatTime(p.created_at))+'</time></div>'+
    '<button type="button" class="luv-feed-more" data-feed-more="'+esc(p.id)+'" aria-label="خيارات المنشور" title="خيارات المنشور" '+(p.demo?'disabled':'')+'>'+svg.more+'</button>'+
   '</header>'+
   (text?'<div class="luv-feed-copy"><p class="'+(long?'is-collapsed':'')+'" data-feed-copy>'+esc(text)+'</p>'+(long?'<button type="button" class="luv-feed-see-more" data-see-more>عرض المزيد</button>':'')+'</div>':'')+
   mediaMarkup(p)+
   '<div class="luv-feed-stats"><span>'+svg.like+'<b data-stat-likes>'+formatCount(stats.likes)+'</b></span><button type="button" data-open-comments="'+esc(p.id)+'" '+(p.demo?'disabled':'')+'>'+svg.comment+'<b data-stat-comments>'+formatCount(stats.comments)+'</b></button><span>'+svg.share+'<b data-stat-shares>'+formatCount(stats.shares)+'</b></span></div>'+
   '<div class="luv-feed-actions">'+
    '<button type="button" class="luv-feed-action '+(p.liked?'active':'')+'" data-feed-like="'+esc(p.id)+'" '+(!canLike?'disabled title="'+(own?'لا يمكنك الإعجاب بمنشورك':p.demo?'معاينة تجريبية':'سجّل الدخول للتفاعل')+'"':'')+' aria-pressed="'+!!p.liked+'">'+svg.like+'<span>إعجاب</span></button>'+
    '<button type="button" class="luv-feed-action" data-open-comments="'+esc(p.id)+'" '+(p.demo?'disabled':'')+'>'+svg.comment+'<span>تعليق</span></button>'+
    '<button type="button" class="luv-feed-action" data-feed-share="'+esc(p.id)+'" '+(p.demo?'disabled':'')+'>'+svg.share+'<span>مشاركة</span></button>'+
   '</div></article>';
 }
 function render(list,notice=''){
  const el=host();if(!el)return;
  if(!list.length){el.innerHTML='<div class="luv-feed-empty"><span>✦</span><b>لا توجد منشورات بعد</b><p>عندما يشارك أعضاء Luvora منشوراتهم ستظهر هنا.</p></div>';return}
  el.innerHTML=(notice?'<div class="luv-feed-demo-notice">'+esc(notice)+'</div>':'')+list.map(card).join('');
  el._posts=new Map(list.map(p=>[String(p.id),p]));
 }
 async function loadFeed(){
  const el=host();if(!el||loading)return;loading=true;
  el.innerHTML='<div class="luv-feed-loading"><span class="luv-feed-spinner"></span><p>جارٍ تحميل المنشورات...</p></div>';
  try{
   if(!db){el.innerHTML='<div class="luv-feed-empty"><b>تعذر الاتصال بالخادم</b><p>تحقق من إعدادات Supabase ثم أعد المحاولة.</p></div>';return}
   const {data:auth,error:authError}=await db.auth.getUser();
   if(authError)throw authError;currentUser=auth?.user||null;
   if(!currentUser){render(demoPosts,'هذه معاينة توضيحية لشكل المنشورات. سجّل الدخول لعرض منشورات مجتمع Luvora والتفاعل معها.');return}
   const {data:rows,error}=await db.from('posts').select('id,author_id,post_type,content,media_url,media_type,original_post_id,created_at').in('post_type',['post','reel']).order('created_at',{ascending:false}).limit(20);
   if(error)throw error;
   const posts=rows||[];if(!posts.length){render(demoPosts,'لا توجد منشورات حقيقية بعد؛ هذه معاينة توضيحية لتصميم News Feed.');return}
   const ids=posts.map(p=>p.id),authors=[...new Set(posts.map(p=>p.author_id))];
   const [profiles,likes,comments,shares,myLikes]=await Promise.all([
    db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',authors),
    db.from('post_likes').select('post_id,user_id').in('post_id',ids),
    db.from('post_comments').select('post_id').in('post_id',ids),
    db.from('post_shares').select('post_id').in('post_id',ids),
    db.from('post_likes').select('post_id').eq('user_id',currentUser.id).in('post_id',ids)
   ]);
   for(const result of [profiles,likes,comments,shares,myLikes])if(result.error)throw result.error;
   const people=new Map((profiles.data||[]).map(p=>[p.id,p]));
   const count=(items,key)=>{const map=new Map();(items||[]).forEach(x=>map.set(x[key],(map.get(x[key])||0)+1));return map};
   const likeCounts=count(likes.data,'post_id'),commentCounts=count(comments.data,'post_id'),shareCounts=count(shares.data,'post_id');
   const liked=new Set((myLikes.data||[]).map(x=>x.post_id));
   const normalized=posts.map(p=>({...p,author:people.get(p.author_id)||{},liked:liked.has(p.id),stats:{likes:likeCounts.get(p.id)||0,comments:commentCounts.get(p.id)||0,shares:shareCounts.get(p.id)||0}}));
   render(normalized);
  }catch(error){console.error('Luvora News Feed:',error);el.innerHTML='<div class="luv-feed-empty"><b>تعذر تحميل المنشورات</b><p>'+esc(error.message||'حدث خطأ غير متوقع')+'</p><button type="button" class="luv-feed-login" id="luvFeedRetry">إعادة المحاولة</button></div>'}
  finally{loading=false}
 }
 async function likePost(button){
  const el=host(),post=el?._posts?.get(button.dataset.feedLike);if(!post)return;
  if(!currentUser){$('#accountBtn')?.click();return}
  button.disabled=true;
  const liked=!!post.liked;
  const result=liked
   ?await db.from('post_likes').delete().eq('post_id',post.id).eq('user_id',currentUser.id)
   :await db.from('post_likes').insert({post_id:post.id,user_id:currentUser.id});
  if(result.error){console.warn(result.error);toast('تعذر تحديث الإعجاب');button.disabled=false;return}
  post.liked=!liked;post.stats.likes=Math.max(0,post.stats.likes+(liked?-1:1));
  button.classList.toggle('active',post.liked);button.setAttribute('aria-pressed',String(post.liked));button.disabled=false;
  const cardEl=button.closest('.luv-feed-card');cardEl.querySelector('[data-stat-likes]').textContent=formatCount(post.stats.likes);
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
 function openComments(id){
  const post=host()?._posts?.get(id);if(!post)return;
  if(!window.LuvoraPosts?.openPost){toast('عارض المنشورات غير جاهز، أعد تحميل الصفحة.');return}
  window.LuvoraPosts.openPost(post);
 }
 async function openMore(id){
  const post=host()?._posts?.get(id);if(!post)return;
  if(!window.LuvoraPosts?.openPostAndMenu){toast('قائمة المنشور غير جاهزة، أعد تحميل الصفحة.');return}
  await window.LuvoraPosts.openPostAndMenu(post);
 }
 function handleClick(event){
  const retry=event.target.closest('#luvFeedRetry');if(retry){loadFeed();return}
  const login=event.target.closest('#luvFeedLogin');if(login){$('#accountBtn')?.click();return}
  const more=event.target.closest('[data-feed-more]');if(more){openMore(more.dataset.feedMore);return}
  const like=event.target.closest('[data-feed-like]');if(like){likePost(like);return}
  const comment=event.target.closest('[data-open-comments]');if(comment){openComments(comment.dataset.openComments);return}
  const share=event.target.closest('[data-feed-share]');if(share){sharePost(share);return}
  const expand=event.target.closest('[data-see-more]');if(expand){const p=expand.parentElement.querySelector('[data-feed-copy]');p?.classList.toggle('is-collapsed');expand.textContent=p?.classList.contains('is-collapsed')?'عرض المزيد':'عرض أقل'}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  host()?.addEventListener('click',handleClick);
  $('#luvFeedRefresh')?.addEventListener('click',loadFeed);
  document.addEventListener('luvora:feed-refresh',loadFeed);
  loadFeed();
  $('#luvPostViewer')?.addEventListener('close',loadFeed);
 });
 // Keep the examples available for a deliberate visual preview without polluting live feeds.
 window.LuvoraNewsFeed={refresh:loadFeed,demoPosts:demoPosts};
})();