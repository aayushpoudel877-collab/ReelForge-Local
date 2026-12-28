const fx=require('../effects.cjs'),assert=require('node:assert/strict'),{execFileSync:run}=require('node:child_process');
const x={title:'soft thud',source:'freesound',license:'cc0',license_url:'https://creativecommons.org/publicdomain/zero/1.0/',url:'https://cdn.freesound.org/previews/0/0-hq.mp3'};
assert.ok(fx.eligible(x,'impact'));
for(const patch of [{license:'by'},{title:'music thud'},{url:'https://example.org/test.wav'},{title:'radio'}])assert.ok(!fx.eligible({...x,...patch},'impact'));
const noise=v=>{
 const wav=run('ffmpeg',['-v','error','-f','lavfi','-i','anoisesrc=d=0.3:r=48000:seed=42:a='+v,'-af','afade=t=out:st=0:d=0.28','-f','wav','pipe:1']);
 // A piped WAV has placeholder chunk lengths. Finalize them for strict decoding.
 wav.writeUInt32LE(wav.length-8,4);
 const at=wav.indexOf('data')+4;
 wav.writeUInt32LE(wav.length-at-4,at);
 return wav;
};
assert.ok(!fx.inspect(noise(0),'impact'));
const bytes=noise(.5);
(async()=>{
 await fx.refresh('demo/sfx/Openverse',async url=>url===x.url?bytes:JSON.stringify({results:[x]}));
 const assets=fx.bank('demo');
 assert.equal(assets.impact.license,'cc0');
 for(const cat of ['click','pop','whoosh']){
  const s=assets[cat];assert.equal(s.source,'ReelForge local synthesis');
  assert.ok(fx.inspect(require('node:fs').readFileSync(s.file),cat));
 }
 console.log('Verified offline effects');
 const hits=fx.select([1,1.1,3,6,9.99].map(at=>({at,s:assets.impact})),10,assets);
 assert.deepEqual(hits.map(h=>h.at),[1,6]);
 console.log('Sound filters passed');
})().catch(e=>{console.error(e);process.exitCode=1});
