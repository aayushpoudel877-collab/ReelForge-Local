'use strict'
const photoState={assets:[],images:[],boxes:[]}
const photoPads=[$('fromPhoto'),$('toPhoto')]
function paintPhotos(draft){
 const {images,boxes,assets}=photoState
 photoPads.forEach((pad,i)=>{
  const img=images[i]
  if(!img){pad.width=300;pad.height=140;return}
  const f=Math.min(1,1200/Math.max(img.width,img.height))
  pad.width=Math.max(1,Math.round(img.width*f));pad.height=Math.max(1,Math.round(img.height*f))
  const g=pad.getContext('2d'),w=pad.width,h=pad.height
  g.drawImage(img,0,0,w,h)
  const size=Math.max(w,h)/24
  g.lineWidth=size/10;g.font='bold '+size+'px sans-serif'
  ;(draft?[...boxes,draft]:boxes).forEach(([x,y,b,d],j)=>{
    if(j%2!==i)return
    g.strokeStyle='#6de4bf';g.fillStyle='#6de4bf33'
    g.fillRect(x*w,y*h,b*w,d*h);g.strokeRect(x*w,y*h,b*w,d*h)
    g.fillStyle='#101114';g.fillRect(x*w,y*h,size*1.3,size*1.3)
    g.fillStyle='#6de4bf';g.fillText(String(1+(j>>1)),x*w+size*.3,y*h+size)
  })
 })
 $('photoBuild').disabled=!assets[0]||!assets[1]||!!(boxes.length%2)
 $('photoNote').textContent=boxes.length%2?'Draw the corresponding box on the reference.':
  (boxes.length?boxes.length/2+' matched elements':'Automatic layers')+' · Appends five seconds. First use downloads local processing tools.'
}
async function photoLoad(i,a){
 if(!a)return
 const img=new Image();img.src=a.url;await img.decode()
 photoState.assets[i]=a;photoState.images[i]=img;photoState.boxes=[];paintPhotos()
}
photoPads.forEach((pad,i)=>{
 $(i?'pickTarget':'pickSource').onclick=()=>api.photoPick().then(a=>photoLoad(i,a)).catch(warn)
 pad.onpointerdown=e=>{
  const boxes=photoState.boxes
  if(!photoState.images[0]||!photoState.images[1]||boxes.length%2!==i||boxes.length>=16)return
  const r=pad.getBoundingClientRect(),point=v=>[clamp((v.clientX-r.left)/r.width,0,1),clamp((v.clientY-r.top)/r.height,0,1)]
  const [x,y]=point(e)
  const box=v=>{const [a,b]=point(v);return [Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b)]}
  pad.setPointerCapture(e.pointerId)
  pad.onpointermove=v=>paintPhotos(box(v))
  pad.onpointerup=v=>{
   const b=box(v);if(b[2]>.01&&b[3]>.01)boxes.push(b)
   pad.onpointermove=pad.onpointerup=null;paintPhotos()
  }
 }
})
$('matchPhoto').onclick=async()=>{
 try{
  stop()
  if(current()?.type==='image')await photoLoad(0,bin.get(current().path))
  paintPhotos();$('photoDialog').showModal()
 }catch(e){warn(e)}
}
$('photoBack').onclick=()=>{photoState.boxes.pop();paintPhotos()}
$('photoReset').onclick=()=>{photoState.boxes=[];paintPhotos()}
$('photoCancel').onclick=()=>$('photoDialog').close()
$('strength').oninput=()=>$('percent').textContent=$('strength').value+'%'
async function placePhotos(a,b,pairs,strength){
 const {layers,background,targets}=await api.photoMatch(a.path,b.path,pairs,strength)
 const start=total()
 remember()
 if(!start){
  const aspect=b.width/b.height
  p.ratio=['9:16','4:5','1:1','16:9'].sort((x,y)=>{
   const dist=v=>{const [w,h]=v.split(':');return Math.abs(Math.log(w/h/aspect))}
   return dist(x)-dist(y)
  })[0]
 }
 const [W,H]=dimensions()
 addBin(a);addBin(background)
 const base=fresh(background,2,start);base.cover=true;base.name='Matched background'
 p.clips.push(base);selected=base.id
 layers.forEach(({asset,x,y,width,height},i)=>{
  addBin(asset)
  const fit=Math.min(W/asset.width,H/asset.height)
  const scale=100*Math.min(W*width/asset.width,H*height/asset.height)/fit
  const item=Object.assign(fresh(asset,5+i,start),{x:x*100,y:y*100,scale,name:'Element '+(i+1)})
  p.clips.push(item);selected=item.id
 })
 time=start;refresh()
 $('status').textContent=layers.length+' elements · '+targets+' reference regions'+(!layers.length||targets!==layers.length?' · Try manual boxes for finer control':'')
}
$('photoBuild').onclick=()=>{
 const {assets,boxes}=photoState
 const pairs=[]
 for(let i=0;i<boxes.length;i+=2)pairs.push(boxes.slice(i,i+2))
 $('photoDialog').close()
 busy('Matching colour and separating layers…',()=>placePhotos(...assets,pairs,+$('strength').value/100)).catch(warn)
}
async function savePhoto(){
 stop()
 if(!total())throw Error('Add a photo or video first')
 if(time>=total())seek(Math.max(0,total()-step()))
 await Promise.all(p.clips.filter(active).map(async c=>{
  if(c.type==='image')await source(c).decode()
  if(c.type==='video'){
   const m=source(c)
   if(m.seeking)await ready(m,'seeked')
   else if(m.readyState<2)await ready(m,'loadeddata')
  }
 }))
 draw()
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
 if(!blob)throw Error('Cannot encode this frame')
 return api.png(new Uint8Array(await blob.arrayBuffer()))
}
$('still').onclick=()=>busy('Saving current frame…',savePhoto).catch(warn)
async function verifyPhotos(){
 const a=await api.testPhoto(),src=[.125,.23,.25,.54],dest=[.62,.23,.25,.54]
 const count=p.clips.length
 await placePhotos(a,a,[[src,dest],[[.02,.03,.08,.06],[.3,.04,.08,.06]]],0)
 if(p.clips.length!==count+3||current().lane!==6)throw Error('Incorrect photo layers')
 if(!await savePhoto())throw Error('PNG export failed')
 const rgb=ctx.getImageData(Math.floor(canvas.width*.745),Math.floor(canvas.height*.5),1,1).data
 if(rgb[0]<170||rgb[1]<170||rgb[2]>90){
  let detail='';for(const c of p.clips.slice(count)){
   const probe=el('canvas');probe.width=probe.height=1
   const g=probe.getContext('2d'),m=source(c)
   g.drawImage(m,Math.floor(m.naturalWidth/2),Math.floor(m.naturalHeight/2),1,1,0,0,1,1)
   detail+=JSON.stringify([c.lane,c.x,c.y,c.scale,m.naturalWidth,m.naturalHeight,Array.from(g.getImageData(0,0,1,1).data),time,canvas.width,canvas.height])
  }
  throw Error('Element placement failed '+rgb+detail)
 }
 actions.undo()
 if(p.clips.length!==count)throw Error('Photo undo failed')
 console.log('Verified photo layers, placement, PNG and undo')
}
