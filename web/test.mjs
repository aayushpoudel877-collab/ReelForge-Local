import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--no-sandbox']})
try{
 const page=await browser.newPage()
 page.on('console',msg=>console.log(msg.text().slice(0,400)))
 page.on('pageerror',e=>console.error(e))
 page.on('dialog',async d=>{console.log('Dialog',d.message());await d.accept()})
 await page.goto('http://127.0.0.1:8080')
 await page.waitForSelector('#addFx',{timeout:15000})
 const send=async(selector,file)=>{
  const pick=page.waitForEvent('filechooser')
  await page.click(selector)
  await (await pick).setFiles(file)
 }
 await send('#import',['demo.mp4','photo.png'])
 await page.waitForSelector('#bin button')
 await page.click('#templates')
 await page.waitForFunction(()=>document.querySelectorAll('.clip').length>=3)
 await page.selectOption('#quality','720p')
 await page.selectOption('#ratio','16:9')
 async function save(sel,name){
  const result=page.waitForEvent('download',{timeout:70000})
  await page.click(sel)
  await (await result).saveAs(name)
 }
 await save('#save','test.rfzip')
 await send('#open','test.rfzip')
 await page.waitForFunction(()=>!document.querySelector('#status').textContent.includes('Unsaved'))
 await page.click('#title')
 await save('#export','test.mp4')
 await page.click('#matchPhoto')
 await send('#pickSource','photo.png');await send('#pickTarget','photo.png')
 await page.click('#photoBuild')
 await page.waitForFunction(()=>document.querySelectorAll('.clip').length>=6)
 await save('#still','test.png')
 console.log('Verified web project, montage, photo and MP4')
}finally{await browser.close()}
