(()=>{'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=id=>'profile.html?userId='+encodeURIComponent(id);
window.LuvoraUserAvatar={
 markup(user,content,className=''){const id=user?.id||'';if(!id)return content;return '<span class="luv-user-avatar '+esc(className)+'" data-luvora-user-id="'+esc(id)+'" role="button" tabindex="0" aria-label="فتح الملف الشخصي">'+content+'</span>'},
 link(user,content,className=''){return this.markup(user,content,className)},
 open(id){if(!id)return;location.href=url(id)}
};
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-luvora-user-id]');
 if(!target)return;
 const id=target.getAttribute('data-luvora-user-id');
 if(!id)return;
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 window.LuvoraUserAvatar.open(id);
},true);
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-luvora-user-id]')){e.preventDefault();e.stopPropagation();window.LuvoraUserAvatar.open(e.target.closest('[data-luvora-user-id]').getAttribute('data-luvora-user-id'))}},true);
document.addEventListener('error',e=>{const img=e.target;if(!(img instanceof HTMLImageElement)||!img.closest('[data-luvora-user-id]'))return;img.closest('[data-luvora-user-id]')?.classList.add('luv-user-avatar-unavailable')},true);
})();