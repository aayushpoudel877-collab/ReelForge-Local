import {lookup,asset} from './browser.js'
function surface(w,h){
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h))
 return c.getContext('2d',{willReadFrequently:true})
}
async function load(key){
 const img=new Image();img.src=lookup(key).url;await img.decode()
 const f=Math.min(1,2400/Math.max(img.width,img.height)),g=surface(img.width*f,img.height*f)
 g.drawImage(img,0,0,g.canvas.width,g.canvas.height);return g
}
const save=async(g,name)=>asset(new File([await new Promise(r=>g.canvas.toBlob(r))],name+'.png',{type:'image/png'}))
const pixels=g=>g.getImageData(0,0,g.canvas.width,g.canvas.height)
function average(g){
 const s=surface(16,16);s.drawImage(g.canvas,0,0,16,16)
 const a=pixels(s).data,v=[0,0,0];let n=0
 for(let i=0;i<a.length;i+=4)if(a[i+3]>100){n++;for(let k=0;k<3;k++)v[k]+=a[i+k]}
 return v.map(x=>x/(n||1))
}
function tint(g,r,strength){
 const a=average(g),b=average(r),p=pixels(g),d=p.data
 for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)d[i+k]+=strength*(b[k]-a[k])
 g.putImageData(p,0,0)
}
function crop(g,[x,y,w,h]){
 const W=g.canvas.width,H=g.canvas.height,b=surface(w*W,h*H)
 b.drawImage(g.canvas,x*W,y*H,w*W,h*H,0,0,b.canvas.width,b.canvas.height);return b
}
// Fast border-colour mask for flat product and poster backgrounds.
function isolate(g){
 const {width:w,height:h}=g.canvas,p=pixels(g),d=p.data
 const colors=[0,w-1,w*(h-1),w*h-1].map(i=>d.slice(4*i,4*i+3))
 let l=w,t=h,r=-1,b=-1
 for(let i=0;i<w*h;i++){
  const j=i*4
  let dist=1e6
  for(const c of colors)dist=Math.min(dist,(d[j]-c[0])**2+(d[j+1]-c[1])**2+(d[j+2]-c[2])**2)
  d[j+3]*=Math.min(1,Math.max(0,(Math.sqrt(dist)-24)/40))
  if(d[j+3]>100){l=Math.min(l,i%w);r=Math.max(r,i%w);t=Math.min(t,Math.floor(i/w));b=Math.max(b,Math.floor(i/w))}
 }
 if(r<=l||b<=t)throw Error('No clear colour boundary. Draw matching boxes or use the Colab cutout.')
 g.putImageData(p,0,0)
 return [l/w,t/h,(r-l+1)/w,(b-t+1)/h]
}
export async function cutout(key){
 if(lookup(key).type!=='image')throw Error('Use Colab for video masks. Chroma key works here.')
 const g=await load(key);isolate(g);return save(g,'Cutout')
}
export async function photoMatch(a,b,pairs,strength){
 const src=await load(a),ref=await load(b),base=crop(src,[0,0,1,1]),layers=[]
 const {width:w,height:h}=base.canvas
 if(!pairs.length)pairs=[[isolate(src),isolate(ref)]]
 const fill=average(base)
 for(const [from,to] of pairs){
  const piece=crop(src,from),target=crop(ref,to)
  tint(piece,target,strength*.7)
  const [x,y,width,height]=to,[l,t,s,u]=from
  const bg=base.getImageData(Math.max(0,Math.floor(l*w)-2),Math.max(0,Math.floor(t*h)-2),1,1).data
  base.fillStyle='rgb('+Array.from(bg.slice(0,3)).join(',')+')'
  base.fillRect(Math.floor(l*w),Math.floor(t*h),Math.ceil(s*w)+1,Math.ceil(u*h)+1)
  layers.push({x:x+width/2,y:y+height/2,width,height,asset:await save(piece,'Element '+(layers.length+1))})
 }
 tint(base,ref,strength)
 return {background:await save(base,'Background'),layers,targets:layers.length}
}
