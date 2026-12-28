// Batch export an existing browser project in an interactive notebook runtime.
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
const root=path.resolve('dist')
const server=createServer(async(req,res)=>{
 const file=path.resolve(root,'.'+req.url)
 if(!file.startsWith(root+path.sep))return res.writeHead(403).end()
 try{
  const data=await readFile(file)
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.ttf':'font/ttf'})[path.extname(file)]||'application/octet-stream')
  res.end(data)
 }catch{res.writeHead(404).end()}
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--disable-dev-shm-usage']})
try{
 const page=await browser.newPage()
 const base='http://127.0.0.1:'+server.address().port
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 page.on('dialog',async d=>{console.error(d.message());await d.dismiss();await page.close()})
 page.on('pageerror',e=>console.error(e))
 await page.goto(base+'/index.html')
 await page.waitForSelector('#addFx')
 const pick=page.waitForEvent('filechooser')
 await page.click('#open')
 await (await pick).setFiles(path.resolve(process.argv[2]))
 await page.waitForSelector('.clip',{timeout:120000})
 const result=page.waitForEvent('download',{timeout:1800000})
 await page.click('#export')
 await (await result).saveAs(path.resolve(process.argv[3]))
 console.log('Cloud render completed')
}finally{await browser.close();server.close()}
