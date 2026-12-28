'use strict'
const effects=(()=>{
 const modes=['None','Fade','Slide left','Slide right','Rise','Zoom','Spin','Wipe','Iris','Flash','Blur']
 const ink=document.createElement('canvas'),g=ink.getContext('2d',{willReadFrequently:true})
 const limit=x=>Math.max(0,Math.min(1,x))
 function keyPixels(data,color,tolerance,softness,spill){
  const rgb=parseInt(color.slice(1),16),r=rgb>>16,b=rgb&255,k=rgb>>8&255
  const targetU=-.169*r-.331*k+.5*b,targetV=.5*r-.419*k-.081*b
  for(let i=0;i<data.length;i+=4){
   const R=data[i],G=data[i+1],B=data[i+2]
   const u=-.169*R-.331*G+.5*B-targetU,v=.5*R-.419*G-.081*B-targetV
   const a=limit((Math.sqrt(u*u+v*v)-tolerance)/Math.max(1,softness))
   data[i+3]*=a*a*(3-2*a)
   if(k>r&&k>b)data[i+1]-=Math.max(0,G-Math.max(R,B))*spill*(1-a*.75)
   if(b>r&&b>k)data[i+2]-=Math.max(0,B-Math.max(R,G))*spill*(1-a*.75)
  }
 }
 function keyed(c,m,w,h){
  const scale=Math.min(1,1920/Math.max(w,h))
  const W=Math.max(1,Math.round(w*scale)),H=Math.max(1,Math.round(h*scale))
  if(ink.width!==W||ink.height!==H){ink.width=W;ink.height=H}
  g.clearRect(0,0,W,H);g.drawImage(m,0,0,W,H)
  const img=g.getImageData(0,0,W,H)
  keyPixels(img.data,c.keyColor||'#00ff00',c.tolerance??45,c.softness??30,(c.spill??60)/100)
  g.putImageData(img,0,0)
  return ink
 }
 function transition(ctx,c,t,w,h){
  const len=Math.min(c.transitionTime||.45,c.length/2)
  const entering=t<len,raw=limit((entering?t:c.length-t)/len)
  const mode=entering?c.enter:c.exit,x=1-raw,u=x*x
  if(!mode||mode==='None'||raw===1)return ''
  if(mode==='Fade')ctx.globalAlpha*=raw
  if(mode==='Slide left')ctx.translate((entering?1:-1)*w*u,0)
  if(mode==='Slide right')ctx.translate((entering?-1:1)*w*u,0)
  if(mode==='Rise')ctx.translate(0,h*u*(entering?1:-1))
  if(mode==='Zoom'||mode==='Spin'){
   const z=mode==='Zoom'?1+.4*u:1-.7*u
   ctx.translate(w/2,h/2);ctx.scale(z,z);if(mode==='Spin')ctx.rotate(u*Math.PI)
   ctx.translate(-w/2,-h/2);ctx.globalAlpha*=raw
  }
  if(mode==='Wipe'||mode==='Iris'){
   ctx.beginPath()
   if(mode==='Iris')ctx.arc(w/2,h/2,raw*Math.hypot(w,h)/2,0,Math.PI*2)
   else ctx.rect(entering?0:w*(1-raw),0,w*raw,h)
   ctx.clip()
  }
  if(mode==='Flash')return 'brightness('+(1+4*u)+') '
  if(mode==='Blur'){ctx.globalAlpha*=raw;return 'blur('+h*.014*u+'px) '}
  return ''
 }
 function title(ctx,c,t,w,h){
  const size=h*(c.fontSize??7.5)/100
  ctx.font=(c.bold===false?'400 ':'700 ')+size+'px "'+(c.font||'CP-poppins')+'", "Nirmala UI",sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle'
  const anim=c.animation,progress=limit(t/Math.min(c.length,c.animationTime||.6))
  if(anim==='Pop'||anim==='Bounce'){
   const scale=1-Math.exp(-5*progress)*Math.cos(progress*(anim==='Pop'?5:13))
   ctx.scale(scale,scale)
  }else if(anim==='Float')ctx.translate(0,-Math.sin(t*4)*size*.15)
  else if(anim==='Pulse'){const z=1+.06*Math.sin(t*6);ctx.scale(z,z)}
  const all=c.name.split('\n'),letters=Array.from(c.name)
  const shown=anim==='Typewriter'?letters.slice(0,Math.ceil(progress*letters.length)).join(''):c.name
  const ratio=Math.min(1,w*.9/Math.max(1,...all.map(line=>ctx.measureText(line).width)))
  ctx.scale(ratio,ratio)
  shown.split('\n').forEach((line,i)=>{
   const y=(i-(all.length-1)/2)*size*1.24
   if(c.plate){
    ctx.fillStyle=c.plateColor||'#14151a'
    const width=ctx.measureText(line).width+size*.45
    ctx.beginPath();ctx.roundRect(-width/2,y-size*.61,width,size*1.22,size*.14);ctx.fill()
   }
   ctx.save()
   ctx.shadowColor=c.glow?c.color:'#000a'
   ctx.shadowBlur=c.glow?size*.45:(c.shadow===false?0:size*.12)
   ctx.fillStyle=c.color
   if(c.outline){ctx.lineJoin='round';ctx.strokeStyle=c.strokeColor||'#000000';ctx.lineWidth=c.outline*size/100;ctx.strokeText(line,0,y)}
   ctx.fillText(line,0,y);ctx.restore()
  })
 }
 return {keyed,keyPixels,transition,title,modes}
})()
