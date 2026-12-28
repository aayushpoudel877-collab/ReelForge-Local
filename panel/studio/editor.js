'use strict'
const $=id=>document.getElementById(id), api=window.studio
const canvas=$('screen'),ctx=canvas.getContext('2d',{willReadFrequently:true}),layer=document.createElement('canvas')
const lanes=['Titles','Overlay','Video','Audio 1','Audio 2',...Array.from({length:8},(_,i)=>'Element '+(i+1))]
const audioLane=n=>n===3||n===4, depth=n=>n>=5?2-(n-4)/9:n
const el=(tag,text='',cls='')=>{let n=document.createElement(tag);n.textContent=text;n.className=cls;return n}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),id=()=>crypto.randomUUID()
let p={version:1,clips:[],words:[],ratio:'9:16',quality:'1080p',fps:30,preset:0,cy:74,cs:100}
let time=0,selected,playing=false,origin=0,renderer,groups=[],cancelled=false,dirty=false
const bin=new Map(),players=new Map(),undo=[],redo=[]
const end=c=>c.start+c.length,total=()=>Math.max(0,...p.clips.map(end),p.words.at(-1)?.e||0)
const current=()=>p.clips.find(c=>c.id===selected)
const step=()=>1/p.fps,zoom=()=>+$('zoom').value
const fmt=t=>[Math.floor(t/60),Math.floor(t%60),Math.floor((t%1)*p.fps)].map(x=>String(x).padStart(2,'0')).join(':')
function warn(e){console.error(e);if(!api.verify)alert(String(e.message||e).slice(-1100))}
window.onunhandledrejection=e=>warn(e.reason)
window.onbeforeunload=e=>{if(!api.verify&&dirty&&!confirm('Close without saving recent changes?'))e.returnValue=false}
function stop(){
  playing=false
  $('play').textContent='▶'
  for(const m of players.values())m.pause?.()
}
function remember(){
  stop();dirty=true;undo.push(JSON.stringify(p));redo.length=0
  if(undo.length>60)undo.shift()
}
function historyMove(from,to){
  if(!from.length)return
  stop();dirty=true;to.push(JSON.stringify(p));p=JSON.parse(from.pop());refresh()
}
function dimensions(){
  const [w,h]=p.ratio.split(':').map(Number),s=parseInt(p.quality)/Math.min(w,h)
  return [w,h].map(n=>2*Math.round(n*s/2))
}
function captions(){
  const style={...Styles.PRESETS[p.preset],y:p.cy/100}
  style.size*=p.cs/100
  groups=Captions.group(p.words,style.layout==='one'?1:style.max)
  renderer=Render.make(groups,style,canvas.width,canvas.height)
}
function source(c){
  if(players.has(c.id))return players.get(c.id)
  const m=el(c.type==='image'?'img':c.type)
  m.src=bin.get(c.path).url
  if(c.type!=='image'){m.preload='auto';m.onseeked=m.onloadeddata=()=>{if(!playing&&!$('busy').open)draw()}}
  else m.onload=()=>draw()
  m.onerror=()=>{$('status').textContent='Unsupported media · '+c.name}
  players.set(c.id,m);return m
}
function ready(m,event){
  return new Promise((resolve,reject)=>{
    const finish=e=>{clearTimeout(timer);m.removeEventListener(event,finish);m.removeEventListener('error',finish)
      if(e?.type===event)resolve();else reject(Error('Could not decode media. Convert to H.264 / AAC and retry.'))}
    const timer=setTimeout(finish,15000)
    m.addEventListener(event,finish);m.addEventListener('error',finish)
  })
}
function active(c){return time>=c.start&&time<end(c)}
function opacity(c){
  return c.fade?clamp(Math.min(time-c.start,end(c)-time)/Math.min(c.fade,c.length/2),0,1):1
}
function sync(){
  for(const c of p.clips){
    if(c.type==='text')continue
    if(!active(c)){players.get(c.id)?.pause?.();continue}
    const m=source(c)
    if(c.type==='image')continue
    const pos=c.from+(time-c.start)*c.speed
    if(Math.abs(m.currentTime-pos)>(playing?.095:.0001))m.currentTime=pos
    m.playbackRate=c.speed;m.volume=c.volume*opacity(c)
    if(playing&&m.paused&&!m.error)m.play().catch(()=>{})
  }
}
function draw(){
  const w=canvas.width,h=canvas.height
  ctx.fillStyle='#000';ctx.fillRect(0,0,w,h)
  for(const c of [...p.clips].sort((a,b)=>depth(b.lane)-depth(a.lane)||a.start-b.start)){
    if(!active(c)||c.type==='audio')continue
    ctx.save()
    ctx.globalAlpha=opacity(c)*c.opacity/100
    const transitionFilter=effects.transition(ctx,c,time-c.start,w,h)
    ctx.translate(w*c.x/100,h*c.y/100)
    ctx.rotate(c.rotation*Math.PI/180)
    const scale=c.scale/100*(1+c.motion/100*((time-c.start)/c.length))
    ctx.scale(c.flip?-scale:scale,scale)
    if(c.type==='text'){
      ctx.filter=transitionFilter.trim()||'none'
      effects.title(ctx,c,time-c.start,w,h)
    }else{
      const m=source(c),mw=m.videoWidth||m.naturalWidth,mh=m.videoHeight||m.naturalHeight
      if(mw&&mh&&(m.readyState===undefined||m.readyState>=2)){
        const factor=(c.cover?Math.max:Math.min)(w/mw,h/mh)
        ctx.filter=transitionFilter+'brightness('+c.brightness+'%) contrast('+c.contrast+'%) saturate('+c.saturation+'%) hue-rotate('+c.hue+'deg) blur('+c.blur*h/1080+'px)'
        ctx.drawImage(c.keyed?effects.keyed(c,m,mw,mh):m,-mw*factor/2,-mh*factor/2,mw*factor,mh*factor)
      }
    }
    ctx.restore()
  }
  if(renderer&&p.words.length){
    renderer.draw(layer.getContext('2d'),renderer.ops(time))
    ctx.drawImage(layer,0,0)
  }
}
function seek(t){
  time=clamp(t,0,total());sync();draw()
  $('clock').textContent=fmt(time)+' / '+fmt(total())
  $('head').style.left=time*zoom()+'px'
  const box=$('scroll')
  if(playing&&(time*zoom()>box.scrollLeft+box.clientWidth-8||time*zoom()<box.scrollLeft))box.scrollLeft=time*zoom()
}
function tick(){
  if(!playing)return
  seek((performance.now()-origin)/1000)
  if(time>=total())stop();else requestAnimationFrame(tick)
}
function play(){
  if(playing)return stop()
  if(time>=total())time=0
  origin=performance.now()-1000*time;playing=true;$('play').textContent='Ⅱ';tick()
}
function fresh(asset,lane,start){
  return {id:id(),path:asset.path,name:asset.name,type:asset.type,audio:asset.audio,duration:asset.duration,
    start,lane,length:asset.duration,from:0,speed:1,volume:1,fade:0,x:50,y:50,scale:100,rotation:0,
    opacity:100,brightness:100,contrast:100,saturation:100,blur:0,hue:0,flip:false,cover:false,motion:0,color:'#ffffff'}
}
function append(a,lane=a.type==='audio'?3:a.type==='text'?0:2,start){
  remember()
  if(a.type==='audio'&&!audioLane(lane))lane=3
  if(a.type!=='audio'&&audioLane(lane))lane=2
  const c=fresh(a,lane,start??Math.max(0,...p.clips.filter(x=>x.lane===lane).map(end)))
  p.clips.push(c);selected=c.id;time=c.start;refresh()
}
function addBin(a){
  if(bin.has(a.path))return
  bin.set(a.path,a)
  const b=el('button');b.draggable=true
  if(a.type!=='audio'){
    const thumb=el(a.type==='image'?'img':'video')
    thumb.src=a.url;thumb.muted=true;thumb.preload='metadata';thumb.draggable=false;b.append(thumb)
  }
  b.append(el('span',a.name+' · '+a.duration.toFixed(1)+'s'))
  b.onclick=()=>append(a)
  b.ondragstart=e=>e.dataTransfer.setData('text/plain',a.path)
  $('bin').append(b)
}
function split(){
  const c=current()
  if(!c||time-c.start<step()||end(c)-time<step())return
  remember()
  const right={...c,id:id(),start:time,length:end(c)-time,from:c.from+(time-c.start)*c.speed}
  c.length=time-c.start;p.clips.push(right);selected=right.id;refresh()
}
function ripple(){
 const c=current()
 if(!c)return
 remember()
 p.clips=p.clips.filter(item=>item!==c)
 for(const item of p.clips)if(item.lane===c.lane&&item.start>=end(c)-.00001)item.start=Math.max(0,item.start-c.length)
 time=c.start;selected=null;refresh()
}
canvas.title='Drag the selected visual clip to reposition it. Use the wheel to scale.'
canvas.onpointerdown=e=>{
 const c=current()
 if(!c||c.type==='audio'||!active(c)||e.button!==0)return
 stop()
 const bounds=canvas.getBoundingClientRect(),x=c.x,y=c.y
 let changed=false
 canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=ev=>{
  if(!changed){remember();changed=true}
  c.x=clamp(x+100*(ev.clientX-e.clientX)/bounds.width,-200,300)
  c.y=clamp(y+100*(ev.clientY-e.clientY)/bounds.height,-200,300)
  if(snap&&!ev.altKey){
   if(Math.abs(c.x-50)<1)c.x=50
   if(Math.abs(c.y-50)<1)c.y=50
  }
  draw()
 }
 canvas.onlostpointercapture=()=>{canvas.onpointermove=null;if(changed)refresh()}
}
canvas.addEventListener('wheel',e=>{
 const c=current()
 if(!c||c.type==='audio'||!active(c))return
 e.preventDefault();remember()
 c.scale=clamp(c.scale+(e.deltaY>0?-5:5),1,1000);refresh()
},{passive:false})
function remove(){
  if(!current())return
  remember();p.clips=p.clips.filter(c=>c.id!==selected);selected=null;refresh()
}
let snap=true
const strips=new Map()
function paintStrip(c,b){
  if(c.type==='text')return
  const key=c.type+'|'+c.path
  if(!strips.has(key))strips.set(key,api.strip(c.path,c.type,c.duration).catch(()=>null))
  strips.get(key).then(src=>{
    if(!src||!b.isConnected)return
    const img=el('img')
    img.draggable=false;img.src=src
    const span=c.length*c.speed
    img.style.width=(c.type==='image'?100:100*c.duration/span)+'%'
    img.style.left=-100*c.from/span+'%'
    b.prepend(img)
  })
}
function timeline(){
  const line=$('timeline'),z=zoom(),r=el('div','','ruler')
  line.replaceChildren(r);line.style.width=(total()+6)*z+'px'
  const interval=Math.max(1,Math.ceil(55/z))
  line.style.setProperty('--pitch',interval*z+'px')
  for(let t=0;t<total()+6;t+=interval){
    const mark=el('span',fmt(t).slice(0,5));mark.style.left=t*z+'px';r.append(mark)
  }
  const at=e=>Math.max(0,(e.clientX-line.getBoundingClientRect().left)/z)
  line.onpointerdown=e=>{
    stop();seek(at(e));line.setPointerCapture(e.pointerId)
    line.onpointermove=e=>seek(at(e));line.onlostpointercapture=()=>line.onpointermove=null
  }
  const rows=lanes.map((name,k)=>{
    const row=el('div',name,'row');line.append(row)
    if(k>=5&&!p.clips.some(c=>c.lane===k))row.style.display='none'
    row.ondragover=e=>e.preventDefault()
    row.ondrop=e=>{e.preventDefault();const a=bin.get(e.dataTransfer.getData('text/plain'));if(a)append(a,k,at(e))}
    return row
  })
  for(const c of p.clips){
    const b=el('div',c.name,'clip '+c.type+(selected===c.id?' selected':''))
    b.append(el('i','','left'),el('i','','right'));rows[c.lane].append(b);paintStrip(c,b)
    const place=()=>{b.style.left=c.start*z+'px';b.style.width=Math.max(4,c.length*z)+'px'}
    place()
    b.onpointerdown=e=>{
      e.stopPropagation();stop();selected=c.id;inspect()
      line.querySelector('.selected')?.classList.remove('selected');b.classList.add('selected')
      const x=e.clientX,orig={...c},side=e.target.className
      let moved=false
      b.setPointerCapture(e.pointerId)
      b.onpointermove=ev=>{
        const d=Math.round((ev.clientX-x)*p.fps/z)/p.fps
        if(!moved&&Math.abs(ev.clientX-x)<3)return
        if(!moved){remember();moved=true}
        const limited=['video','audio'].includes(c.type)
        if(side==='left'){
          const shift=clamp(d,Math.max(-orig.start,limited?-orig.from/c.speed:-Infinity),orig.length-step())
          c.start=orig.start+shift;c.length=orig.length-shift;c.from=limited?orig.from+shift*c.speed:0
        }else if(side==='right')c.length=clamp(orig.length+d,step(),limited?(c.duration-c.from)/c.speed:86400)
        else{
          c.start=Math.max(0,orig.start+d)
          const lane=rows.findIndex(row=>ev.clientY>=row.getBoundingClientRect().top&&ev.clientY<row.getBoundingClientRect().bottom)
          if(lane>=0&&audioLane(lane)===(c.type==='audio'))c.lane=lane
          if(snap&&!ev.altKey){
            let delta=7/z
            for(const point of [0,time,...p.clips.filter(x=>x!==c&&x.lane===c.lane).flatMap(x=>[x.start,end(x)])]){
              for(const pos of [point,point-c.length]){
                if(pos>=0&&Math.abs(pos-(orig.start+d))<delta){c.start=pos;delta=Math.abs(pos-orig.start-d)}
              }
            }
          }
          b.style.transform='translateY('+46*(c.lane-orig.lane)+'px)'
        }
        place();sync();draw()
      }
      b.onlostpointercapture=()=>{b.onpointermove=null;time=moved?c.start:clamp(at(e),c.start,end(c)-.001);refresh()}
    }
  }
  if(groups.length){
    const row=el('div','Captions','row');line.append(row)
    for(const g of groups){
      const b=el('div',g.words.map(w=>w.t).join(' '),'clip subtitle')
      b.style.left=g.start*z+'px';b.style.width=Math.max(3,(g.end-g.start)*z)+'px'
      b.onpointerdown=e=>{
        e.stopPropagation();stop();tab(true);seek(g.start+.001)
        const fields=$('words').children
        fields[g.words[0].i]?.scrollIntoView({block:'nearest'})
        const x=e.clientX
        b.setPointerCapture(e.pointerId)
        b.onpointermove=ev=>b.style.transform='translateX('+(ev.clientX-x)+'px)'
        b.onpointerup=ev=>{
          const first=g.words[0].i,last=g.words.at(-1).i
          const shift=clamp((ev.clientX-x)/z,(p.words[first-1]?.e??0)-p.words[first].s,(p.words[last+1]?.s??86400)-p.words[last].e)
          if(Math.abs(shift)>.005){
            remember()
            for(let i=first;i<=last;i++){p.words[i].s+=shift;p.words[i].e+=shift}
            time=g.start+shift+.001
          }
          refresh()
        }
      }
      row.append(b)
    }
  }
  const head=el('div');head.id='head';line.append(head)
}
function inspect(){
  const c=current(),box=$('props')
  box.replaceChildren()
  if(!c){box.append(el('h3','No clip selected'),el('p','Select a clip to adjust it. Drag its edges to trim. Overlap layers and apply fades to dissolve between shots.'));return}
  box.append(el('h3',c.name))
  function field(key,label,min,max){
    const row=el('label',label),n=el(key==='name'?'textarea':'input')
    if(key!=='name')n.type=typeof c[key]==='boolean'?'checkbox':/color$/i.test(key)?'color':'number'
    if(n.type==='number'){n.min=min;n.max=max;n.step=.01;n.value=Number(c[key].toFixed(4))}
    else if(n.type==='checkbox')n.checked=c[key]
    else n.value=c[key]
    n.onchange=()=>{
      remember()
      const v=n.type==='number'?clamp(+n.value,min,max):n.type==='checkbox'?n.checked:n.value
      if(key==='speed')c.length*=c.speed/v
      c[key]=v;refresh()
    }
    row.append(n);box.append(row)
  }
  function option(key,label,values){
    const row=el('label',label),menu=el('select')
    for(const val of values)menu.add(new Option(val,val))
    menu.value=c[key]||values[0]
    menu.onchange=()=>{remember();c[key]=menu.value;refresh()}
    row.append(menu);box.append(row)
  }
  function defaults(values){for(const [key,value] of Object.entries(values))if(c[key]===undefined)c[key]=value}
  if(c.type==='text'){
   defaults({fontSize:7.5,bold:true,plate:false,plateColor:'#14151a',outline:0,strokeColor:'#000000',glow:false,shadow:true,animationTime:.6})
   field('name','Title');field('color','Colour')
   option('font','Font',['CP-poppins','Segoe UI','Arial','Georgia','Impact','Nirmala UI','Consolas'])
   field('fontSize','Size %',1,35);field('bold','Bold')
   option('animation','Animation',['None','Typewriter','Pop','Bounce','Float','Pulse'])
   field('animationTime','Intro (s)',.05,10)
   field('outline','Outline %',0,35);field('strokeColor','Stroke')
   field('shadow','Shadow');field('glow','Glow');field('plate','Backdrop');field('plateColor','Backdrop colour')
  }
  field('start','Start (s)',0,86400)
  field('length','Duration (s)',step(),['video','audio'].includes(c.type)?(c.duration-c.from)/c.speed:86400)
  field('fade','Fade in/out (s)',0,c.length/2)
  if(c.audio){
    field('volume','Volume ×',0,1)
    if(c.type==='video'){
      const detach=el('button','Detach audio')
      detach.onclick=()=>{
        remember()
        const audio={...c,id:id(),lane:3,type:'audio'}
        p.clips.push(audio);c.volume=0;selected=audio.id;refresh()
      }
      box.append(detach)
    }
  }
  if(['video','audio'].includes(c.type))field('speed','Speed ×',.25,4)
  if(c.type==='audio')return
  defaults({transitionTime:.45})
  box.append(el('h3','Transitions'))
  option('enter','In',effects.modes);option('exit','Out',effects.modes)
  field('transitionTime','Time (s)',.05,5)
  if(c.type==='video'||c.type==='image'){
   const previous=p.clips.filter(x=>x.lane===c.lane&&x.start<c.start).sort((a,b)=>b.start-a.start)[0]
   if(previous){
    const join=el('button','Transition from previous','wide')
    join.title='Overlap this shot and move later clips on the same track. Captions keep their times.'
    join.onclick=()=>{
     remember()
     const length=Math.min(c.transitionTime||.45,c.length/2,previous.length/2)
     const old=c.start,delta=end(previous)-length-old
     for(const item of p.clips)if(item.lane===c.lane&&item.start>=old)item.start+=delta
     c.enter=!c.enter||c.enter==='None'?'Fade':c.enter
     c.transitionTime=length
     time=c.start+length/2
     refresh()
    }
    box.append(join)
   }
  }
  if(c.type!=='text'){
   defaults({keyed:false,keyColor:'#00ff00',tolerance:45,softness:30,spill:60})
   box.append(el('h3','Remove background'))
   field('keyed','Chroma key')
   if(c.keyed){
    field('keyColor','Key colour');field('tolerance','Tolerance',0,160);field('softness','Soft edge',0,100);field('spill','Despill %',0,100)
   }
   for(const who of ['person','subject']){
    const button=el('button',who==='person'?'Keep person':'Keep main subject','wide')
    button.onclick=()=>busy('Removing background · first use downloads local models',async()=>{
      const a=await api.cutout(c.path,who)
      if(a.duration<=c.from)throw Error('The cutout does not cover this trim')
      remember();addBin(a);Object.assign(c,{path:a.path,name:a.name,audio:a.audio,duration:a.duration,keyed:false})
      if(a.type==='video')c.length=Math.min(c.length,(c.duration-c.from)/c.speed)
      players.get(c.id)?.pause?.();players.delete(c.id);refresh()
    })
    box.append(button)
   }
   box.append(el('p','Put a new background on Video and the cutout on Overlay.'))
  }
  box.append(el('h3','Transform'))
  field('x','X %',-200,300);field('y','Y %',-200,300);field('scale','Scale %',1,1000);field('motion','End zoom %',-95,500)
  field('rotation','Rotation °',-360,360);field('opacity','Opacity %',0,100);field('flip','Mirror')
  if(c.type==='text')return
  field('cover','Fill frame')
  box.append(el('h3','Colour and effects'))
  const looks=el('select');looks.className='wide'
  looks.add(new Option('Apply a look…',''))
  const presets={'Natural':[100,100,100,0,0],'Noir':[102,128,0,0,0],'Vivid':[105,111,137,0,0],'Faded':[115,82,77,-5,0],'Dream':[110,92,108,0,2],'Cool':[99,113,96,12,0]}
  for(const name in presets)looks.add(new Option(name,name))
  looks.onchange=()=>{
    if(!looks.value)return
    remember()
    const [brightness,contrast,saturation,hue,blur]=presets[looks.value]
    Object.assign(c,{brightness,contrast,saturation,hue,blur});refresh()
  }
  box.append(looks)
  field('brightness','Brightness',0,300);field('contrast','Contrast',0,300);field('saturation','Saturation',0,300)
  field('hue','Hue °',-180,180);field('blur','Blur',0,50)
}
function refresh(){
  for(const [key,m] of players)if(!p.clips.some(c=>c.id===key&&bin.get(c.path)?.url===m.src)){m.pause?.();players.delete(key)}
  for(const k of ['ratio','quality','fps','cy','cs','preset'])$(k).value=p[k]
  const [w,h]=dimensions()
  if(canvas.width!==w||canvas.height!==h){canvas.width=layer.width=w;canvas.height=layer.height=h}
  $('dims').textContent=w+' × '+h+' · '+p.fps+' fps'
  $('empty').hidden=!!total()
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length
  $('status').textContent=p.clips.length+' clips · '+p.words.length+' words'+(dirty?' · Unsaved':'')
  captions();timeline();inspect();seek(time)
  $('words').replaceChildren()
  for(const word of p.words){
    const n=el('input');n.value=word.t;n.title=fmt(word.s)
    n.onfocus=()=>{stop();seek(word.s+.01)}
    n.onchange=()=>{remember();word.t=n.value.trim();p.words=p.words.filter(w=>w.t);refresh()}
    $('words').append(n)
  }
}
function tab(cap){
  $('media').hidden=cap;$('captions').hidden=!cap
  $('mediaTab').classList.toggle('on',!cap);$('captionsTab').classList.toggle('on',cap)
}
async function busy(label,fn,exporting=false){
  stop();cancelled=false;$('message').textContent=label;$('cancel').hidden=!exporting
  $('progress').removeAttribute('value');$('busy').showModal()
  try{await fn()}finally{$('busy').close()}
}
function setWords(words){
  if(!words.length)throw Error('No timed words found')
  remember();p.words=words;time=words[0].s;refresh()
}
async function renderMovie(){
  const before=time,seconds=total(),frames=Math.ceil(seconds*p.fps)
  if(!frames)throw Error('Add media or a title first')
  await busy('Preparing export',async()=>{
    if(!await api.begin(p.clips,canvas.width,canvas.height,p.fps,seconds))return
    try{
      for(let i=0;i<frames&&!cancelled;i++){
        time=i/p.fps
        await Promise.all(p.clips.filter(active).map(async c=>{
          if(c.type==='audio'||c.type==='text')return
          const m=source(c)
          if(c.type==='image')return m.decode()
          if(m.error)throw Error('Unsupported video: '+c.name)
          if(m.readyState<2)await ready(m,'loadeddata')
          const target=c.from+(time-c.start)*c.speed
          if(m.seeking||Math.abs(m.currentTime-target)>.00001){
            const wait=ready(m,'seeked');m.currentTime=target;await wait
          }
        }))
        draw()
        await api.frame(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer)
        $('progress').value=(i+1)/frames;$('message').textContent='Rendering '+(i+1)+' / '+frames
      }
      await api.finish(cancelled)
      $('status').textContent=cancelled?'Export cancelled':'MP4 saved'
    }finally{await api.finish(true);seek(before)}
  },true)
}
function importCut(result){
 if(!result)return
 if(result.error)throw Error(result.error)
 if($('busy').open)throw Error('Finish the current operation, then use Import edited reel by shot.')
 const {asset,seconds}=result
 addBin(asset);remember()
 if(!p.clips.length&&asset.width&&asset.height){
  const ratio=asset.width/asset.height
  p.ratio=Object.entries({'9:16':9/16,'16:9':16/9,'1:1':1,'4:5':.8}).sort((a,b)=>Math.abs(a[1]-ratio)-Math.abs(b[1]-ratio))[0][0]
 }
 const start=total()
 let from=0
 for(const duration of seconds.length?seconds:[asset.duration]){
   const c=fresh(asset,2,start+from)
   c.from=from;c.length=duration;c.name=asset.name+' · '+from.toFixed(2)+'s'
   p.clips.push(c)
   if(!from)selected=c.id
   from+=duration
 }
 time=start;refresh()
 $('scroll').scrollLeft=start*zoom()
}
const actions={
  cut:async()=>importCut(await api.cut()),
  reels:()=>{stop();api.panel('reel')},templates:()=>{stop();api.panel('auto')},
  snap:()=>{snap=!snap;$('snap').classList.toggle('on',snap);$('snap').setAttribute('aria-pressed',String(snap))},
  import:async()=>{for(const a of await api.pick())addBin(a)},
  mediaTab:()=>tab(false),captionsTab:()=>tab(true),play,prev:()=>{stop();seek(time-step())},next:()=>{stop();seek(time+step())},
  title:()=>append({type:'text',name:'Your title',duration:3,audio:false},0,time),
  split,ripple,del:remove,undo:()=>historyMove(undo,redo),redo:()=>historyMove(redo,undo),
  dup:()=>{const c=current();if(c){remember();const copy={...c,id:id(),start:end(c)};p.clips.push(copy);selected=copy.id;time=copy.start;refresh()}},
  gap:()=>{remember();let t=0;for(const c of p.clips.filter(c=>c.lane===(current()?.lane??2)).sort((a,b)=>a.start-b.start)){c.start=t;t=end(c)}refresh()},
  save:async()=>{stop();if(await api.write('framecut',JSON.stringify({...p,paths:[...bin.keys()]}))){dirty=false;refresh()}},
  open:async()=>{
    stop();if(dirty&&!confirm('Discard unsaved edits and open another project?'))return
    const result=await api.read('framecut');if(!result)return
    const {project,media}=result
    if(!Array.isArray(project.clips)||!Array.isArray(project.words)||!Styles.PRESETS[project.preset]||
       !['16:9','9:16','1:1','4:5'].includes(project.ratio)||!['720p','1080p','2160p'].includes(project.quality)||
       ![24,30,60].includes(project.fps)||project.clips.some(c=>!lanes[c.lane]||!['image','video','audio','text'].includes(c.type)||
       !Number.isFinite(end(c))||end(c)>172800||c.length<=0||c.start<0||c.type!=='text'&&!media.some(a=>a.path===c.path&&(a.type===c.type||c.type==='audio'&&a.audio))))throw Error('Invalid project')
    players.clear();bin.clear();$('bin').replaceChildren();media.forEach(addBin)
    p=project;time=0;selected=null;undo.length=redo.length=0;dirty=false;refresh()
  },
  srt:async()=>{const s=await api.read('srt');if(s)setWords(Captions.fromSrt(s))},
  subs:()=>groups.length&&api.write('srt','\uFEFF'+Captions.srt(groups)),
  fit:()=>busy('Finding speech pauses',async()=>{
    if(!$('script').value.trim())throw Error('Paste your script first')
    const parts=await api.speech(p.clips,total(),'auto','script')
    setWords(Script.fit($('script').value,[],parts,total()).words)
  }),
  listen:()=>busy('Preparing model and transcribing audio…',async()=>setWords(Captions.tidy(await api.speech(p.clips,total(),$('language').value,$('model').value)))),
  export:renderMovie,cancel:()=>{cancelled=true}
}
async function init(){
  Styles.PRESETS.forEach((s,i)=>$('preset').add(new Option(s.name,i)))
  for(const [k,fn] of Object.entries(actions))$(k).onclick=fn
  $('busy').oncancel=e=>e.preventDefault()
  for(const k of ['ratio','quality','fps','cy','cs','preset'])$(k).onchange=()=>{remember();p[k]=typeof p[k]==='number'?+$(k).value:$(k).value;refresh()}
  $('zoom').oninput=()=>{timeline();seek(time)}
  window.onkeydown=e=>{
    if($('busy').open||$('photoDialog').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return
    const f=({Space:play,KeyS:e.ctrlKey?actions.save:split,Delete:e.shiftKey?ripple:remove,ArrowLeft:actions.prev,ArrowRight:actions.next,KeyZ:e.ctrlKey?actions.undo:null,KeyY:e.ctrlKey?actions.redo:null})[e.code]
    if(f){e.preventDefault();f()}
  }
  await Render.loadFonts();refresh()
  api.onCut(result=>{try{importCut(result)}catch(e){warn(e)}})
  if(api.verify){
    for(let i=0;i<Styles.PRESETS.length;i++){
      const st=Styles.PRESETS[i]
      const r=Render.make(Captions.group([{s:0,e:.8,t:'Hello'},{s:.8,e:1.3,t:'नेपाल'}],st.max),st,640,360)
      r.draw(layer.getContext('2d'),r.ops(.25))
    }
    p.ratio='16:9';p.quality='720p'
    const a=await api.sample()
    importCut({asset:a,seconds:[.5,.5]})
    if(p.clips.length!==2||p.clips[1].from!==.5)throw Error('Shot import failed')
    ripple();if(p.clips.length!==1||p.clips[0].start!==0)throw Error('Ripple failed')
    actions.undo()
    actions.undo();if(p.clips.length)throw Error('Undo failed')
    append(a);seek(.5);split()
    if(p.clips.length!==2)throw Error('Split failed')
    const px=new Uint8ClampedArray([0,255,0,255,255,0,0,255])
    effects.keyPixels(px,'#00ff00',35,10,.4)
    if(px[3]!==0||px[7]!==255)throw Error('Chroma key failed')
    p.clips[1].enter='Wipe'
    actions.title()
    Object.assign(current(),{animation:'Pop',plate:true,outline:4,glow:true,length:.4})
    refresh()
    setWords([{s:0,e:.85,t:'नमस्ते'}])
    const segments=await api.speech(p.clips,total(),'auto','script')
    if(!Array.isArray(segments))throw Error('Voice analysis failed')
    await renderMovie()
    const proof=await api.proof()
    if(!proof.audio||proof.type!=='video'||Math.abs(proof.duration-1)>.1)throw Error('Invalid output')
    await verifyPhotos()
    api.report('')
  }
}
init().catch(e=>api.verify?api.report(e.stack):warn(e))
