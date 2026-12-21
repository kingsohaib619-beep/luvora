(()=> {
 const cfg=window.LUVORA_CONFIG||{};
 const ready=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
 const db=ready?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
 const $=s=>document.querySelector(s);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const toast=message=>{const node=$('#savedPostsToast');if(!node)return;node.textContent=message;node.classList.add('show');clearTimeout(node._timer);node._timer=setTimeout(()=>node.classList.remove('show'),2300)};
 async function init(){
  const host=$('#savedPostsGrid'),empty=$('#savedPostsEmpty'),status=$('#savedPostsStatus');
  if(!db){status.textContent='تعذر الاتصال بالخدمة حالياً.';return}
  const {data:{session}}=await db.auth.getSession();
  if(!session?.user){status.textContent='سجّل الدخول لعرض منشوراتك المحفوظة.';return}
  const {data:saves,error}=await db.from('saved_posts').select('id,post_id,created_at').eq('user_id',session.user.id).order('created_at',{ascending:false});
  if(error){status.textContent='تعذر تحميل المحفوظات: '+error.message;return}
  const rows=saves||[];
  if(!rows.length){empty.hidden=false;return}
  const ids=rows.map(x=>x.post_id);
  const {data:posts,error:postError}=await db.from('posts').select('id,author_id,post_type,content,media_url,media_type,created_at,original_post_id').in('id',ids);
  if(postError){status.textContent='تعذر تحميل المنشورات.';return}
  const postMap=new Map((posts||[]).map(x=>[x.id,x]));
  const authorIds=[...new Set((posts||[]).map(x=>x.author_id))];
  const {data:authors}=authorIds.length?await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',authorIds):{data:[]};
  const people=new Map((authors||[]).map(x=>[x.id,x]));
  host.innerHTML='';
  rows.forEach(save=>{
   const post=postMap.get(save.post_id);if(!post)return;
   const author=people.get(post.author_id)||{},name=author.display_name||author.username||'عضو Luvora';
   const avatar=window.LuvoraUserAvatar?.markup(author,author.avatar_url?'<img src="'+esc(author.avatar_url)+'" alt="">':'<span>♡</span>','saved-author-avatar')||'';
   const media=post.media_url?(post.media_type==='video'?'<video src="'+esc(post.media_url)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(post.media_url)+'" loading="lazy" alt="">'):'<div class="saved-text">'+esc(post.content||'منشور')+'</div>';
   const card=document.createElement('article');card.className='saved-post-card';card.innerHTML='<button type="button" class="saved-post-open" aria-label="فتح المنشور">'+media+'</button><div class="saved-post-meta">'+avatar+'<span>'+(window.LuvoraBadges?window.LuvoraBadges.name(name,author):esc(name))+'</span><button type="button" class="saved-post-remove" aria-label="إزالة من المحفوظات" title="إزالة من المحفوظات">♡</button></div>';
   card.querySelector('.saved-post-open').onclick=()=>window.LuvoraPosts?.openSharedPost(post.id);
   card.querySelector('.saved-post-remove').onclick=async ev=>{const button=ev.currentTarget;button.disabled=true;const {error}=await db.from('saved_posts').delete().eq('id',save.id).eq('user_id',session.user.id);if(error){toast('تعذر إزالة المنشور');button.disabled=false;return}card.remove();toast('تمت إزالة المنشور من المحفوظات');if(!host.children.length)empty.hidden=false};
   host.append(card);
  });
  if(!host.children.length)empty.hidden=false;
 }
 document.addEventListener('DOMContentLoaded',()=>init().catch(error=>{const status=$('#savedPostsStatus');if(status)status.textContent='حدث خطأ أثناء تحميل المحفوظات.';console.error(error)}));
})();