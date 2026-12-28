// Make a transparent derivative. Originals stay in the media bin.
const fs=require('node:fs'),path=require('node:path')
const {spawn}=require('node:child_process')
const {randomUUID}=require('node:crypto')
module.exports=async function cutout({asset,who,ff,uv,root}){
 if(!['person','subject'].includes(who)||!['video','image'].includes(asset.type))throw Error('Choose a picture or video')
 const still=asset.type==='image', dir=path.resolve(root,'../../out/cutouts')
 fs.mkdirSync(dir,{recursive:true})
 const output=path.join(dir,who+'-'+randomUUID()+(still?'.png':'.webm'))
 const scale=Math.min(1,768/Math.max(asset.width,asset.height))
 const w=Math.max(2,2*Math.round(asset.width*scale/2)),h=Math.max(2,2*Math.round(asset.height*scale/2))
 const fps=still?1:30
 const children=[]
 const launch=(bin,args)=>{
  const child=spawn(bin,args,{windowsHide:true,stdio:['pipe','pipe','pipe']})
  children.push(child)
  let log=''
  child.stderr.on('data',b=>log=(log+b).slice(-1200))
  child.stdin.on('error',()=>{})
  child.done=new Promise((resolve,reject)=>{
   child.on('error',reject)
   child.on('close',code=>code===0?resolve():reject(Error(log||'Background removal stopped')))
  })
  return child
 }
 try{
  const src=launch(ff,['-v','error','-i',asset.path,'-an','-vf',(still?'':'fps='+fps+',')+'scale='+w+':'+h,'-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
  const model=launch(uv,['run','--no-project','--python','3.11','--with','onnxruntime-directml==1.24.4','--with','numpy','python',path.join(root,'person.py'),String(w),String(h),who])
  const merge=launch(ff,['-v','error','-f','rawvideo','-pix_fmt','gray','-s',w+'x'+h,'-framerate',String(fps),'-i','pipe:0','-i',asset.path,
   '-filter_complex','[1:v]'+(still?'':'fps='+fps+',')+'scale=ceil(iw/2)*2:ceil(ih/2)*2[base];[0:v]scale='+2*Math.ceil(asset.width/2)+':'+2*Math.ceil(asset.height/2)+'[mask];[base][mask]alphamerge=shortest=1[v]',
   '-map','[v]',...(still?['-frames:v','1','-pix_fmt','rgba']:['-map','1:a:0?','-c:a','libopus','-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-deadline','realtime','-cpu-used','5','-b:v','0','-crf','22']),output])
  src.stdin.end()
  src.stdout.pipe(model.stdin)
  model.stdout.pipe(merge.stdin)
  await Promise.all(children.map(c=>c.done))
  if(!fs.statSync(output).size)throw Error('No frames returned')
  return output
 }finally{for(const c of children)if(c.exitCode===null)c.kill()}
}
