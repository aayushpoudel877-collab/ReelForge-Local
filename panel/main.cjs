const {app,BrowserWindow,dialog,ipcMain,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs');
const root=path.dirname(__dirname),src=path.join(__dirname,'source'),out=path.join(root,'out');
const smoke=process.argv.includes('--check-panel');
app.setPath('userData',path.join(__dirname,'profile'));
if(smoke||process.argv.includes('--check-timeline'))app.disableHardwareAcceleration();
let win, timeline, loading;
const checkTimeline=process.argv.includes('--check-timeline');
const isTimeline=e=>{if(e.sender!==timeline?.webContents)throw Error('Unexpected timeline')};
ipcMain.handle('open',async(e,multi,extensions,cut)=>{
 isTimeline(e);
 const r=await dialog.showOpenDialog(timeline,{defaultPath:cut?out:path.join(root,'raw'),properties:multi?['openFile','multiSelections']:['openFile'],filters:[{name:'Media and projects',extensions}]});
 return r.filePaths;
});
ipcMain.handle('save',async(e,ext)=>{
 isTimeline(e);
 if(!['mp4','srt','framecut','png'].includes(ext))throw Error('Invalid format');
 return (await dialog.showSaveDialog(timeline,{defaultPath:path.join(out,'Untitled.'+ext),filters:[{name:ext,extensions:[ext]}]})).filePath
});
ipcMain.on('show-panel',async(e,page)=>{
 isTimeline(e);
 if(!win||win.isDestroyed())createPanel(page);
 else {win.show();win.focus();if(!win.webContents.getURL().endsWith('/'+page+'.html')&&(await dialog.showMessageBox(win,{message:'Switch editors? Unsaved panel work will be lost.',buttons:['Stay','Switch'],defaultId:0,cancelId:0})).response===1)await open(page)}
});
ipcMain.handle('timeline',async(e,file)=>{
 valid(e.sender);
 if(file&&(!path.resolve(file).startsWith(out+path.sep)||!file.endsWith('.mp4')))throw Error('Unexpected output');
 await showTimeline();
 if(file)timeline.webContents.send('import-cut',file);
});
async function showTimeline(){
 if(timeline&&!timeline.isDestroyed()){timeline.show();timeline.focus();return loading}
 timeline=new BrowserWindow({width:1500,height:940,minWidth:1020,minHeight:660,backgroundColor:'#101114',show:!checkTimeline,autoHideMenuBar:true,
  webPreferences:{preload:path.join(src,'studio','bridge.js'),sandbox:false,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,additionalArguments:[checkTimeline?'--verify':'--normal']}});
 timeline.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 timeline.webContents.on('will-navigate',e=>e.preventDefault());
 loading=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Timeline startup timeout')),90000);
  ipcMain.once('timeline-ready',e=>{isTimeline(e);clearTimeout(timer);resolve()});
  timeline.once('closed',()=>{clearTimeout(timer);if(!timeline?.isDestroyed())return;ipcMain.removeAllListeners('timeline-ready')});
 });
 if(checkTimeline){
  timeline.webContents.on('console-message',(_,d,msg)=>console.log(d.message??msg));
  timeline.webContents.on('preload-error',(_,f,e)=>console.error(e));
  ipcMain.once('verified',(_,error)=>{console.log(error||'Timeline export verified');app.exit(error?1:0)});
  setTimeout(()=>app.exit(2),240000);
 }
 await timeline.loadFile(path.join(src,'studio','index.html'));
 return loading;
}
function open(page){
 if(!['reel','auto'].includes(page))throw Error('Unsupported page');
 return win.loadFile(path.join(src,page+'.html'));
}
function valid(sender){
 if(sender!==win.webContents)throw Error('Unexpected window');
}
ipcMain.handle('pick',async(e,title,many,group)=>{
 valid(e.sender);
 const result=await dialog.showOpenDialog(win,{title,defaultPath:path.join(root,group==='reference'?'reference':group==='out'?'out':'raw'),properties:many?['openFile','multiSelections']:['openFile']});
 return result.filePaths;
});
ipcMain.handle('folder',async e=>{valid(e.sender);return shell.openPath(out)});
ipcMain.on('page',(e,page)=>{valid(e.sender);open(page)});
async function createPanel(page){
 win=new BrowserWindow({width:1180,height:860,minWidth:520,minHeight:600,backgroundColor:'#202126',show:!smoke,
  webPreferences:{nodeIntegration:true,contextIsolation:false,webSecurity:true,webviewTag:false}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((a,b,cb)=>cb(false));
 win.webContents.session.webRequest.onBeforeRequest((details,cb)=>cb({cancel:! /^(file|data|blob|devtools):/.test(details.url)}));
 win.removeMenu();
 if(smoke){
  setTimeout(()=>app.exit(3),240000);
  win.webContents.on('console-message',(e,...args)=>console.log(...args));
  for(const page of ['reel','auto']){
   await open(page);
   const result=await win.webContents.executeJavaScript('window.panelTest()');
   if(result!=='ok')throw Error('Panel did not initialize: '+page);
   console.log(page,'controls ready');
  }
  app.exit(0);
 }else await open(page);
}
app.whenReady().then(async()=>{
 fs.mkdirSync(out,{recursive:true});
 if(checkTimeline||process.argv.includes('--timeline'))await showTimeline();
 else await createPanel(process.argv.includes('--auto')?'auto':'reel');
}).catch(e=>{console.error(e);app.exit(1)});
app.on('window-all-closed',()=>app.quit());
