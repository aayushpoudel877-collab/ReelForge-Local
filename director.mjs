// Local reference montage. Never mux reference audio or frames.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {env,AutoProcessor,AutoTokenizer,CLIPVisionModelWithProjection,
 CLIPTextModelWithProjection,RawImage} from '@huggingface/transformers';

const home=path.dirname(fileURLToPath(import.meta.url)), root=path.dirname(home);
const setup=process.argv[2]==='--setup';
env.cacheDir=path.join(home,'models');
env.allowRemoteModels=setup;
const id='Xenova/clip-vit-base-patch32';
const processor=await AutoProcessor.from_pretrained(id);
const tokenizer=await AutoTokenizer.from_pretrained(id);
const vision=await CLIPVisionModelWithProjection.from_pretrained(id,{dtype:'q8'});
const language=await CLIPTextModelWithProjection.from_pretrained(id,{dtype:'q8'});
const unit=t=>t.normalize(2,-1).data;
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
async function describe(prompt){
 return unit((await language(tokenizer(prompt,{truncation:true,max_length:77}))).text_embeds);
}
async function embed(pixels){
 const image=new RawImage(new Uint8ClampedArray(pixels),224,224,3);
 return unit((await vision(await processor(image))).image_embeds);
}
if(setup){
 const score=dot(await describe('black'),await embed(Buffer.alloc(224*224*3)));
 if(!Number.isFinite(score)) throw Error('CLIP self-test failed');
 console.log('Local image and text models ready');
 process.exit(0);
}

const run=(bin,args)=>execFileSync(bin,args,{maxBuffer:64*1024*1024});
const ff=(...args)=>run('ffmpeg',['-nostdin','-v','error','-n',...args]);
const probe=f=>JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',f]));
const duration=f=>{
 const p=probe(f),v=p.streams.find(s=>s.codec_type==='video');
 const d=Number(v?.duration||p.format.duration);
 if(!v||!Number.isFinite(d)||d<0.5) throw Error('Need at least half a second of video: '+f);
 return d;
};
function files(dir){
 return fs.readdirSync(path.join(root,dir)).filter(f=>/\.(mov|mp4|webm|mkv|m4v|avi)$/i.test(f))
 .sort().map(f=>path.join(root,dir,f));
}
const refs=files('reference'),sources=[...files('raw'),...files('broll')];
if(refs.length!==1||!sources.length) throw Error('Use one reference video in reference/ and footage in raw/ or broll/.');
const ref=refs[0];
const brief=fs.readFileSync(path.join(root,'brief.txt'),'utf8').trim().split(/\r?\n/);
const guide=await Promise.all(brief.filter(Boolean).map(describe));
const crop=(w,h)=>'scale='+w+':'+h+':force_original_aspect_ratio=increase,crop='+w+':'+h+',setsar=1';
const rate=10, bytes=32*32*3;
function scan(file,limit){
 const data=ff('-i',file,'-t',String(limit),'-vf','fps=10,scale=32:32','-pix_fmt','rgb24','-f','rawvideo','pipe:1');
 const out=[];
 for(let i=0;i+bytes<=data.length;i+=bytes){
  let l=0,delta=0,edge=0;
  for(let j=i;j<i+bytes;j++){
   l+=data[j];
   if(i)delta+=Math.abs(data[j]-data[j-bytes]);
   if(j>=i+3)edge+=Math.abs(data[j]-data[j-3]);
  }
  out.push({l:l/bytes,m:delta/bytes,e:edge/bytes});
 }
 return out;
}
function frame(file,t){
 return embed(ff('-ss',t.toFixed(3),'-i',file,'-frames:v','1','-vf',crop(224,224),'-pix_fmt','rgb24','-f','rawvideo','pipe:1'));
}
const R=scan(ref,Math.min(60,duration(ref)));
const cuts=[0];
for(let i=1;i<R.length-4;i++){
 const gap=i-cuts.at(-1);
 if(gap>=5 && (gap>=40 || (R[i].m>32 && R[i].m>1.7*R[i-1].m)))cuts.push(i);
}
cuts.push(R.length);
const pool=[];
for(const file of sources){
 console.log('Indexing',path.basename(file));
 const rows=scan(file,Math.min(120,duration(file)));
 for(let i=0;i+5<=rows.length;i+=10){
  let end=i+1;
  while(end<rows.length && end<i+40 && rows[end].m<56)end++;
  if(end-i<5)continue;
  const k=i+Math.min(8,Math.floor((end-i)/2));
  pool.push({file,start:i,length:end-i,...rows[k],vec:await frame(file,k/rate)});
 }
}
const chosen=[];
for(let n=0;n<cuts.length-1;n++){
 const a=cuts[n],b=cuts[n+1],mid=Math.floor((a+b)/2),target=R[mid];
 const look=await frame(ref,mid/rate),hint=guide[Math.min(n,guide.length-1)];
 let best=null,score=-Infinity;
 for(const c of pool){
  if(c.length<b-a || chosen.some(x=>x.file===c.file && c.start<x.start+x.len && c.start+b-a>x.start))continue;
  const value=dot(c.vec,look)+(hint?1.5*dot(c.vec,hint):0)
    -Math.abs(c.m-target.m)/260-Math.abs(c.l-target.l)/1300
    +Math.min(20,c.e)/500-(chosen.at(-1)?.file===c.file?0.055:0);
  if(value>score){score=value;best=c}
 }
 if(!best)throw Error('Need more unused footage for shot '+(n+1)+' ('+(b-a)/rate+'s). Add longer clips or shorten the reference.');
 chosen.push({file:best.file,start:best.start,len:b-a,
  brightness:Math.max(-0.06,Math.min(0.06,(target.l-best.l)/510)),score});
}
const out=fs.mkdtempSync(path.join(root,'out','cut-'));
const plan=path.join(out,'timeline.json');
fs.writeFileSync(plan,JSON.stringify(chosen.map(c=>({
 source:path.relative(root,c.file),inSeconds:c.start/rate,frames:c.len*3,
 brightness:+c.brightness.toFixed(4),matchScore:+c.score.toFixed(4)
})),null,2));
console.log('Edit plan:',plan);
const {render}=await import('./render.mjs');
render(plan);
