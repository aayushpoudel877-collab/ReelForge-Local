import {asset,choose} from './browser.js'
const $=id=>document.getElementById(id)
export async function scan(a){
 const v=document.createElement('video');v.muted=true
 const loaded=ready(v,'loadeddata');v.src=a.url;await loaded
 const c=document.createElement('canvas');c.width=32;c.height=18
 const g=c.getContext('2d',{willReadFrequently:true}),cuts=[0]
 let last
 for(let t=0;t<a.duration-.05;t+=Math.max(.2,a.duration/420)){
  if(t){const next=ready(v,'seeked');v.currentTime=t;await next}
  g.drawImage(v,0,0,32,18);const d=g.getImageData(0,0,32,18).data
  let diff=0
  if(last)for(let i=0;i<d.length;i++)diff+=Math.abs(d[i]-last[i])
  if(diff/d.length>26&&t-cuts.at(-1)>.45&&a.duration-t>.35)cuts.push(t)
  last=d
 }
 return cuts.map((x,i)=>(cuts[i+1]??a.duration)-x)
}
async function cue(cat){
 const sounds=await (await fetch('sounds.json')).json(),s=sounds[cat]
 const f=new File([await (await fetch(s.file)).blob()],cat+'.wav',{type:'audio/wav'})
 return {a:await asset(f),peak:s.peak}
}
async function soundClips(times){
 const items=[],cache={}
 let last=-5
 for(const t of times){
  if(t-last<1.8||items.length>=24)continue
  const cat=items.length%2?'impact':'whoosh'
  const {a,peak}=cache[cat]??=await cue(cat)
  addBin(a)
  items.push(Object.assign(fresh(a,4,Math.max(0,t-peak)),{volume:.12}));last=t
 }
 return items
}
export async function montage(mode){
 const pool=[...bin.values()].filter(a=>a.type!=='audio')
 if(!pool.length)throw Error('Import clips or photos to the media bin first.')
 const ref=mode==='reel'?await asset((await choose('video/*'))[0]):null
 if(mode==='reel'&&!ref)return
 await busy('Building editable shots…',async()=>{
  const timing=ref?await scan(ref):pool.map(a=>Math.min(a.duration,Number($('pace').value)))
  const start=total(),shots=[]
  let cursor=start,i=0
  for(let length of timing){
   while(length>.02){
    if(shots.length>=150)throw Error('Use a shorter reference (150 shots maximum).')
    const a=pool[i++%pool.length],s=fresh(a,2,cursor)
    s.length=Math.min(length,a.duration);s.cover=true
    if(s.type==='image')s.motion=6
    if(shots.length){s.enter='Fade';s.transitionTime=.1}
    shots.push(s);length-=s.length;cursor+=s.length
   }
  }
  const audio=$('autoSfx').checked?await soundClips(shots.slice(1).map(s=>s.start)):[]
  remember();p.clips.push(...shots,...audio);time=start;selected=shots[0]?.id;refresh()
 })
}
export function controls(){
 $('empty').innerHTML='<strong>Start a new cut</strong>Drop footage here or import media.<br>Click a thumbnail to add it to the timeline.'
 $('cloud').innerHTML='<label>Shot length<select id="pace"><option value="1">Fast · 1s</option><option value="2.5" selected>Reel · 2.5s</option><option value="4">Slow · 4s</option></select></label><label><input id="autoSfx" type="checkbox" checked>Auto sound effects</label><button id="addFx">Add SFX to cuts</button><a target="_blank" rel="noopener" href="https://colab.research.google.com/github/aayushpoudel877-collab/ReelForge-Local/blob/main/ReelForge.ipynb">Open Google Colab ↗</a><small>AI captions, subject masks, reference edits and cloud rendering. Upload files only in your notebook.</small>'
 $('addFx').onclick=async()=>{
  const times=p.clips.filter(c=>c.lane===2&&c.start>0&&!p.clips.some(x=>x.lane===4&&Math.abs(x.start-c.start)<.5)).map(c=>c.start).sort((a,b)=>a-b)
  if(!times.length)return warn(Error('Add a cut without an existing sound effect.'))
  const clips=await soundClips(times);remember();p.clips.push(...clips);refresh()
 }
}
