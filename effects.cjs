const fs=require('node:fs'),path=require('node:path'),{execFileSync:run}=require('node:child_process');
const terms={whoosh:'short whoosh',pop:'UI pop',click:'button click',impact:'short thud'};
const match={whoosh:/whoosh|woosh|swoosh|swish/i,pop:/\bpop\b|bubble/i,click:/click/i,impact:/thud|thump/i};
const max={whoosh:1.25,pop:.55,click:.36,impact:.85};
function eligible(x,k){
 const title=String(x.title||'').replace(/[_-]/g,' ');
 const tags=(x.tags||[]).map(t=>t.name).join(' ');
 return (!x.duration||Number(x.duration)<1950) && x.source==='freesound' && x.license==='cc0' &&
 /^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\//i.test(x.license_url) &&
 /^https:\/\/(?:cdn\.|www\.)?freesound\.org\/(?:data\/)?(?:previews|sounds)\/[\w./-]+\.(mp3|ogg|wav)$/i.test(x.url) &&
 (!x.category || ['sound_effect','sound_effects','sfx'].includes(x.category)) &&
 match[k].test(title) && !/music|melody|song|loop|beat|drum|guitar|piano|synth|speech|vocal|voice|talk|scream|people|crowd|pack|multiple|series|reverb|distort|gun|explosion|horror/i.test(title+' '+tags);
}
async function get(url,limit){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'ReelForge-Local/1.0 (+https://github.com/aayushpoudel877-collab/ReelForge-Local)'}});
 if(!r.ok)throw Error('HTTP '+r.status);
 let n=0,parts=[];
 for await(const p of r.body){if((n+=p.length)>limit)throw Error('Oversized response');parts.push(p)}
 return Buffer.concat(parts);
}
function inspect(data,k){
 const raw=run('ffmpeg',['-v','error','-xerror','-protocol_whitelist','pipe','-format_whitelist','mp3,ogg,wav','-i','pipe:0','-t','2','-vn','-ac','1','-ar','48000','-f','f32le','pipe:1'],{input:data,timeout:8000});
 const a=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
 let peak=0,p=0,sum=0,clip=0;
 for(let i=0;i<a.length;i++){
  const v=Math.abs(a[i]);if(!Number.isFinite(v))return;
  if(v>peak){peak=v;p=i} if(v>=.995)clip++;
  sum+=v*v;
 }
 if(peak<.04||peak>1.05||clip>3||a.length>=96000||sum<peak*peak*15||sum>peak*peak*a.length*.22)return;
 let l=0,r=a.length-1;
 while(Math.abs(a[l])<peak*.025)l++;
 while(Math.abs(a[r])<peak*.025)r--;
 l=Math.max(0,l-240);r=Math.min(a.length,r+720);
 const length=(r-l)/48000;
 if(length>max[k]||length<.035||p-l>24000)return;
 const pcm=Buffer.alloc((r-l)*2);
 for(let i=l;i<r;i++)pcm.writeInt16LE(Math.round(23000*a[i]/peak*Math.min(1,(i-l)/96,(r-1-i)/384)),2*(i-l));
 return {pcm,peak:(p-l)/48000,length};
}
async function refresh(dir,request=get){
 fs.mkdirSync(dir,{recursive:true});
 for(const [k,q] of Object.entries(terms)){
  try{
   const url='https://api.openverse.org/v1/audio/?'+new URLSearchParams({q,license:'cc0',source:'freesound',page_size:'20'});
   const {results}=JSON.parse(await request(url,2000000));
   const shortlist=results.filter(x=>eligible(x,k)).sort((a,b)=>Math.abs(a.duration-1000*max[k]*.55)-Math.abs(b.duration-1000*max[k]*.55)).slice(0,4);
   let ok=false;
   for(const x of shortlist){
    try{
     const sample=inspect(await request(x.url,3000000),k);
     if(!sample)continue;
     const file=k+'.wav',tmp=path.join(dir,k+'.tmp.wav');
     run('ffmpeg',['-v','error','-y','-f','s16le','-ar','48000','-ac','1','-i','pipe:0',tmp],{input:sample.pcm,timeout:8000});
     const meta={file,cat:k,peak:sample.peak,length:sample.length,title:x.title,creator:x.creator,source:x.foreign_landing_url,license:x.license,licenseUrl:x.license_url,id:x.id};
     fs.renameSync(tmp,path.join(dir,file));
     fs.writeFileSync(path.join(dir,k+'.json'),JSON.stringify(meta,null,2));
     console.log('Accepted',k,x.title);ok=true;break;
    }catch(e){console.warn(k,e.message)}
   }
   if(!ok)console.warn(k,'No suitable new effect.',shortlist.length,'eligible candidates');
  }catch(e){console.warn('Openverse',k,e.message);break}
 }
}
// Deterministic one-shots for offline installs and rejected downloads.
function local(root,cat){
 const dir=path.join(root,'sfx','Generated'),file=path.join(dir,cat+'-v1.wav');
 const length={click:.065,pop:.145,impact:.31,whoosh:.39}[cat];
 const n=Math.round(48000*length),a=Buffer.alloc(44+n*2);
 a.write('RIFF');a.writeUInt32LE(a.length-8,4);a.write('WAVEfmt ',8);
 a.writeUInt32LE(16,16);a.writeUInt16LE(1,20);a.writeUInt16LE(1,22);
 a.writeUInt32LE(48000,24);a.writeUInt32LE(96000,28);a.writeUInt16LE(2,32);a.writeUInt16LE(16,34);
 a.write('data',36);a.writeUInt32LE(n*2,40);
 let seed=881,low=0,air=0,peak=0,pos=0;
 for(let i=0;i<n;i++){
  const t=i/48000,u=i/n;
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const noise=seed/2147483648-1;
  low+=.04*(noise-low);air+=(.09+.3*Math.sin(Math.PI*u))*(noise-air);
  const v=cat==='whoosh'?(air-low)*Math.sin(Math.PI*u)**3:
   (1-Math.exp(-t*1400))*Math.exp(-7*u)*(cat==='click'?noise-air:
   cat==='pop'?Math.sin(6.283*t*(680-320*u)):Math.sin(6.283*(68*t+1.8*(1-Math.exp(-40*t))))+.5*air);
  const y=Math.round(21000*Math.min(1,(n-i)/120)*Math.tanh(v));
  if(Math.abs(y)>peak){peak=Math.abs(y);pos=i}
  a.writeInt16LE(y,44+i*2);
 }
 fs.mkdirSync(dir,{recursive:true});
 if(!fs.existsSync(file)||!fs.readFileSync(file).equals(a))fs.writeFileSync(file,a);
 return {file,cat,length,peak:pos/48000,source:'ReelForge local synthesis'};
}
function bank(root){
 const dir=path.join(root,'sfx','Openverse'),assets={};
 for(const k of Object.keys(terms)){
  try{
   const m=JSON.parse(fs.readFileSync(path.join(dir,k+'.json'),'utf8'));
   const file=path.join(dir,k+'.wav');
   if(m.cat===k&&m.license==='cc0'&&m.peak>=0&&m.peak<m.length&&m.length<=max[k]&&fs.existsSync(file))assets[k]={...m,file};
  }catch{}
 }
 for(const k of Object.keys(terms))if(!assets[k])assets[k]=local(root,k);
 return assets;
}
function select(hits,total,assets){
 const out=[],last={};let end=-2;
 for(const hit of [...hits].sort((a,b)=>a.at-b.at)){
  const k=hit.s?.cat||hit.id?.split('-')[0], s=Object.hasOwn(assets,k)?assets[k]:hit.s;
  if(!s||!Object.hasOwn(terms,k)||!Number.isFinite(hit.at)||!Number.isFinite(s.peak)||!Number.isFinite(s.length)||s.length>max[k])continue;
  const start=hit.at-s.peak;
  if(start<0||start<end+1.35||start+s.length>total||hit.at-(last[k]??-10)<4)continue;
  out.push({...hit,s,db:Math.min(Number.isFinite(hit.db)?hit.db:-16,k==='impact'?-19:-15)});
  end=start+s.length;last[k]=hit.at;
  if(out.length>=Math.min(24,Math.ceil(total/3)))break;
 }
 return out;
}
module.exports={eligible,inspect,refresh,bank,select};
if(require.main===module)refresh(path.resolve(__dirname,'../sfx/Openverse')).catch(e=>{console.error(e);process.exitCode=1});
