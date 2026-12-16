(()=>{
 const cfg=window.LUVORA_CONFIG||{};
 if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!window.supabase)return;
 const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 db.auth.getUser().then(({data})=>{
  if(!data?.user)return;
  const nav=document.querySelector('.top nav');
  const messagesLink=nav?.querySelector('a[aria-label="الرسائل"][href="inbox.html"]');
  if(messagesLink){
   messagesLink.classList.add('luvora-messages-link');
   let badge=messagesLink.querySelector('.luvora-unread-badge');
   if(!badge){badge=document.createElement('span');badge.className='luvora-unread-badge';badge.setAttribute('aria-live','polite');badge.setAttribute('aria-atomic','true');messagesLink.append(badge)}
   const refreshUnread=async()=>{
    const {count,error}=await db.from('direct_messages').select('id',{count:'exact',head:true}).eq('recipient_id',data.user.id).is('read_at',null).is('deleted_at',null);
    if(error)return;
    const total=count||0;
    badge.textContent=total>99?'99+':String(total);
    badge.classList.toggle('is-visible',total>0);
    messagesLink.setAttribute('aria-label',total?'الرسائل، '+total+' غير مقروءة':'الرسائل');
    messagesLink.title=total?'الرسائل ('+total+' غير مقروءة)':'الرسائل';
   };
   refreshUnread();
   db.channel('luvora-home-unread-'+data.user.id)
    .on('postgres_changes',{event:'*',schema:'public',table:'direct_messages',filter:'recipient_id=eq.'+data.user.id},refreshUnread)
    .subscribe();
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshUnread()});
  }
  if(nav&&!document.querySelector('[data-luvora-chat-link]')){
   const a=document.createElement('a');a.href='inbox.html';a.className='ghost';a.dataset.luvoraChatLink='1';a.textContent='المحادثات';a.setAttribute('aria-label','المحادثات');nav.prepend(a);
  }
  const card=document.querySelector('#publicProfileCard');
  if(card&&!card.querySelector('[data-luvora-message-user]')){
   const add=()=>{
    const username=document.querySelector('#publicUsername')?.textContent?.trim().replace(/^@/,'');
    if(!username)return;
    const btn=document.createElement('a');btn.href='chat.html?username='+encodeURIComponent(username);btn.className='btn';btn.dataset.luvoraMessageUser='1';btn.textContent='✉ مراسلة';
    const actions=document.createElement('div');actions.className='profile-quick-actions';actions.append(btn);card.append(actions);
   };
   if(!card.classList.contains('hidden'))add();
   else new MutationObserver((records,obs)=>{if(!card.classList.contains('hidden')){add();obs.disconnect()}}).observe(card,{attributes:true,attributeFilter:['class']});
  }
 });
})();