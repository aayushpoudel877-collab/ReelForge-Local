(()=>{
 const {ipcRenderer:ipc}=require('electron');
 const path=require('node:path'),fs=require('node:fs');
 const root=path.resolve(__dirname,'../..');
 window.__adobe_cep__={
  getHostEnvironment:()=>JSON.stringify({appName:'ReelForge',appVersion:'1.5'}),
  async evalScript(call,reply){
   const ok=v=>reply('OK\n'+v);
   try{
    if(call==='cpHome()')return ok('ReelForge\t'+encodeURIComponent(path.join(root,'out','project')));
    if(call==='cpFootage()'){
     const files=await ipc.invoke('pick','Choose a previous cut or other footage',true,'out');
     return ok(['media',...files.reverse().map(f=>'clip\t'+encodeURIComponent(f))].join('\n'));
    }
    if(call.startsWith('cpPick(')){
     const [title,filter,many]=JSON.parse('['+call.slice(7,-1).replace(/, undefined$/,', false')+']');
     const files=await ipc.invoke('pick',title,!!many,/reference/i.test(title)?'reference':'raw');
     return ok(files.map(encodeURIComponent).join('\n'));
    }
    throw Error('This operation requires the Adobe host: '+call.split('(')[0]);
   }catch(err){reply('ERR\n'+encodeURIComponent(err.message))}
  }
 };
 window.addEventListener('DOMContentLoaded',()=>{
  document.querySelector('#where').value='new';
  document.querySelector('#where').closest('label').hidden=true;
  const bar=document.querySelector('nav');
  bar.replaceChildren();
  for(const [key,name] of [['reel','Reel Editor'],['auto','Auto Edit'],['out','Open exports']]){
   const b=document.createElement('button'); b.textContent=name;
   if(key===TOOL)b.setAttribute('aria-current','page');
   b.onclick=()=>{if(key==='out')ipc.invoke('folder');else if(!locked&&key!==TOOL&&confirm('Switch editors? Export first to keep the current draft.'))ipc.send('page',key)};
   bar.append(b);
  }
  document.getElementById('add').onclick=()=>ipc.invoke('folder');
 });
 window.panelTest=async()=>{
  if(typeof made==='undefined'||typeof placed!=='function'||!document.querySelector('#make').onclick)throw Error('Missing editor bindings');
  if(TOOL==='reel'){
   document.getElementById('tab-feedback').click();
   if(document.getElementById('feedback').hidden||!document.getElementById('redo').onclick||typeof Feedback.understand!=='function')throw Error('Missing feedback');
   document.getElementById('tab-reference').click();
   if(document.getElementById('reference').hidden)throw Error('Missing reference');
  }
  if(!(await host('cpHome()')).startsWith('ReelForge'))throw Error('Missing workspace');
  return 'ok';
 };
})();
