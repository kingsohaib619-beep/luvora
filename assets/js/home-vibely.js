/* Home header interactions for the Vibely-inspired Luvora feed */
(()=>{'use strict';
 const $=s=>document.querySelector(s);
 document.addEventListener('DOMContentLoaded',async()=>{
  const search=$('#userSearchForm'),toggle=$('#vibelySearchToggle'),input=$('#userSearchInput');
  toggle?.addEventListener('click',()=>{const open=search?.classList.toggle('vibely-search-open');if(open){search?.closest('.user-search-row')?.classList.add('is-open');input?.focus()}else search?.closest('.user-search-row')?.classList.remove('is-open')});
  if(!window.supabase||!window.LUVORA_CONFIG)return;
  try{
   const cfg=window.LUVORA_CONFIG,db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
   const {data:{user}}=await db.auth.getUser();if(!user)return;
   const {data:p}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').eq('id',user.id).maybeSingle();
   if(!p)return;
   const name=p.display_name||p.username||'Luvora';
   const nameEl=$('#vibelyHomeName'),avatar=$('#vibelyHomeAvatar');
   if(nameEl)nameEl.innerHTML=window.LuvoraBadges?window.LuvoraBadges.name(name,p):name;
   if(avatar){avatar.dataset.luvoraUserId=p.id;avatar.setAttribute('role','button');avatar.tabIndex=0}if(avatar&&p.avatar_url){const img=document.createElement('img');img.src=p.avatar_url;img.alt='';avatar.replaceChildren(img)}
   else if(avatar)avatar.textContent=(name.trim()[0]||'L').toUpperCase();
  }catch(error){console.warn('Home profile chip unavailable',error)}
 });
})();