(()=>{
'use strict';
const cfg=window.LUVORA_CONFIG||{},sb=window.supabase;
if(!sb||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY)return;
const db=sb.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
const status=(msg,bad=false)=>{const e=$('bybitDemoStatus');if(e){e.textContent=msg;e.classList.toggle('is-error',bad)}};
const testBtn=$('bybitDemoTest');
if(testBtn)testBtn.addEventListener('click',async()=>{
 testBtn.disabled=true;testBtn.textContent='جارٍ اختبار الاتصال…';
 status('نتحقق من اتصال Bybit Demo وبيانات الحساب. لن يتم تنفيذ أي صفقة.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'connection_test'}});
  if(error){let msg=error.message||'تعذر الاتصال';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok||!data?.connected)throw new Error(data?.error||'لم ينجح الاتصال');
  status('تم الاتصال بنجاح ببيئة Bybit Demo. نوع الحساب: '+(data.accountType||'UNIFIED')+'. لم يتم تنفيذ أي صفقة.');
  if($('bybitDemoState')){$('bybitDemoState').textContent='متصل بالحساب التجريبي';$('bybitDemoState').classList.add('is-connected')}
 }catch(e){status('فشل اختبار الاتصال: '+e.message,true);if($('bybitDemoState')){$('bybitDemoState').textContent='غير متصل';$('bybitDemoState').classList.remove('is-connected')}}
 finally{testBtn.disabled=false;testBtn.textContent='اختبار اتصال Bybit Demo'}
});
const scanBtn=$('bybitDemoScan'),results=$('bybitDemoResults');
function renderScan(data){
 if(!results)return;
 results.replaceChildren();
 const summary=document.createElement('p');
 summary.className='ai-status';
 summary.textContent='تم تحليل '+data.scanned+' زوجاً عبر Spot وUSDT Futures. إشارات مرشحة: '+data.signals+'. لا توجد أوامر منفذة.';
 results.appendChild(summary);
 const list=document.createElement('div');list.className='ai-bots-list';
 const items=(data.results||[]).filter(x=>x.signal!=='hold');
 if(!items.length){const empty=document.createElement('p');empty.textContent='لم تظهر حالياً إشارات تستوفي شروط الاستراتيجية.';list.appendChild(empty)}
 items.forEach(item=>{
  const card=document.createElement('article');card.className='ai-bot-card';
  const heading=document.createElement('strong');heading.textContent=item.symbol+' · '+(item.market==='spot'?'Spot':'USDT Futures');
  const signal=document.createElement('span');signal.textContent=item.signal==='long'?'شراء محتمل': 'بيع محتمل';signal.className='secure-pill';
  const details=document.createElement('p');details.textContent='السعر: '+item.lastPrice+' | RSI: '+item.rsi14+' | EMA 9: '+item.ema9+' | EMA 21: '+item.ema21;
  const note=document.createElement('small');note.textContent=item.reason+' — إطار ساعة واحدة';
  card.append(heading,signal,details,note);list.appendChild(card);
 });
 results.appendChild(list);
 if(data.errors?.length){const warn=document.createElement('p');warn.className='ai-status is-error';warn.textContent='تعذر تحليل بعض الأزواج: '+data.errors.length;results.appendChild(warn)}
}
if(scanBtn)scanBtn.addEventListener('click',async()=>{
 scanBtn.disabled=true;scanBtn.textContent='جارٍ تحليل السوق…';
 status('يتم فحص أعلى 10 أزواج USDT من حيث السيولة في كل سوق. هذه قراءة وتحليل فقط، دون تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'scan_market'}});
  if(error){let msg=error.message||'تعذر تحليل السوق';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'فشل تحليل السوق');
  renderScan(data);
  status('اكتمل التحليل وحُفظت النتائج في سجل المتداول. لم يتم تنفيذ أي صفقة.');
 }catch(e){status('تعذر تحليل السوق: '+e.message,true)}
 finally{scanBtn.disabled=false;scanBtn.textContent='تحليل أفضل 10 أزواج لكل سوق'}
});

const paperBtn=$('bybitPaperRun');
if(paperBtn)paperBtn.addEventListener('click',async()=>{
 paperBtn.disabled=true;paperBtn.textContent='جارٍ تحديث المحاكاة…';
 status('يتم تحديث الصفقات الافتراضية ومراقبة وقف الخسارة والهدف. لا يتم إرسال أي أوامر إلى Bybit.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_simulation'}});
  if(error){let msg=error.message||'تعذرت المحاكاة';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'فشلت المحاكاة');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='المحاكاة الورقية: صفقات جديدة '+(data.opened?.length||0)+'، صفقات مغلقة '+(data.closed?.length||0)+'، صفقات مفتوحة '+(data.openPositions||0)+'. أوامر حقيقية: 0.';
   results.prepend(panel);
   (data.opened||[]).forEach(item=>{const row=document.createElement('p');row.textContent='تم فتح محاكاة '+item.symbol+' ('+(item.market==='spot'?'Spot':'Futures')+') — دخول '+item.entryPrice+' — وقف '+item.stopLoss+' — هدف '+item.takeProfit;results.prepend(row)});
   (data.closed||[]).forEach(item=>{const row=document.createElement('p');row.textContent='إغلاق افتراضي '+item.symbol+' — '+(item.outcome==='win'?'نتيجة إيجابية':item.outcome==='loss'?'نتيجة سلبية':'تعادل')+' — '+item.pnlPercent+'%';results.prepend(row)});
  }
  status('تم تحديث المحاكاة الورقية بنجاح. لا توجد أي صفقات فعلية أو أوامر مرسلة.');
 }catch(e){status('تعذرت المحاكاة الورقية: '+e.message,true)}
 finally{paperBtn.disabled=false;paperBtn.textContent='تشغيل المحاكاة الورقية'}
});



const riskPreviewBtn=$('bybitRiskPreview');
if(riskPreviewBtn)riskPreviewBtn.addEventListener('click',async()=>{
 riskPreviewBtn.disabled=true;riskPreviewBtn.textContent='جارٍ حساب المخاطر…';
 status('نحسب المخاطر والكميات من بيانات Bybit Demo. قراءة فقط؛ لن تُرسل أوامر.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'risk_preview'}});
  if(error){let msg=error.message||'تعذر حساب المخاطر';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'فشل حساب المخاطر');
  if(results){
   results.replaceChildren();
   const bal=document.createElement('p');bal.className='ai-status';
   bal.textContent='Equity: '+data.balance?.equityUsd+' USD | المتاح: '+data.balance?.availableUsd+' USD | USDT المتاح لـ Spot: '+data.balance?.spotUsdtAvailable;
   results.appendChild(bal);
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='Demo فقط | مخاطرة الصفقة: '+(Number(data.safety?.riskPerTrade)*100)+'% | حد الخسارة اليومي: '+(Number(data.safety?.dailyLossLimit)*100)+'% | التداول موقوف: '+(data.safety?.tradingEnabled?'لا':'نعم')+' | وقف الطوارئ: '+(data.safety?.emergencyStop?'مفعّل':'غير مفعّل');
   results.appendChild(safety);
   (data.candidates||[]).forEach(item=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=item.symbol+' · '+(item.market==='spot'?'Spot':'USDT Futures')+' · '+(item.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=item.ok?'اجتاز الفحوص الأولية':'غير مؤهل';
    const detail=document.createElement('p');detail.textContent=(item.reason||'')+(item.quantity!==undefined?' | الكمية: '+item.quantity+' | الدخول: '+item.entryPrice+' | وقف: '+item.stopLoss+' | هدف: '+item.takeProfit:'');
    const costs=document.createElement('small');costs.textContent=item.quantity!==undefined?'المخاطرة المقدرة: '+item.estimatedRiskUsd+' USD | قيمة الصفقة: '+item.notionalUsd+' USD | الهامش التقريبي: '+item.estimatedMarginUsd+' USD | الرافعة: '+item.leverage+'x':'';
    card.append(title,state,detail,costs);results.appendChild(card);
   });
   const blockers=document.createElement('p');blockers.className='ai-status is-error';
   blockers.textContent='التنفيذ غير متاح حالياً: '+(data.blockers||[]).join(' — ');
   results.appendChild(blockers);
  }
  status('اكتمل حساب المخاطر للقراءة فقط. أوامر مرسلة: 0. التداول الآلي ما زال معطلاً.');
 }catch(e){status('تعذر حساب المخاطر: '+e.message,true)}
 finally{riskPreviewBtn.disabled=false;riskPreviewBtn.textContent='حساب المخاطر والكميات (قراءة فقط)'}
});

const preflightBtn=$('bybitExecutionPreflight');
if(preflightBtn)preflightBtn.addEventListener('click',async()=>{
 preflightBtn.disabled=true;preflightBtn.textContent='جارٍ فحص الجاهزية…';
 status('فحص قراءة فقط: الرصيد والصفقات والأوامر المفتوحة ومواصفات BTCUSDT. لن يتم إرسال أوامر تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'execution_preflight'}});
  if(error){let msg=error.message||'تعذر فحص الجاهزية';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة الفحص');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='فحص الجاهزية: '+data.checksPassed+'/'+data.checksTotal+' ناجح. البيئة: '+data.environment+'. أوامر مرسلة: 0. التنفيذ الآلي: غير مفعّل.';
   results.prepend(panel);
   (data.checks||[]).forEach(check=>{
    const row=document.createElement('div');row.className=check.ok?'ai-status':'ai-status is-error';
    const headline=document.createElement('strong');
    headline.textContent=(check.ok?'✓ ':'✕ ')+check.name+(check.error?': '+check.error:'')+
      (check.openPositions!==undefined?' — صفقات Futures مفتوحة: '+check.openPositions:'')+
      (check.openOrders!==undefined?' — أوامر مفتوحة: '+check.openOrders:'')+
      (check.symbol?' — '+check.symbol+' — '+(check.status||''):'');
    row.appendChild(headline);

    // Show the full protection audit inline: no hidden accordion or expand control.
    if(check.name==='spot_protection_audit'){
     const details=document.createElement('div');
     details.className='ai-status-detail';
     details.style.display='block';
     details.style.marginTop='8px';
     details.style.whiteSpace='normal';
     details.style.lineHeight='1.8';
     const lines=[];
     const add=(label,value)=>{
      if(value!==undefined&&value!==null&&value!=='')lines.push(label+': '+String(value));
     };
     add('سبب الفشل',check.reason||check.error||(check.checked===false?'لم يكتمل الفحص':'لم يتم التحقق من الحماية'));
     add('كمية SOL المملوكة للبوت',check.botOwnedQuantity);
     add('كمية SOL المغطاة بأمر الحماية',check.protectedQuantity);
     add('كمية SOL غير المغطاة',check.unprotectedQuantity);
     add('تغطية كامل الكمية',check.quantityFullyCovered===undefined?'—':(check.quantityFullyCovered?'نعم':'لا'));
     if(check.instrumentRules){
      const rules=check.instrumentRules;
      add('حالة تداول SOLUSDT',rules.status);
      add('دقة كمية SOL (basePrecision)',rules.basePrecision);
      add('الحد الأدنى لكمية الأمر',rules.minOrderQty);
      add('الحد الأدنى لقيمة الأمر',rules.minOrderAmt);
      add('أقصى كمية أمر Limit',rules.maxLimitOrderQty);
      add('أقصى كمية أمر Market',rules.maxMarketOrderQty);
      add('خطوة السعر',rules.priceTickSize);
     }
     if(check.residualDiagnostics){
      const dust=check.residualDiagnostics;
      add('سعر SOL الحالي وقت الفحص',dust.currentLastPrice);
      add('القيمة التقديرية للكمية غير المغطاة',dust.unprotectedEstimatedValue);
      add('الكمية أقل من الحد الأدنى',dust.belowMinOrderQty===undefined?'—':(dust.belowMinOrderQty?'نعم':'لا'));
      add('القيمة أقل من الحد الأدنى',dust.belowMinOrderAmount===undefined?'—':(dust.belowMinOrderAmount?'نعم':'لا'));
      add('تشخيص Dust غير قابل للتداول',dust.likelyNonTradableDust===undefined?'غير محسوم':(dust.likelyNonTradableDust?'مرجح — يحتاج مراجعة':'لا'));
     }
     if(check.walletSolSnapshot){
      const wallet=check.walletSolSnapshot;
      add('رصيد SOL في المحفظة',wallet.walletBalance);
      add('SOL المجمّد',wallet.locked);
      add('SOL المقترض',wallet.spotBorrow);
      add('المتاح التقديري في المحفظة',wallet.estimatedFree);
      add('المتاح للسحب حسب Bybit',wallet.availableToWithdraw);
     }
     add('سعر جني الربح المطلوب TP',check.expectedTakeProfit);
     add('سعر وقف الخسارة المطلوب SL',check.expectedStopLoss);
     if(check.takeProfitVerified!==undefined)add('حماية TP',check.takeProfitVerified?'تم التحقق':'غير متحققة');
     if(check.stopLossVerified!==undefined)add('حماية SL',check.stopLossVerified?'تم التحقق':'غير متحققة');
     if(check.parentOrder){
      const p=check.parentOrder;
      add('حالة أمر الشراء الأصلي',p.orderStatus);
      add('TP المسجل على الأمر الأصلي',p.takeProfit);
      add('SL المسجل على الأمر الأصلي',p.stopLoss);
      add('كمية التعبئة في الأمر الأصلي',p.cumExecQty);
     }else{
      add('الأمر الأصلي','لم يتم العثور على تفاصيله في سجل Bybit');
     }
     const active=Array.isArray(check.activeTpslOrders)?check.activeTpslOrders:[];
     add('عدد أوامر الحماية النشطة',active.length);
     if(active.length){
      active.forEach((order,index)=>{
       const parts=[
        'أمر حماية '+(index+1),
        'النوع: '+(order.stopOrderType||order.orderFilter||'غير محدد'),
        'الحالة: '+(order.orderStatus||'غير معروفة'),
        'سعر التفعيل: '+(order.triggerPrice??'—'),
        'الكمية: '+(order.qty??'—'),
        'الاتجاه: '+(order.side??'—')
       ];
       lines.push(parts.join(' | '));
      });
     }else{
      lines.push('لم يُعثر على أوامر TP/SL نشطة في نتائج Bybit.');
     }
     const openOrders=Array.isArray(check.spotOpenOrders)?check.spotOpenOrders:[];
     add('عدد أوامر Spot المفتوحة العامة',openOrders.length);
     if(openOrders.length){
      openOrders.forEach((order,index)=>{
       lines.push([
        'أمر Spot مفتوح '+(index+1),
        'ID: '+(order.orderId||'—'),
        'النوع: '+(order.orderType||order.orderFilter||'—'),
        'الحالة: '+(order.orderStatus||'—'),
        'الاتجاه: '+(order.side||'—'),
        'الكمية: '+(order.qty||'—'),
        'السعر: '+(order.price||'—'),
        'سعر التفعيل: '+(order.triggerPrice||'—'),
        'TP: '+(order.takeProfit||'—'),
        'SL: '+(order.stopLoss||'—'),
        'المتبقي: '+(order.leavesQty||'—'),
        'المنفذ: '+(order.cumExecQty||'—')
       ].join(' | '));
      });
     }else{
      lines.push('لا توجد أوامر Spot مفتوحة عامة لهذا الزوج.');
     }
     if(check.message)add('ملاحظة الفحص',check.message);
     details.textContent=lines.join(' | ');
     row.appendChild(details);
    }else if(check.reason||check.error||check.message){
     const detail=document.createElement('small');
     detail.style.display='block';
     detail.style.marginTop='6px';
     detail.textContent=check.reason||check.error||check.message;
     row.appendChild(detail);
    }
    results.prepend(row);
   });
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='الحماية: Demo فقط | التداول موقوف: '+(!data.safety?.tradingEnabled?'نعم':'لا')+
    ' | وقف الطوارئ: '+(data.safety?.emergencyStop?'مفعّل':'غير مفعّل')+
    ' | أقصى رافعة: '+data.safety?.maxFuturesLeverage+'x';
   results.prepend(safety);
  }
  status(data.ok?'اكتمل فحص القراءة فقط بنجاح. لا توجد أوامر تداول مرسلة.':'اكتمل الفحص مع عناصر تحتاج مراجعة. لم يتم إرسال أي أوامر.',!data.ok);
 }catch(e){status('فشل فحص الجاهزية: '+e.message,true)}
 finally{preflightBtn.disabled=false;preflightBtn.textContent='فحص جاهزية التنفيذ (قراءة فقط)'}
});


const safetyDryRunBtn=$('bybitSafetyDryRun');
if(safetyDryRunBtn)safetyDryRunBtn.addEventListener('click',async()=>{
 safetyDryRunBtn.disabled=true;safetyDryRunBtn.textContent='جارٍ اختبار الحماية…';
 status('اختبار داخلي للتوقيع وبناء أوامر محمية ومنع التكرار. لا يتصل الاختبار بواجهة إرسال الأوامر ولا يرسل أي صفقة.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'execution_safety_dry_run'}});
  if(error){let msg=error.message||'تعذر تشغيل الاختبار';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة الاختبار');
  if(results){
   const panel=document.createElement('div');panel.className=data.ok?'ai-status':'ai-status is-error';
   panel.textContent='اختبار الأمان: '+(data.ok?'اجتاز جميع الاختبارات الداخلية':'هناك اختبارات لم تجتز')+' | أوامر مرسلة: '+(data.ordersPlaced??0)+' | طلبات إلى Bybit: '+(data.exchangeRequestsSent??0);
   results.prepend(panel);
   (data.tests||[]).forEach(t=>{
    const row=document.createElement('p');row.className=t.passed?'ai-status':'ai-status is-error';
    row.textContent=(t.passed?'✓ ':'✕ ')+t.test+(t.note?' — '+t.note:'');
    results.prepend(row);
   });
   (data.remainingBlockers||[]).forEach(t=>{const row=document.createElement('p');row.className='ai-status is-error';row.textContent='متبقي: '+t;results.appendChild(row)});
  }
  status(data.message||'انتهى اختبار الأمان دون إرسال أوامر.',!data.ok);
 }catch(e){status('فشل اختبار الأمان: '+e.message,true)}
 finally{safetyDryRunBtn.disabled=false;safetyDryRunBtn.textContent='اختبار أمان التنفيذ (دون أوامر)'}
});


const spotInventorySyncBtn=$('bybitSpotInventorySync');
if(spotInventorySyncBtn)spotInventorySyncBtn.addEventListener('click',async()=>{
 spotInventorySyncBtn.disabled=true;spotInventorySyncBtn.textContent='جارٍ تدقيق تعبئات Spot…';
 status('نقرأ تعبئات أوامر Demo السابقة فقط ونحدّث سجل ملكية البوت الداخلي. لن يتم إنشاء أو تعديل أو إلغاء أي أمر في Bybit.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'spot_inventory_sync'}});
  if(error){let msg=error.message||'تعذرت مزامنة سجل Spot';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة المزامنة');
  if(results){
   const panel=document.createElement('div');panel.className=data.ok?'ai-status':'ai-status is-error';
   panel.textContent='مزامنة ملكية Spot: أوامر مفحوصة '+data.intentsChecked+' | تعبئات مقروءة '+data.executionsSeen+' | أحداث جديدة في السجل '+data.executionsRecorded+' | أوامر مرسلة '+(data.exchangeOrdersSent??0)+'.';
   results.prepend(panel);
   (data.reports||[]).forEach(report=>{
    const row=document.createElement('p');row.className='ai-status';
    row.textContent='Bybit — '+report.symbol+' / '+report.side+' | الحالة: '+(report.exchangeStatus||'لم يُعثر على أمر')+' | تعبئات: '+(report.exchangeExecutions??0);
    results.prepend(row);
   });
   Object.entries(data.inventoryBySymbol||{}).forEach(([symbol,qty])=>{
    const row=document.createElement('p');row.className='ai-status';row.textContent='رصيد يملكه البوت فقط — '+symbol+': '+qty;results.prepend(row);
   });
   (data.errors||[]).forEach(message=>{const row=document.createElement('p');row.className='ai-status is-error';row.textContent='حاجز حماية: '+message;results.prepend(row)});
  }
  status(data.message||'اكتملت مزامنة تعبئات Spot دون إرسال أوامر.',!data.ok);
 }catch(e){status('تعذرت مزامنة سجل Spot: '+e.message,true)}
 finally{spotInventorySyncBtn.disabled=false;spotInventorySyncBtn.textContent='مزامنة تعبئات Spot من Bybit (دون أوامر)'}
});


const emergencyCloseDryRunBtn=$('bybitEmergencyCloseDryRun');
if(emergencyCloseDryRunBtn)emergencyCloseDryRunBtn.addEventListener('click',async()=>{
 emergencyCloseDryRunBtn.disabled=true;emergencyCloseDryRunBtn.textContent='جارٍ محاكاة الإغلاق…';
 status('نراجع كمية SOL المملوكة للبوت والرصيد الحر وأوامر الحماية من خلال القراءة فقط. لن نلغي الحماية ولن نرسل أمر بيع.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'emergency_close_dry_run'}});
  if(error){let msg=error.message||'تعذرت محاكاة الإغلاق';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة محاكاة الإغلاق');
  if(results){
   results.replaceChildren();
   const panel=document.createElement('div');panel.className=data.canPrepareClosePayload?'ai-status':'ai-status is-error';
   panel.textContent='محاكاة الإغلاق الطارئ — '+data.symbol+' | الكمية المملوكة للبوت: '+data.botOwnedQuantity+' SOL | المتاح الحر: '+data.walletFreeQuantity+' SOL | الكمية بعد التقريب: '+data.roundedBotOwnedCloseQuantity+' SOL | أوامر بيع مرسلة: 0.';
   results.appendChild(panel);
   const reconciliation=document.createElement('p');reconciliation.className='ai-status';
   reconciliation.textContent='مطابقة الملكية والحماية — كمية البوت المحجوزة فعلياً بأمر TP/SL المطابق: '+(data.botProtectionLockedQuantity??'—')+' SOL | الكمية غير المغطاة بالحماية: '+(data.botUnprotectedQuantity??'—')+' SOL | ما يغطيه الرصيد الحر من المتبقي: '+(data.freeBalanceCoverageForUnprotectedBotQuantity??'—')+' SOL | كمية غير محسوبة: '+(data.unaccountedBotQuantity??'—')+' SOL | المطابقة: '+(data.botInventoryReconciled?'متطابقة':'تحتاج مراجعة');
   results.appendChild(reconciliation);
   const detail=document.createElement('p');detail.className='ai-status';
   detail.textContent='السعر المرجعي: '+data.estimatedLastPrice+' USDT | القيمة التقديرية: '+data.estimatedCloseValueUsdt+' USDT | Dust المتبقي: '+data.dustQuantityAfterRounding+' SOL | أوامر Spot المفتوحة: '+data.activeSpotOrders+' | أوامر حماية نشطة: '+(data.activeProtectionOrders?.length||0);
   results.appendChild(detail);
   const rules=document.createElement('p');rules.className='ai-status';
   rules.textContent='قواعد Bybit — الحد الأدنى للكمية: '+data.minOrderQty+' | الحد الأدنى للقيمة: '+data.minOrderAmt+' USDT | خطوة الكمية: '+data.quantityStep+' | أقصى Market: '+data.maxMarketOrderQty;
   results.appendChild(rules);
   (data.tests||[]).forEach(t=>{
    const row=document.createElement('p');row.className=t.passed?'ai-status':'ai-status is-error';
    row.textContent=(t.passed?'✓ ':'✕ ')+t.test+(t.detail?' — '+t.detail:'');
    results.appendChild(row);
   });
   (data.blockers||[]).forEach(message=>{
    const row=document.createElement('p');row.className='ai-status is-error';row.textContent='حاجز حماية: '+message;results.appendChild(row);
   });
   if(data.activeProtectionOrders?.length){
    const note=document.createElement('p');note.className='ai-status';
    note.textContent='أوامر الحماية الحالية لم تُلغَ ولم تُعدّل. لا تحاول إغلاق الصفقة يدويًا من هذا الاختبار.';
    results.appendChild(note);
   }
  }
  status(data.message||'انتهت محاكاة الإغلاق دون إرسال أوامر.',!data.canPrepareClosePayload);
 }catch(e){status('تعذرت محاكاة الإغلاق الطارئ: '+e.message,true)}
 finally{emergencyCloseDryRunBtn.disabled=false;emergencyCloseDryRunBtn.textContent='محاكاة الإغلاق الطارئ (قراءة فقط)'}
});

const bybitDemoTestOrderBtn=$('bybitDemoTestOrder');
if(bybitDemoTestOrderBtn)bybitDemoTestOrderBtn.addEventListener('click',async()=>{
 bybitDemoTestOrderBtn.disabled=true;bybitDemoTestOrderBtn.textContent='جارٍ فحص بوابة التنفيذ…';
 status('اختبار واحد فقط: BTCUSDT Spot بحد أقصى 10 USDT على Demo. نجري فحوص الرصيد والمخاطر أولاً، ثم يُستهلك تصريح أحادي الاستخدام وتُعاد حماية التداول تلقائياً قبل إرسال الطلب.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'demo_spot_test_order'}});
  if(error){let msg=error.message||'تعذر فحص أمر Demo';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة مسار الاختبار');
  if(results){
   const panel=document.createElement('div');panel.className=data.ok?'ai-status':'ai-status is-error';
   panel.textContent=data.ok
    ?'تم قبول أمر Demo من Bybit: '+data.symbol+' | القيمة المستهدفة: '+data.fixedQuoteBudgetUsd+' USDT | الحالة: '+(data.exchangeStatus||'بانتظار المطابقة')+' | التعبئات المقروءة: '+(data.executionsSeen||0)+'.'
    :'لم يُرسل أي أمر: '+(data.reason||data.message||'بوابة التنفيذ مغلقة')+' | البيئة: '+(data.environment||'غير مؤكدة')+'.';
   results.prepend(panel);
  }
  status(data.message||'انتهى فحص أمر Demo.',!data.ok);
 }catch(e){status('تعذر اختبار أمر Demo: '+e.message,true)}
 finally{bybitDemoTestOrderBtn.disabled=false;bybitDemoTestOrderBtn.textContent='اختبار أمر Demo بقيمة 10 USDT'}
});

const historyBtn=$('bybitPaperHistory');
if(historyBtn)historyBtn.addEventListener('click',async()=>{
 historyBtn.disabled=true;historyBtn.textContent='جارٍ تحميل السجل…';
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_history'}});
  if(error){let msg=error.message||'تعذر تحميل السجل';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'تعذر تحميل السجل');
  if(results){
   results.replaceChildren();
   const summary=document.createElement('div');summary.className='ai-status';
   summary.textContent='إحصائيات آخر 50 صفقة — مفتوحة: '+data.openCount+' | مغلقة: '+data.closedCount+' | رابحة: '+data.wins+' | خاسرة: '+data.losses+' | نسبة النجاح الصافية: '+data.winRate+'% | الربح/الخسارة الصافية: '+data.netPnlPercent+'% (الإجمالي قبل التكاليف: '+data.grossPnlPercent+'%) | الرسوم التقديرية: '+data.feesPercent+'% | الانزلاق التقديري: '+data.slippagePercent+'%. أوامر فعلية: 0.';
   results.appendChild(summary);
   const marketStats=document.createElement('div');marketStats.className='ai-bots-list';
   [['spot','Spot'],['linear','USDT Futures']].forEach(([key,label])=>{
    const s=data.byMarket?.[key]||{};
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=label+' — '+(s.closedCount||0)+' صفقة مغلقة';
    const detail=document.createElement('p');detail.textContent='مفتوحة: '+(s.openCount||0)+' | نسبة النجاح: '+(s.winRate||0)+'% | صافي النتيجة: '+(s.netPnlPercent||0)+'%';
    const costs=document.createElement('small');costs.textContent='إجمالي قبل التكاليف: '+(s.grossPnlPercent||0)+'% | الرسوم: '+(s.feesPercent||0)+'% | الانزلاق: '+(s.slippagePercent||0)+'%';
    card.append(title,detail,costs);marketStats.appendChild(card);
   });
   results.appendChild(marketStats);
   const list=document.createElement('div');list.className='ai-bots-list';
   (data.positions||[]).forEach(p=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=p.symbol+' · '+(p.market==='spot'?'Spot':'USDT Futures')+' · '+(p.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=p.status==='open'?'مفتوحة':'مغلقة';
    const details=document.createElement('p');details.textContent='الدخول المرجعي: '+p.entry_price+' | تنفيذ الدخول التقديري: '+(p.entry_fill_price??'—')+' | آخر سعر: '+p.last_price+' | وقف: '+p.stop_loss+' | هدف: '+p.take_profit;
    const result=document.createElement('small');result.textContent=p.status==='open'?'لم تُغلق بعد':('الخروج المرجعي: '+p.exit_price+' | تنفيذ الخروج التقديري: '+(p.exit_fill_price??'—')+' | الصافي: '+p.pnl_percent+'% | الإجمالي: '+(p.gross_pnl_percent??'—')+'% | الرسوم: '+(p.fees_percent??'—')+'% | الانزلاق: '+(p.slippage_percent??'—')+'% ('+(p.outcome==='win'?'رابحة':p.outcome==='loss'?'خاسرة':'تعادل')+')');
    card.append(title,state,details,result);list.appendChild(card);
   });
   if(!(data.positions||[]).length){const empty=document.createElement('p');empty.textContent='لا توجد صفقات في السجل بعد.';list.appendChild(empty)}
   results.appendChild(list);
  }
  status('تم تحميل سجل المحاكاة. جميع السجلات افتراضية ولا توجد أوامر مرسلة إلى Bybit.');
 }catch(e){status('تعذر تحميل سجل المحاكاة: '+e.message,true)}
 finally{historyBtn.disabled=false;historyBtn.textContent='سجل الصفقات والإحصائيات'}
});
})();