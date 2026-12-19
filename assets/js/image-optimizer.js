/* Luvora client-side image optimization for user media (excluding profile avatar/cover). */
(()=>{'use strict';
 async function compressImage(file,options={}){
  if(!(file instanceof Blob)||!String(file.type||'').startsWith('image/'))return file;
  // Keep animated GIFs intact; canvas would flatten their animation.
  if(file.type==='image/gif'||/\.gif$/i.test(file.name||''))return file;
  const maxBytes=Number(options.maxBytes)||2*1024*1024;
  const maxDimension=Number(options.maxDimension)||2560;
  let bitmap=null,source=null,width=0,height=0,objectUrl=null;
  try{
   if(typeof createImageBitmap==='function'){
    bitmap=await createImageBitmap(file);source=bitmap;width=bitmap.width;height=bitmap.height;
   }else{
    objectUrl=URL.createObjectURL(file);
    const img=new Image();img.decoding='async';img.src=objectUrl;
    await img.decode();source=img;width=img.naturalWidth;height=img.naturalHeight;
   }
   if(!width||!height)return file;
   const scale=Math.min(1,maxDimension/Math.max(width,height));
   let w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
   // Avoid re-encoding small, already efficient images.
   if(file.size<=maxBytes&&scale===1)return file;
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:true});
   if(!ctx)return file;
   for(let pass=0;pass<5;pass++){
    canvas.width=w;canvas.height=h;ctx.clearRect(0,0,w,h);ctx.drawImage(source,0,0,w,h);
    for(const quality of [0.88,0.83,0.78,0.72,0.66]){
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
     if(!blob)continue;
     if(blob.size<=maxBytes){
      if(blob.size>=file.size&&file.size<=maxBytes)return file;
      const base=String(file.name||'image').replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,60)||'image';
      return new File([blob],base+'.webp',{type:'image/webp',lastModified:Date.now()});
     }
    }
    if(w<=960&&h<=960)break;
    w=Math.max(1,Math.round(w*0.82));h=Math.max(1,Math.round(h*0.82));
   }
   return file;
  }catch(error){console.warn('Luvora image optimization skipped:',error);return file}
  finally{bitmap?.close?.();if(objectUrl)URL.revokeObjectURL(objectUrl)}
 }
 window.LuvoraImageOptimizer=Object.freeze({compress:compressImage});
})();