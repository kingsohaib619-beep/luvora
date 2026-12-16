(()=>{
 const cfg=window.LUVORA_CONFIG||{};
 if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!window.supabase)return;
 const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 db.auth.getUser().then(({data})=>{
  if(!data?.user)return;
  const nav=document.querySelector('.top nav');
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