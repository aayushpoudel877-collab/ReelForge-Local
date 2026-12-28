const fs=require('node:fs'),path=require('node:path');
const src=path.join(__dirname,'source');
const read=f=>fs.readFileSync(path.join(src,f),'utf8');
const write=(f,s)=>fs.writeFileSync(path.join(src,f),s);
if(!read('CSXS/manifest.xml').includes('ExtensionBundleVersion="1.5.0"'))throw Error('Unexpected panel version');
for(const page of ['reel','auto']){
 const file=page+'.html';
 const html=read(file).replace('<meta charset="utf-8">',"<meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'; img-src 'self' file: data: blob:; media-src file: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'\">")
 .replace('<script src="captions.js">','<script src="bridge.js"></script>\n<script src="captions.js">')
 .replace('Use my timeline','Import a previous cut').replace('Make and place on timeline','Export video').replace('Re-edit and place on timeline','Re-edit and export').replace('Put it on again','Open exports');
 if(!html.includes('bridge.js'))throw Error('Missing script entry');
 write(file,html);
}
fs.copyFileSync(path.join(__dirname,'bridge.js'),path.join(src,'bridge.js'));
write('feedback.js',read('feedback.js').replaceAll('Make and place on timeline','Export video'));
const edit=read('edit.js'),start=edit.indexOf('  await host('+String.fromCharCode(96)+'cpBuild('),end=edit.indexOf('const wherever =',start);
if(start<0||end<0)throw Error('Could not adapt timeline export');
write('edit.js',edit.slice(0,start)+
 "  if(!fs.existsSync(made.video))throw Error('No finished video');\n"+
 "  fs.writeFileSync(path.join(made.dir,'layers.json'),JSON.stringify({name:made.name,W:info.W,H:info.H,fps:FPS,length:plan.total/FPS,video,audio},null,2));\n"+
 "  return 'Saved '+made.video;\n}\n"+edit.slice(end));

write('reel.js',read('reel.js').replace('Render.loadFonts().then(() => { References.load();',
 "window.stylesReady = new Promise(resolve => window.addEventListener('DOMContentLoaded',resolve,{once:true})).then(()=>Render.loadFonts()).then(() => { References.load();"));

const patched=read('edit.js').replace(/^const fitting = hits => .*$/m,
 `const fitting = (hits,plan) => {
   const fx=require(path.join(HERE,'effects.cjs'));
   return fx.select(hits.map(h=>({...h,s:h.s||soundOf(h.id)})),plan.total/FPS,fx.bank(path.resolve(HERE,'../..')));
 };`).replaceAll('hits = fitting(hits)','hits = fitting(hits,plan)')
 .replaceAll("path.join(HERE, 'sounds', s.file)","path.resolve(HERE, 'sounds', s.file)")
 .replaceAll("path.join(HERE, 'sounds', f.s.file)","path.resolve(HERE, 'sounds', f.s.file)");
if(!patched.includes('fx.select')||patched.split('fitting(hits,plan)').length!==3)throw Error('Sound integration failed');
write('edit.js',patched);
