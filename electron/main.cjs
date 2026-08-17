const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const secretsFile = () => path.join(app.getPath('userData'), 'secure-store.json');
function readStore(){try{return JSON.parse(fs.readFileSync(secretsFile(),'utf8'));}catch{return {};}}
function writeStore(store){fs.mkdirSync(path.dirname(secretsFile()),{recursive:true});fs.writeFileSync(secretsFile(),JSON.stringify(store),{mode:0o600});}
ipcMain.handle('mt:secure-set',async(_e,key,value)=>{if(!safeStorage.isEncryptionAvailable())throw new Error('Windows secure storage is unavailable.');const s=readStore();s[key]=safeStorage.encryptString(String(value)).toString('base64');writeStore(s);return true;});
ipcMain.handle('mt:secure-get',async(_e,key)=>{const s=readStore();if(!s[key]||!safeStorage.isEncryptionAvailable())return null;return safeStorage.decryptString(Buffer.from(s[key],'base64'));});
ipcMain.handle('mt:secure-remove',async(_e,key)=>{const s=readStore();delete s[key];writeStore(s);return true;});
ipcMain.handle('mt:open-external', async (_event, url) => {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) throw new Error('Only HTTPS update links are allowed.');
  await shell.openExternal(url);
  return true;
});
ipcMain.handle('mt:glm-chat',async(_e,{apiKey,prompt})=>{const r=await fetch('https://integrate.api.nvidia.com/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${apiKey}`},body:JSON.stringify({model:'z-ai/glm-5.2',messages:[{role:'user',content:prompt}]})});const t=await r.text();if(!r.ok)throw new Error(`NVIDIA API failed (${r.status}): ${t}`);return JSON.parse(t);});
ipcMain.handle('mt:generate-image',async(_e,{prompt,accountId,apiToken,imageBase64})=>{const form=new FormData();form.append('prompt',prompt);form.append('width','1024');form.append('height','1024');if(imageBase64){const blob=new Blob([Buffer.from(imageBase64,'base64')],{type:'image/png'});form.append('input_image_0',blob,'image.png');}const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,{method:'POST',headers:{Authorization:`Bearer ${apiToken}`},body:form});if(!r.ok)throw new Error(`Cloudflare API failed (${r.status}): ${await r.text()}`);const ct=r.headers.get('content-type')||'';if(ct.includes('application/json')){const j=await r.json();if(j?.result?.image)return{image:j.result.image};throw new Error('Cloudflare returned an unexpected JSON response.');}return{image:Buffer.from(await r.arrayBuffer()).toString('base64')};});
function createWindow(){const win=new BrowserWindow({width:1280,height:900,minWidth:900,minHeight:700,title:'MT EPS TOPIK',webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true}});win.removeMenu();win.loadFile(path.join(__dirname,'..','dist','index.html'));}
app.whenReady().then(()=>{createWindow();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});});app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
