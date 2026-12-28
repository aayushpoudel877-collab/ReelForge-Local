import fx from './effects.cjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const here=fileURLToPath(import.meta.url),root=path.dirname(path.dirname(here));
const ff=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-n',...args],{stdio:'inherit'});
export function render(plan){
 const rows=JSON.parse(fs.readFileSync(plan,'utf8'));
 if(!Array.isArray(rows)||!rows.length||rows.length>120)throw Error('Invalid shot list');
 const dir=fs.mkdtempSync(path.join(path.dirname(plan),'export-'));
 let frames=0;
 const list=[];
 for(const [i,{source,inSeconds,frames:count,brightness,focus="center",grade="natural"}] of rows.entries()){
  const file=fs.realpathSync(path.resolve(root,source));
  if(!['raw','broll'].some(d=>file.startsWith(fs.realpathSync(path.join(root,d))+path.sep)) ||
   !Number.isFinite(inSeconds)||inSeconds<0||!Number.isInteger(count)||count<1||count>1800||
   !Number.isFinite(brightness)||Math.abs(brightness)>0.2)throw Error('Invalid timeline row '+(i+1));
  if(!['left','right','center','fit'].includes(focus)||!['natural','soft','punchy','muted'].includes(grade))throw Error('Unknown framing or grade');
  const pos={left:0.2,center:0.5,right:0.8}[focus];
  const framing=focus==='fit'?'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2':
   'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:(iw-ow)*'+pos+':(ih-oh)/2';
  const color={natural:'',soft:':contrast=0.96:saturation=0.94',punchy:':contrast=1.06:saturation=1.1',muted:':saturation=0.78'}[grade];
  const name=i+'.mp4';
  console.log('Shot',i+1,'of',rows.length,source);
  ff('-ss',String(inSeconds),'-i',file,'-an','-vf',
   'fps=30,'+framing+',setsar=1,eq=brightness='+brightness+color+',format=yuv420p',
   '-frames:v',String(count),'-c:v','libx264','-preset','veryfast','-crf','17',path.join(dir,name));
  frames+=count;
  list.push('file '+name);
 }
 const manifest=path.join(dir,'shots.txt'),dest=path.join(dir,'reel.mp4');
 fs.writeFileSync(manifest,list.join('\n')+'\n');
 const voice=path.join(root,'voiceover.wav');
 const assets=fx.bank(root),duration=frames/30,spoken=fs.existsSync(voice);
 let cursor=0;
 const hits=fx.select(rows.map(row=>{
  const at=cursor/30;cursor+=row.frames;
  return {at,s:assets[row.effect],db:spoken?-21:-15};
 }),duration,assets);
 fs.writeFileSync(path.join(dir,'effects.json'),JSON.stringify(hits.map(({at,s,db})=>({at,db,...s,file:path.basename(s.file)})),null,2));
 const audio=[],chains=[],labels=[];
 if(spoken){
  audio.push('-i',voice);
  chains.push('[1:a:0]highpass=f=65,loudnorm=I=-16:TP=-2:LRA=11,aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration='+duration+'[vo]');
  labels.push('[vo]');
 }
 for(const {s,at,db} of hits){
  const i=labels.length+1,label='[fx'+i+']';
  audio.push('-i',s.file);
  chains.push('['+i+':a:0]aresample=48000,aformat=channel_layouts=stereo,volume='+db+'dB,adelay='+Math.round((at-s.peak)*1000)+':all=1'+label);
  labels.push(label);
 }
 if(labels.length){
  chains.push(labels.join('')+'amix=inputs='+labels.length+':normalize=0,alimiter=limit=0.87:level=0:latency=1,apad,atrim=duration='+duration+'[mix]');
  audio.push('-filter_complex',chains.join(';'),'-map','0:v','-map','[mix]','-c:a','aac','-b:a','192k','-t',String(duration));
 }else audio.push('-an');
 ff('-f','concat','-safe','1','-i',manifest,...audio,'-c:v','copy','-movflags','+faststart',dest);
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-of','json',dest])).streams[0];
 if(+info.nb_frames!==frames||info.width!==1080||info.height!==1920||info.r_frame_rate!=='30/1')throw Error('Output verification failed. Check source lengths.');
 console.log('Verified',dest);
 return dest;
}
if(process.argv[1] && path.resolve(process.argv[1])===here)render(path.resolve(process.argv[2]));
