const fs=require('node:fs'),path=require('node:path')
const exec=require('node:util').promisify(require('node:child_process').execFile)
module.exports=async function photo({root,uv,ff,source,reference,pairs=[],strength=.65}){
 if(source.type!=='image'||reference.type!=='image')throw Error('Choose two photos')
 const valid=b=>Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&b[2]>.005&&b[3]>.005&&b[0]+b[2]<=1.001&&b[1]+b[3]<=1.001
 if(!Number.isFinite(strength)||strength<0||strength>1||!Array.isArray(pairs)||pairs.length>8||pairs.some(p=>p.length!==2||!p.every(valid)))throw Error('Check matching regions')
 const base=path.resolve(root,'../../out/photos')
 fs.mkdirSync(base,{recursive:true})
 const dir=fs.mkdtempSync(path.join(base,'match-'))
 const job={source:source.path,reference:reference.path,pairs,strength}
 if(!pairs.length){
  for(const [key,asset] of Object.entries({source,reference})){
   job[key+'Mask']=await require('./cutout.cjs')({root,uv,ff,asset,who:'subject'})
  }
 }
 fs.writeFileSync(path.join(dir,'job.json'),JSON.stringify(job))
 const {stdout}=await exec(uv,['run','--no-project','--python','3.11','--with','opencv-python-headless','--with','pillow','python',path.join(__dirname,'photo.py'),dir],{windowsHide:true})
 const result=JSON.parse(stdout)
 return {dir,...result}
}
