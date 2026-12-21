/* Shared Luvora identity badges. Verification state must come from public_profiles. */
(()=>{'use strict';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const badge=user=>{
  if(!user)return '';
  if(user.is_admin===true||user.isAdmin===true)return '<span class="luv-verified-badge luv-verified-admin" title="المدير" aria-label="المدير"><svg viewBox="0 0 20 20" aria-hidden="true"><defs><linearGradient id="luvGoldBadgeShared" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd54f"/><stop offset="1" stop-color="#d4a017"/></linearGradient></defs><circle cx="10" cy="10" r="9" fill="url(#luvGoldBadgeShared)"/><path d="m5.6 10.2 2.8 2.7 6-6" fill="none" stroke="#382300" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  if(user.verified===true)return '<span class="luv-verified-badge luv-verified-user" title="حساب موثق" aria-label="حساب موثق"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#3b82f6"/><path d="m5.6 10.2 2.8 2.7 6-6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  return '';
 };
 window.LuvoraBadges=Object.freeze({badge,name:(value,user,className='')=>'<span class="luv-name-wrap '+esc(className)+'"><span class="luv-name-text">'+esc(value||'عضو Luvora')+'</span>'+badge(user)+'</span>',append:(element,user)=>{if(!element)return;element.querySelectorAll(':scope > .luv-verified-badge').forEach(x=>x.remove());const html=badge(user);if(html)element.insertAdjacentHTML('beforeend',html)}});
})();