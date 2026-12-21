(()=>{'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=id=>'profile.html?userId='+encodeURIComponent(id);
window.LuvoraUserAvatar={
 markup(user,content,className=''){const id=user?.id||'';return '<button type="button" class="luv-user-avatar '+esc(className)+'" data-luvora-user-id="'+esc(id)+'" aria-label="فتح الملف الشخصي" '+(!id?'disabled':'')+'>'+content+'</button>'},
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
document.addEventListener('error',e=>{const img=e.target;if(!(img instanceof HTMLImageElement)||!img.closest('[data-luvora-user-id]'))return;img.closest('[data-luvora-user-id]')?.classList.add('luv-user-avatar-unavailable')},true);
})();