const {contextBridge,ipcRenderer:ipc}=require('electron')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url'),{spawn,execFile}=require('node:child_process')
const exec=require('node:util').promisify(execFile)
const bundled=process.argv.includes('--bundled'), verify=process.argv.includes('--verify')
const root=bundled?process.resourcesPath:path.resolve(__dirname,'..')
const config=JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8').replace(/^\uFEFF/,''))
const ff=config.ffmpeg,probe=path.join(path.dirname(ff),'ffprobe.exe')
const mix=require('./mix.js'), allowed=new Set()
const run=async(exe,args)=>(await exec(exe,args,{windowsHide:true,maxBuffer:8388608})).stdout
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'framecut-'))
const output=path.join(temp,'proof.mp4')
let job
async function inspect(file){
  const meta=JSON.parse(await run(probe,['-v','error','-show_streams','-show_format','-of','json',file]))
  const audio=meta.streams.some(s=>s.codec_type==='audio')
  const video=meta.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic)
  const type=/\.(png|webp|jpe?g|bmp)$/i.test(file)?'image':video?'video':'audio'
  const duration=type==='image'?5:Number(meta.format.duration||video?.duration)
  if(!duration||!isFinite(duration)||(!audio&&!video))throw Error('Cannot read '+file)
  allowed.add(file)
  return {width:video?.width,height:video?.height,path:file,url:pathToFileURL(file).href,name:path.basename(file),audio,type,duration}
}
function safe(clips){
  for(const c of clips)if(c.type!=='text'&&!allowed.has(c.path))throw Error('Reimport missing media')
  return mix(clips,1)
}
async function save(ext){
  if(verify)return output
  let dest=await ipc.invoke('save',ext)
  if(!dest)return
  if(!dest.toLowerCase().endsWith('.'+ext))throw Error('Use .'+ext)
  if(allowed.has(dest))throw Error('Choose a new file to protect source media.')
  return dest
}
contextBridge.exposeInMainWorld('studio',{
  verify,
  async photoPick(){
    const [file]=await ipc.invoke('open',false,['jpg','jpeg','png','bmp','webp'])
    return file?inspect(file):null
  },
  async photoMatch(a,b,pairs,strength){
    if(!allowed.has(a)||!allowed.has(b))throw Error('Import both photos')
    const result=await require('./photo.cjs')({root,uv:config.uv,ff,source:await inspect(a),reference:await inspect(b),pairs,strength})
    const background=await inspect(path.join(result.dir,'background.png'))
    for(const layer of result.layers)layer.asset=await inspect(path.join(result.dir,layer.file))
    return {background,layers:result.layers,targets:result.targets}
  },
  async png(data){
    const bytes=Buffer.from(data)
    if(bytes.toString('hex',0,8)!=='89504e470d0a1a0a')throw Error('Invalid PNG')
    const file=verify?path.join(temp,'proof.png'):await save('png')
    if(file)fs.writeFileSync(file,bytes)
    return !!file
  },
  async testPhoto(){
    if(!verify)throw Error('Test only')
    const file=path.join(temp,'photo.png')
    await run(ff,['-v','error','-f','lavfi','-i','color=blue:s=320x180','-vf','drawbox=x=40:y=40:w=80:h=100:color=yellow:t=fill','-frames:v','1',file])
    return inspect(file)
  },
  async cutout(file,who){
    if(!allowed.has(file))throw Error('Select imported media')
    const asset=await inspect(file)
    const output=await require('./cutout.cjs')({asset,who,ff,uv:config.uv,root})
    return inspect(output)
  },
  async strip(file,type,duration){
    if(!allowed.has(file)||!Number.isFinite(duration)||duration<=0)throw Error('Unknown asset')
    const target=path.join(temp,require('node:crypto').randomUUID()+'.png')
    if(type==='audio'){
      await run(ff,['-v','error','-i',file,'-filter_complex','aformat=channel_layouts=mono,showwavespic=s=1400x60:colors=0x73edbe','-frames:v','1',target])
    }else if(type==='video'){
      const count=Math.min(36,Math.max(1,Math.ceil(duration)))
      await run(ff,['-v','error','-i',file,'-an','-vf','fps='+count+'/'+duration+':round=up,scale=96:60:force_original_aspect_ratio=increase,crop=96:60,tile='+count+'x1','-frames:v','1',target])
    }else return pathToFileURL(file).href
    return pathToFileURL(target).href
  },
  panel:page=>ipc.send('show-panel',page),
  onCut:callback=>{
    ipc.on('import-cut',(_,file)=>loadCut(file).then(callback).catch(err=>callback({error:err.message})))
    ipc.send('timeline-ready')
  },
  async cut(){
    const [file]=await ipc.invoke('open',false,['mp4'],true)
    return file?loadCut(file):null
  },
  report:error=>ipc.send('verified',error),
  async sample(){
    if(!verify)throw Error('Test only')
    const file=path.join(temp,'sample.mp4')
    await run(ff,['-v','error','-f','lavfi','-i','color=c=red:s=320x180:r=30','-f','lavfi','-i','sine=frequency=440','-t','1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',file])
    return inspect(file)
  },
  proof:async()=>{if(verify){const stats=await run(ff,['-v','error','-i',output,'-vf','select=eq(n\\,10),signalstats,metadata=print:file=-','-an','-f','null','-']);if(!(Number(stats.match(/YAVG=([\d.]+)/)?.[1])>40))throw Error('Cannot decode export');return inspect(output)}},
  async pick(){
    const files=await ipc.invoke('open',true,['mp4','mov','webm','m4v','mp3','wav','aac','m4a','ogg','flac','jpg','jpeg','webp','png','bmp'])
    return Promise.all(files.map(inspect))
  },
  async read(ext){
    if(!['srt','framecut'].includes(ext))return
    const [file]=await ipc.invoke('open',false,[ext])
    if(!file)return
    const raw=fs.readFileSync(file,'utf8')
    if(ext==='srt')return raw
    const project=JSON.parse(raw)
    if(project.version!==1)throw Error('Unsupported project')
    const media=[]
    for(const name of project.paths){
      if(!/^[a-z]:[\\/]/i.test(name)||!/\.(mp4|mov|webm|m4v|mp3|wav|aac|m4a|ogg|flac|jpg|jpeg|webp|png|bmp)$/i.test(name))throw Error('Project requires local media')
      media.push(await inspect(name))
    }
    return {project,media}
  },
  async write(ext,data){
    if(!['srt','framecut'].includes(ext))return
    const dest=await save(ext)
    if(dest)fs.writeFileSync(dest,data,'utf8')
    return !!dest
  },
  async speech(clips,seconds,language,model){
    safe(clips)
    const args=mix(clips)
    if(!args.length)throw Error('Add an audible clip first')
    const wav=path.join(temp,'speech.wav'),json=path.join(temp,'words.json')
    try{
      await run(ff,['-v','error','-y',...args,'-t',String(seconds),'-ar','16000','-ac','1','-c:a','pcm_s16le',wav])
      if(model==='script'){
        const buf=fs.readFileSync(wav),at=buf.indexOf('data')+8
        const samples=new Float32Array((buf.length-at)>>1)
        for(let i=0;i<samples.length;i++)samples[i]=buf.readInt16LE(at+i*2)/32768
        return require('../script.js').voiced(samples,16000)
      }
      await run(config.uv,['run','--no-project','--python','3.11','--with','faster-whisper==1.2.1','python',path.join(root,'transcribe.py'),wav,json,language,model])
      return JSON.parse(fs.readFileSync(json,'utf8')).words
    }finally{for(const f of [wav,json])fs.rmSync(f,{force:true})}
  },
  async begin(clips,w,h,fps,seconds){
    if(job)throw Error('Export already running')
    const args=safe(clips),dest=await save('mp4')
    if(!dest)return false
    const part=dest+'.'+require('node:crypto').randomUUID()+'.mp4'
    const child=spawn(ff,['-v','error','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',String(fps),'-i','pipe:0',...args,'-map','0:v','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-t',String(seconds),'-movflags','+faststart',part],{windowsHide:true})
    let message=''
    child.stderr.on('data',b=>message=(message+b).slice(-1800))
    child.stdin.on('error',()=>{})
    const done=new Promise(resolve=>{
      child.on('error',e=>resolve(e.message))
      child.on('close',code=>resolve(code?message||'Encoding failed':''))
    })
    job={child,part,dest,done}
    return true
  },
  async frame(bytes){
    const j=job
    return Promise.race([new Promise((res,rej)=>j.child.stdin.write(Buffer.from(bytes),e=>e?rej(e):res(true))),j.done.then(m=>{throw Error(m||'Encoder closed early')})])
  },
  async finish(cancel){
    if(!job)return
    const {child,part,dest,done}=job
    job=null
    if(cancel)child.kill()
    else child.stdin.end()
    const error=await done
    if(cancel||error){fs.rmSync(part,{force:true});if(!cancel)throw Error(error)}
    else fs.renameSync(part,dest)
  }
})
window.addEventListener('unload',()=>{job?.child.kill();try{fs.rmSync(temp,{recursive:true,force:true})}catch{}})

async function loadCut(file){
 const asset=await inspect(file)
 if(asset.type!=='video')throw Error('Select an exported MP4')
 const dir=path.dirname(file)
 const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
 const layers=path.join(dir,'layers.json')
 let seconds=[]
 if(path.basename(file)==='Finished video.mp4'&&fs.existsSync(layers)){
  seconds=read(layers).video[0].clips.map(c=>Number(c[2]))
 }else if(['final.mp4','reel.mp4','subtitled.mp4'].includes(path.basename(file))){
  const plan=[dir,path.dirname(dir)].map(d=>path.join(d,'timeline.json')).find(f=>fs.existsSync(f))
  if(plan)seconds=read(plan).map(row=>Number(row.frames)/30)
 }
 if(seconds.length>500||seconds.some(s=>!Number.isFinite(s)||s<=0)||Math.abs(seconds.reduce((a,b)=>a+b,0)-asset.duration)>.15)seconds=[]
 return {asset,seconds}
}
