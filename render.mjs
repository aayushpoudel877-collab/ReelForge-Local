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
 for(const [i,{source,inSeconds,frames:count,brightness}] of rows.entries()){
  const file=fs.realpathSync(path.resolve(root,source));
  if(!['raw','broll'].some(d=>file.startsWith(fs.realpathSync(path.join(root,d))+path.sep)) ||
   !Number.isFinite(inSeconds)||inSeconds<0||!Number.isInteger(count)||count<1||count>1800||
   !Number.isFinite(brightness)||Math.abs(brightness)>0.2)throw Error('Invalid timeline row '+(i+1));
  const name=i+'.mp4';
  console.log('Shot',i+1,'of',rows.length,source);
  ff('-ss',String(inSeconds),'-i',file,'-an','-vf',
   'fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,eq=brightness='+brightness+',format=yuv420p',
   '-frames:v',String(count),'-c:v','libx264','-preset','veryfast','-crf','17',path.join(dir,name));
  frames+=count;
  list.push('file '+name);
 }
 const manifest=path.join(dir,'shots.txt'),dest=path.join(dir,'reel.mp4');
 fs.writeFileSync(manifest,list.join('\n')+'\n');
 const voice=path.join(root,'voiceover.wav');
 const audio=fs.existsSync(voice)?['-i',voice,'-map','0:v','-map','1:a:0','-af','loudnorm=I=-16:TP=-1.5:LRA=11,apad','-c:a','aac','-t',String(frames/30)]:['-an'];
 ff('-f','concat','-safe','1','-i',manifest,...audio,'-c:v','copy','-movflags','+faststart',dest);
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-of','json',dest])).streams[0];
 if(+info.nb_frames!==frames||info.width!==1080||info.height!==1920||info.r_frame_rate!=='30/1')throw Error('Output verification failed. Check source lengths.');
 console.log('Verified',dest);
}
if(process.argv[1] && path.resolve(process.argv[1])===here)render(path.resolve(process.argv[2]));
