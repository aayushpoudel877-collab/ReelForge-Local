import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import {unzipSync} from 'fflate'
import fx from '../effects.cjs'
const pinned='368f08ef41013ea4f7ed193dc1e4e8ea9d6a6092'
const zip=execFileSync('curl',['-fsSL','--retry','3','https://codeload.github.com/aayushpoudel877-collab/caption-panel/zip/'+pinned],{maxBuffer:300*1024*1024})
fs.mkdirSync('dist/studio',{recursive:true})
fs.mkdirSync('dist/fonts',{recursive:true})
for(const [key,data] of Object.entries(unzipSync(zip,{filter:e=>/^[^/]+\/((captions|render|script|styles)\.js|fonts\/[\w.-]+\.(ttf|txt))$/.test(e.name)}))){
 fs.writeFileSync('dist/'+key.slice(key.indexOf('/')+1),data)
}
for(const file of ['captions','render','styles','script'])fs.accessSync('dist/'+file+'.js')
const read=name=>fs.readFileSync('panel/studio/'+name,'utf8')
for(const name of ['editor.js','photos.js','effects.js','style.css'])fs.writeFileSync('dist/studio/'+name,read(name)
 .replace("for(const who of ['person','subject'])","for(const who of (c.type==='image'?['subject']:[]))")
 .replace('Keep main subject','Remove flat background')
 .replace('Put a new background on Video and the cutout on Overlay.','For AI masks, use Colab and import the result on Overlay.')
 .replace('await api.frame(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer)','await api.frame()')
 .replace('$(k).onclick=fn','$(k).onclick=()=>Promise.resolve().then(fn).catch(warn)')
 .replace('First use downloads local processing tools.','Browser mode uses flat background matching.')
 )
const html=read('index.html').replace('<base href="../">','<meta name="viewport" content="width=device-width, initial-scale=1">')
 .replaceAll('file:','blob:').replace("connect-src 'none'","connect-src 'self' blob:; worker-src 'self' blob:; base-uri 'self'")
 .replace('automatic subject detection','flat background detection')
 .replace('Untitled','Browser studio').replace('Save as','Save project')
 .replace('Import edited reel by shot','Detect cuts in a video')
 .replace('Reel Editor','Match pacing').replace('Auto Edit','Auto montage')
 .replace('<p>Click to append','<div id="cloud"></div><p>Click to append')
 .replace(/<select id="model"[\s\S]*?<textarea/,'<select hidden id="model"><option>medium</option></select><button id="listen" class="wide">Save audio for Colab</button><p>Transcribe this WAV in Colab, then open the returned SRT here.</p><textarea')
 .replace('First use downloads local processing tools','Browser matching')
 .replace('Fit to voice','Fit to speech')
 .replace('<script src="studio/editor.js">','<script src="web.js"></script><script src="studio/editor.js">')
 .replace('</head>','<link rel="stylesheet" href="web.css"></head>')
fs.writeFileSync('dist/index.html',html.replace('<title>','<link rel="icon" href="data:,"><title>'))
fs.copyFileSync('web/web.css','dist/web.css')
const assets=fx.bank('dist')
for(const s of Object.values(assets))s.file=s.file.slice(5)
fs.writeFileSync('dist/sounds.json',JSON.stringify(assets))
await build({entryPoints:['web/browser.js'],bundle:true,format:'iife',outfile:'dist/web.js',target:'chrome120'})
