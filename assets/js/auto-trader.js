(()=>{
'use strict';
const cfg=window.LUVORA_CONFIG||{},sb=window.supabase;
if(!sb||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY)return;
const db=sb.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
if(!$('autoStart'))return;
const names={pending:'قيد التنفيذ',open:'مفتوحة',closed:'مغلقة',cancelled:'ملغاة'};
let filled=false;
async function call(body){
 const {data,error}=await db.functions.invoke('bybit-auto-trader',{body});
 if(error){let msg=error.message;try{msg=(await error.context.json()).error||msg}catch{}throw new Error(msg)}
 if(!data?.ok)throw new Error(data?.error||'تعذر تنفيذ الطلب');
 return data;
}
function show(d){
 const c=d.config;
 if(!filled){$('autoTarget').value=c.daily_target;$('autoAmount').value=c.trade_usdt;$('autoLoss').value=c.daily_max_loss;filled=true}
 $('autoState').textContent=c.enabled?'يعمل':'متوقف';
 $('autoStatus').textContent='ربح اليوم المغلق: '+Number(d.todayPnl).toFixed(3)+' USDT | '+(c.last_message||'لم تبدأ أي دورة بعد');
 $('autoTrades').replaceChildren(...d.trades.map(t=>{const p=document.createElement('p');p.textContent=t.symbol+' — '+(names[t.status]||t.status)+(t.pnl!==null?' — '+Number(t.pnl).toFixed(3)+' USDT':'')+(t.reason?' — '+t.reason:'');return p}));
}
async function run(body,btn){
 if(btn)btn.disabled=true;
 try{show(await call(body))}catch(e){$('autoStatus').textContent='خطأ: '+e.message}
 finally{if(btn)btn.disabled=false}
}
$('autoStart').addEventListener('click',e=>run({action:'start',daily_target:$('autoTarget').value,trade_usdt:$('autoAmount').value,daily_max_loss:$('autoLoss').value},e.currentTarget));
$('autoStop').addEventListener('click',e=>run({action:'stop'},e.currentTarget));
run({action:'status'});
setInterval(()=>{if(!document.hidden)run({action:'status'})},60000);
})();
