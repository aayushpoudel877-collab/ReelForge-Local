import {Output,BufferTarget,Mp4OutputFormat,CanvasSource,AudioBufferSource as Track,canEncodeAudio,canEncodeVideo} from 'mediabunny'
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate'
import {photoMatch,cutout} from './photo.js'
import {scan,montage,controls} from './montage.js'
const media=new Map(),$=id=>document.getElementById(id)
export function choose(accept,multiple=false){
 return new Promise(resolve=>{
  const input=document.createElement('input')
  input.type='file';input.accept=accept;input.multiple=multiple
  input.oncancel=()=>resolve([])
  input.onchange=()=>resolve(Array.from(input.files))
  input.click()
 })
}
export function download(name,data,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 return true
}
export async function asset(file,path=crypto.randomUUID()){
 if(!file)return null
 const type=file.type.split('/')[0]
 if(!['audio','image','video'].includes(type)||file.type==='image/svg+xml')throw Error('Use a browser-compatible video, photo or audio file')
 const url=URL.createObjectURL(file),m=document.createElement(type==='image'?'img':type)
 try{
  if(type==='image'){m.src=url;await m.decode()}
  else await new Promise((resolve,reject)=>{
   m.onloadedmetadata=resolve;m.onerror=()=>reject(Error('Unsupported codec in '+file.name));m.src=url
  })
  const duration=type==='image'?5:m.duration
  if(!Number.isFinite(duration)||duration<=0)throw Error('Invalid duration for '+file.name)
  const a={url,type,path,duration,name:file.name,width:m.videoWidth||m.naturalWidth,height:m.videoHeight||m.naturalHeight,audio:type==='audio'||(type==='video'&&(m.audioTracks?.length>0||m.webkitAudioDecodedByteCount>0||m.mozHasAudio||m.audioTracks==null))}
  media.set(path,{file,a});return a
 }catch(e){URL.revokeObjectURL(url);throw e}
}
export const lookup=key=>media.get(key).a
async function mix(clips,seconds){
 const active=clips.filter(c=>c.audio&&c.volume>0)
 if(!active.length)return
 const ctx=new OfflineAudioContext(2,Math.ceil(seconds*48000),48000)
 const cache=new Map(),limiter=ctx.createDynamicsCompressor()
 limiter.threshold.value=-4;limiter.knee.value=2;limiter.ratio.value=15;limiter.connect(ctx.destination)
 let count=0
 for(const c of active){
  if(!cache.has(c.path)){
   try{cache.set(c.path,await ctx.decodeAudioData(await media.get(c.path).file.arrayBuffer()))}
   catch{if(c.type==='audio')throw Error('Cannot decode '+c.name);cache.set(c.path,null)}
  }
  const b=cache.get(c.path);if(!b)continue
  const src=ctx.createBufferSource(),gain=ctx.createGain()
  src.buffer=b;src.playbackRate.value=c.speed
  src.connect(gain).connect(limiter)
  const t=c.start,f=Math.min(c.fade||.003,c.length/2)
  gain.gain.setValueAtTime(0,t).linearRampToValueAtTime(c.volume,t+f).setValueAtTime(c.volume,t+c.length-f).linearRampToValueAtTime(0,t+c.length)
  src.start(t,c.from);src.stop(t+c.length);count++
 }
 return count?ctx.startRendering():null
}
let session
async function begin(clips,w,h,fps,seconds){
 if(!window.VideoEncoder)throw Error('Open the HTTPS site in recent desktop Chrome or Edge for MP4 export')
 const target=new BufferTarget(),output=new Output({format:new Mp4OutputFormat(),target})
 const bitrate=Math.round(w*h*fps*.15)
 const codec=await canEncodeVideo('avc',{width:w,height:h,bitrate})?'avc':'vp9'
 const video=new CanvasSource($('screen'),{codec,bitrate})
 output.addVideoTrack(video,{frameRate:fps})
 const mixed=await mix(clips,seconds)
 let track
 if(mixed){
  const codec=await canEncodeAudio('aac',{sampleRate:48000,numberOfChannels:2,bitrate:160000})?'aac':'opus'
  track=new Track({codec,bitrate:160000});output.addAudioTrack(track)
 }
 await output.start()
 if(track){await track.add(mixed);track.close()}
 session={output,video,target,fps,n:0};return true
}
async function finish(cancel){
 if(!session)return
 const {output,target}=session;session=null
 if(cancel)return output.cancel()
 await output.finalize();download('ReelForge.mp4',target.buffer,'video/mp4')
}
async function write(ext,text){
 if(ext==='srt')return download('Captions.srt',text,'text/plain')
 const project=JSON.parse(text),entries={},files=[]
 for(const key of project.paths){
  const {file}=media.get(key)
  files.push({name:file.name,type:file.type,key})
  entries['asset-'+files.length]=new Uint8Array(await file.arrayBuffer())
 }
 entries['project.json']=strToU8(JSON.stringify({project,files}))
 return download('ReelForge.rfzip',zipSync(entries,{level:0}),'application/zip')
}
async function read(ext){
 const [file]=await choose(ext==='srt'?'.srt':'.rfzip')
 if(!file)return
 if(ext==='srt')return file.text()
 const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>f.compression===0&&f.originalSize===f.size})
 const {project,files}=JSON.parse(strFromU8(entries['project.json']))
 if(project.version!==1||!Array.isArray(project.clips)||project.clips.length>1500||files.length>1000||project.clips.some(c=>typeof c.start!=='number'||typeof c.length!=='number'||!Number.isFinite(c.start+c.length)||c.start<0||c.length<=0||c.start+c.length>7200))throw Error('Unsupported browser project')
 const list=[],ids=new Map()
 for(const [i,f] of files.entries()){
  const a=await asset(new File([entries['asset-'+(i+1)]],f.name,{type:f.type}))
  list.push(a);ids.set(f.key,a.path)
 }
 for(const c of project.clips)if(c.type!=='text')c.path=ids.get(c.path)
 project.paths=list.map(a=>a.path)
 return {project,media:list}
}
function wav(b){
 const bytes=new ArrayBuffer(44+2*b.length),v=new DataView(bytes)
 const str=(i,s)=>[...s].forEach((c,k)=>v.setUint8(i+k,c.charCodeAt(0)))
 str(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);str(8,'WAVEfmt ');v.setUint32(16,16,true)
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,48000,true);v.setUint32(28,96000,true)
 v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,2*b.length,true)
 const l=b.getChannelData(0),r=b.getChannelData(1)
 for(let i=0;i<b.length;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,(l[i]+r[i])/2))*32767,true)
 return bytes
}
async function speech(clips,seconds){
 const b=await mix(clips,seconds)
 if(!b)throw Error('Add audio first')
 const data=b.getChannelData(0),parts=[]
 for(let i=0;i<data.length;i+=2400){
  let power=0
  for(let j=i;j<Math.min(i+2400,data.length);j+=4)power+=data[j]**2
  if(power>.06){
   const t=i/48000,last=parts.at(-1)
   if(last&&t-last.e<.23)last.e=t+.05
   else parts.push({s:t,e:t+.05})
  }
 }
 return parts
}
window.studio={pick:async()=>Promise.all((await choose('image/*,audio/*,video/*',true)).map(f=>asset(f))),
 photoPick:async()=>asset((await choose('image/*'))[0]),photoMatch,cutout,read,write,begin,finish,speech,
 png:data=>download('Frame.png',data,'image/png'),strip:async(key,type)=>type==='image'?lookup(key).url:null,
 frame:async()=>{const s=session;await s.video.add(s.n++/s.fps,1/s.fps)},
 cut:async()=>{const a=await asset((await choose('video/*'))[0]);return a?busyResult(a):null},
 panel:mode=>montage(mode).catch(warn),
 onCut:()=>{
  controls()
  $('listen').onclick=()=>busy('Mixing audio for transcription',async()=>{
   const b=await mix(p.clips,total());if(!b)throw Error('Add audio first')
   download('Voice.wav',wav(b),'audio/wav')
  })
  const stage=$('stage')
  stage.ondragover=e=>{e.preventDefault();stage.classList.add('over')}
  stage.ondragleave=()=>stage.classList.remove('over')
  stage.ondrop=async e=>{e.preventDefault();stage.classList.remove('over');for(const file of e.dataTransfer.files)addBin(await asset(file))}
 }}
async function busyResult(a){
 let seconds
 await busy('Detecting visual changes…',async()=>{seconds=await scan(a)})
 return {asset:a,seconds}
}
