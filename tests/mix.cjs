const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const cut=path.join('out',fs.readdirSync('out').find(f=>f.startsWith('cut-')));
let checked=false;
for(const name of fs.readdirSync(cut).filter(n=>n.startsWith('export-'))){
 const dir=path.join(cut,name);
 const events=JSON.parse(fs.readFileSync(path.join(dir,'effects.json')));
 if(!events.length)continue;
 assert.equal(events.length,1);
 assert.equal(events[0].at,2);
 const raw=execFileSync('ffmpeg',['-v','error','-i',path.join(dir,'reel.mp4'),'-map','0:a:0','-ac','1','-ar','48000','-f','s16le','pipe:1']);
 const pcm=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2);
 let peak=0,at=0;
 for(let i=0;i<pcm.length;i++){
  const t=i/48000,v=Math.abs(pcm[i]);
  if(t<1.65||t>2.35)assert.ok(v<10,'Unexpected audio at '+t);
  if(v>peak){peak=v;at=t}
 }
 assert.ok(Math.abs(pcm.length/48000-4)<.05);
 assert.ok(peak>100 && peak<6000 && Math.abs(at-2)<.1,'Unexpected peak '+peak+' at '+at);
 console.log('Verified decoded effect peak',peak,'at',at);
 checked=true;
}
assert.ok(checked);
