/* Luvora home bottom-sheet menu */
(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const openBtn=$('luvSettingsToggle'),sheet=$('luvMenuSheet'),overlay=$('luvMenuOverlay'),closeBtn=$('luvMenuClose');
 if(!openBtn||!sheet||!overlay)return;
 let startY=0,currentY=0,dragging=false;
 const open=()=>{overlay.classList.add('is-open');sheet.classList.add('is-open');document.body.classList.add('luv-menu-locked');openBtn.setAttribute('aria-expanded','true');sheet.setAttribute('aria-hidden','false');closeBtn?.focus()};
 const close=()=>{overlay.classList.remove('is-open');sheet.classList.remove('is-open');document.body.classList.remove('luv-menu-locked');openBtn.setAttribute('aria-expanded','false');sheet.setAttribute('aria-hidden','true');sheet.style.transform='';openBtn.focus()};
 openBtn.addEventListener('click',open);closeBtn?.addEventListener('click',close);overlay.addEventListener('click',close);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheet.classList.contains('is-open'))close()});
 sheet.addEventListener('touchstart',e=>{if(sheet.scrollTop===0){startY=e.touches[0].clientY;currentY=startY;dragging=true}}, {passive:true});
 sheet.addEventListener('touchmove',e=>{if(!dragging)return;currentY=e.touches[0].clientY;const delta=currentY-startY;if(delta>0&&sheet.scrollTop===0){sheet.style.transition='none';sheet.style.transform='translateY('+delta+'px)'}}, {passive:true});
 sheet.addEventListener('touchend',()=>{if(!dragging)return;dragging=false;sheet.style.transition='';if(currentY-startY>105)close();else sheet.style.transform=''});
 // Keep menu identity in sync with the signed-in profile.
 const setIdentity=(name,avatar)=>{const nameNode=$('luvMenuName'),avatarNode=$('luvMenuAvatar');if(nameNode)nameNode.textContent=name||'Soheyb';if(avatarNode){if(avatar){const img=document.createElement('img');img.src=avatar;img.alt='';avatarNode.replaceChildren(img)}else avatarNode.textContent=(name||'Soheyb').trim().charAt(0).toUpperCase()}};
 document.addEventListener('DOMContentLoaded',async()=>{
  setIdentity('Soheyb','');
  const cfg=window.LUVORA_CONFIG;if(!cfg?.SUPABASE_URL||!cfg?.SUPABASE_ANON_KEY||!window.supabase)return;
  try{const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);const {data:{user}}=await db.auth.getUser();if(!user)return;
   const {data:p}=await db.from('profiles').select('username,display_name,avatar_url').eq('id',user.id).maybeSingle();
   if(p)setIdentity(p.display_name||p.username||'Soheyb',p.avatar_url||'');
  }catch(err){console.warn('Menu profile unavailable',err)}
 });
 // Temporary destinations stay usable until real pages are connected.
 sheet.querySelectorAll('[data-menu-link]').forEach(link=>link.addEventListener('click',e=>{e.preventDefault();const target=link.dataset.menuLink;if(target&&target!=='#')location.href=target;else{const label=link.textContent.trim();if(window.showToast)window.showToast(label+' — قريباً');else console.info(label+' — قريباً')}close()}));
 $('luvMenuLogout')?.addEventListener('click',async()=>{const btn=$('luvMenuLogout');if(btn)btn.disabled=true;try{const cfg=window.LUVORA_CONFIG;if(!window.supabase||!cfg?.SUPABASE_URL||!cfg?.SUPABASE_ANON_KEY)throw new Error('خدمة تسجيل الدخول غير متاحة حالياً');const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);const {error}=await db.auth.signOut();if(error)throw error;location.replace('/login.html')}catch(err){console.error('Sign out failed',err);alert('تعذر تسجيل الخروج، حاول مرة أخرى.');if(btn)btn.disabled=false}});
})();
