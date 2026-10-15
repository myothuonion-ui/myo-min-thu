const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,CustomEvent:dom.window.CustomEvent,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true});
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client');
const dir=fs.mkdtempSync(path.resolve('node_modules/.cache/bot-connection-')),bundle=path.join(dir,'test.cjs');
require('esbuild').buildSync({stdin:{contents:"export {TelegramAutomationPanel} from './components/TelegramAutomationPanel.tsx'; export {AppSettingsPanel} from './components/AppSettingsPanel.tsx'; export * from './services/telegramAutomationService.ts'; export {saveProviderSettings,getProviderSettings} from './services/appSettingsService.ts';",resolveDir:process.cwd()},outfile:bundle,bundle:true,platform:'node',format:'cjs',external:['react'],define:{'import.meta.env.BASE_URL':'"./"'},logLevel:'silent'});
const app=require(bundle),root=createRoot(document.getElementById('root'));
const token='123456:abcdefghijklmnopqrstuvwxyz123456789';
const bankSession=JSON.stringify({access_token:'existing-bank-session',refresh_token:'existing-bank-refresh',expires_at:Date.now()+3600000});
localStorage.setItem('eps_content_bank_admin_session',bankSession);
const dashboard={configured:{telegram:true,gemini:false,nvidia:false,ready:false},destination:'@mychannel',connection:{connected:true,name:'Channel',botUsername:'@testbot',destination:'@mychannel',channelTitle:'Channel',geminiReady:false,nvidiaReady:false},schedules:[],recentRuns:[],queuedPosts:[]};
const calls=[],original=globalThis.fetch;
let testSendError=false;
globalThis.fetch=async(url,init={})=>{
  const body=init.body?JSON.parse(init.body):null;calls.push({url,init,body});
  if(url.includes('/auth/v1/token')){
    assert.equal(body.email,'owner@example.com');assert.equal(body.password,'database-test-password');assert.equal(init.headers['x-telegram-bot-token'],undefined);
    return Response.json({access_token:'new-bank-session',refresh_token:'new-bank-refresh',expires_in:3600,user:{email:'owner@example.com'}});
  }
  if(url.endsWith('/save-draft'))return Response.json({configured:true,authenticated:true,authorized:true,mode:'edge_function',email:'owner@example.com'});
  if(body?.action==='save_connection')return Response.json({dashboard});
  if(body?.action==='test_send')return testSendError?Response.json({error:'Forbidden: bot cannot post in this channel'},{status:422}):Response.json({message:'Test message sent to your Telegram channel.',messageId:42,channelTitle:'Channel',botUsername:'@testbot',destination:'-1001234567890',messageUrl:'https://t.me/c/1234567890/42',sentAt:new Date().toISOString()});
  if(body?.action==='preview_schedule')return Response.json({run:{id:'run',status:'queued'}});
  return Response.json(dashboard);
};
const button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
const input=text=>{const label=[...document.querySelectorAll('label')].find(l=>l.textContent.trim().startsWith(text));return label.querySelector('input') || document.getElementById(label.htmlFor) || label.parentElement.querySelector('input');};
const edit=async(el,value)=>act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new window.Event('input',{bubbles:true}));});
after(async()=>{await act(async()=>root.unmount());globalThis.fetch=original;dom.window.close();fs.rmSync(dir,{recursive:true,force:true});});

test('unconnected Telegram opens without using an existing Content Bank account',async()=>{
  await act(async()=>root.render(React.createElement(app.TelegramAutomationPanel,{section:'connection'})));
  assert.equal(calls.length,0);assert.ok(input('Bot Token'));assert.ok(input('Channel link or ID'));
  assert.ok(button('Connect Telegram'));assert.equal(button('First-time Sign Up'),undefined);
});
test('two-field connection succeeds with no AI keys and leaves database session intact',async()=>{
  await edit(input('Bot Token'),token);await edit(input('Channel link or ID'),'https://t.me/mychannel');
  await act(async()=>button('Connect Telegram').click());
  const request=calls.find(c=>c.body?.action==='save_connection');assert.equal(request.body.connection.chatId,'@mychannel');assert.equal(request.body.connection.botToken,token);
  assert.equal(request.init.headers.Authorization,undefined);assert.equal(localStorage.getItem('eps_content_bank_admin_session'),bankSession);
  assert.equal(localStorage.getItem('eps_telegram_bot_token'),token);assert.ok(button('Send test'));assert.equal(calls.length,1);
  assert.ok(document.body.textContent.includes('Bot and channel connected'));
});
test('typed channel test works without provider keys and shows the channel delivery receipt',async()=>{
  const field=document.querySelector('textarea[aria-label="Test message"]');
  await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(field,'မြန်မာစာ Telegram test');field.dispatchEvent(new window.Event('input',{bubbles:true}));});
  await act(async()=>button('Send test').click());
  const request=calls.find(c=>c.body?.action==='test_send');
  assert.equal(request.body.text,'မြန်မာစာ Telegram test');assert.equal(request.body.providerKeys,undefined);
  assert.equal(request.init.headers['x-telegram-bot-token'],token);
  assert.equal(request.init.headers.Authorization,undefined);
  assert.ok(document.body.textContent.includes('Test delivered · Message #42'));
  assert.equal(document.querySelector('a[href="https://t.me/c/1234567890/42"]').textContent,'Open test in Telegram');
  assert.equal(localStorage.getItem('eps_content_bank_admin_session'),bankSession);
});
test('failed test replaces the success receipt with the actual Telegram error and keeps bot authorization',async()=>{
  testSendError=true;
  await act(async()=>button('Send test').click());
  assert.ok(document.querySelector('[role="alert"]').textContent.includes('Forbidden: bot cannot post'));
  assert.ok(!document.body.textContent.includes('Test delivered · Message #42'));
  assert.equal(localStorage.getItem('eps_telegram_bot_token'),token);
  testSendError=false;
});
test('generation receives keys added later and uses bot proof, independently of bank login',async()=>{
  await act(async()=>app.saveProviderSettings({...app.getProviderSettings(),geminiApiKey:'g'.repeat(30),glmApiKey:'n'.repeat(30)}));
  await app.previewTelegramSchedule('plan');
  const request=calls.find(c=>c.body?.action==='preview_schedule');assert.equal(request.init.headers['x-telegram-bot-token'],token);
  assert.equal(request.body.providerKeys.geminiApiKey,'g'.repeat(30));assert.equal(request.body.providerKeys.nvidiaApiKey,'n'.repeat(30));
  assert.equal(request.init.headers.Authorization,undefined);assert.equal(localStorage.getItem('eps_content_bank_admin_session'),bankSession);
});
test('Settings sign-in explicitly targets the original content database',async()=>{
  localStorage.removeItem('eps_content_bank_admin_session');
  await act(async()=>root.render(React.createElement(app.AppSettingsPanel,{embedded:true})));
  assert.ok(button('Database'));assert.equal(button('First-time Sign Up'),undefined);
  assert.ok(document.body.textContent.includes('Use the email and password for your connected content database'));
  await edit(input('Email'),'owner@example.com');await edit(input('Password'),'database-test-password');
  await act(async()=>button('Sign In').click());
  assert.ok(document.body.textContent.includes('Content database connected.'));
  assert.equal(localStorage.getItem('eps_telegram_bot_token'),token);
});
test('database Sign Out keeps the bot connection working',async()=>{
  await act(async()=>button('Sign Out').click());assert.equal(localStorage.getItem('eps_content_bank_admin_session'),null);
  assert.equal((await app.getTelegramAutomationDashboard()).configured.telegram,true);
  assert.equal(calls.at(-1).init.headers['x-telegram-bot-token'],token);assert.equal(calls.at(-1).init.headers.Authorization,undefined);
});
