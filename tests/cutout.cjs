const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const exec=require('node:child_process').execFileSync
const root=path.resolve('panel/source')
const {ffmpeg:ff,uv}=JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8').replace(/^\uFEFF/,''))
const cutout=require(path.join(root,'studio/cutout.cjs'))
async function exercise(type,who){
 const pic=type==='image'
 const file=path.resolve(pic?'sample.png':'sample.mp4')
 exec(ff,['-v','error','-f','lavfi','-i','color=c=blue:s=160x128:r=30:d=0.3','-vf','drawbox=x=60:y=20:w=40:h=90:color=yellow:t=fill',...(pic?['-frames:v','1']:['-c:v','libx264']),file])
 const out=await cutout({asset:{path:file,width:160,height:128,type},who,ff,uv,root})
 const alpha=exec(ff,['-v','error',...(pic?[]:['-c:v','libvpx-vp9']),'-i',out,'-vf','alphaextract','-f','rawvideo','-pix_fmt','gray','pipe:1'])
 assert.equal(alpha.length,160*128*(pic?1:9))
 assert(alpha.some(v=>v<245))
 console.log('Verified alpha output',who,type)
}
exercise('image','subject').then(()=>exercise('video','person')).then(async()=>{
 const asset={path:path.resolve('sample.png'),type:'image',width:160,height:128}
 const result=await require(path.join(root,'studio/photo.cjs'))({root,ff,uv,source:asset,reference:asset})
 assert.ok(fs.existsSync(path.join(result.dir,'background.png')))
 console.log('Verified automatic photo pipeline',result.layers.length)
}).catch(e=>{console.error(e);process.exitCode=1})
