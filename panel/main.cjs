const {app,BrowserWindow,dialog,ipcMain,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs');
const root=path.dirname(__dirname),src=path.join(__dirname,'source'),out=path.join(root,'out');
const smoke=process.argv.includes('--check-panel');
app.setPath('userData',path.join(__dirname,'profile'));
app.disableHardwareAcceleration();
let win;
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
app.whenReady().then(async()=>{
 fs.mkdirSync(out,{recursive:true});
 win=new BrowserWindow({width:1180,height:860,minWidth:520,minHeight:600,backgroundColor:'#202126',show:!smoke,
  webPreferences:{nodeIntegration:true,contextIsolation:false,webSecurity:true,webviewTag:false}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((a,b,cb)=>cb(false));
 win.webContents.session.webRequest.onBeforeRequest((details,cb)=>cb({cancel:! /^(file|data|blob|devtools):/.test(details.url)}));
 win.removeMenu();
 if(smoke){
  win.webContents.on('console-message',(e,...args)=>console.log(...args));
  for(const page of ['reel','auto']){
   await open(page);
   const result=await win.webContents.executeJavaScript('window.panelTest()');
   if(result!=='ok')throw Error('Panel did not initialize: '+page);
   console.log(page,'controls ready');
  }
  app.exit(0);
 }else await open(process.argv.includes('--auto')?'auto':'reel');
}).catch(e=>{console.error(e);app.exit(1)});
app.on('window-all-closed',()=>app.quit());
