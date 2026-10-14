const { test,after }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,IS_REACT_ACT_ENVIRONMENT:true});
const React=require('react');const {act}=React;const {createRoot}=require('react-dom/client');
const dir=fs.mkdtempSync(path.resolve('node_modules/.cache/studio-ui-'));const bundle=path.join(dir,'workspace.cjs');
require('esbuild').buildSync({entryPoints:[path.resolve('components/TelegramStudioWorkspace.tsx')],outfile:bundle,bundle:true,platform:'node',format:'cjs',external:['react'],define:{'import.meta.env.BASE_URL':'"./"'},logLevel:'silent'});
const {TelegramStudioWorkspace}=require(bundle);
localStorage.setItem('eps_telegram_bot_token','123456:abcdefghijklmnopqrstuvwxyz123456789');
localStorage.setItem('eps_content_bank_admin_session',JSON.stringify({access_token:'fake_test_token',refresh_token:'fake_refresh',expires_at:Date.now()+3600000}));
const settings={version:1,themes:{vocab:'mint',grammar:'soft',blank:'mint',reading:'exam',listening:'soft'},outputs:{vocab:'template',grammar:'template',blank:'template',reading:'template',listening:'template'},branding:{logo:'',logoText:'MT EPS TOPIK',footer:'Practice',position:'header',opacity:1}};
const schedule={id:'12345678-1234-1234-1234-123456789abc',name:'Chapter 1',enabled:false,paused:false,timezone:'Asia/Seoul',localTime:'20:00',postTimes:['20:00'],postIntervalMinutes:5,maxPostsPerRun:1,daysOfWeek:[1],difficulty:'mixed',captionStyle:'mixed',outputMode:'auto',chapterStrategy:'sequential',chaptersPerRun:1,chapterPlans:[{chapter:1,mode:'fixed',counts:{vocab:0,grammar:0,blank:1,reading:0,listening:0},totalCount:1,allowedTypes:['blank']}],studioSettings:settings};
const content={type:'blank',title:'Practice',question_text:'빈칸에 알맞은 것을 고르세요.',options:['첫째','둘째','셋째','넷째'].map((text,i)=>({id:i+1,text})),correct_option:1,correct_answer:'첫째',explanation_mm:'ပထမအဖြေက မှန်ပါတယ်။'};
let post={id:1,runId:'run',scheduleId:schedule.id,sequence:1,chapter:1,type:'blank',status:'draft',publishAt:null,outputMode:'template',content,studioSettings:settings,imageCount:1,qaStatus:'approved',revision:0,questionText:content.question_text,options:content.options.map((o)=>o.text),error:null};
let trigger='preview';const actions=[];const original=globalThis.fetch;
globalThis.fetch=async(_url,init={})=>{
  const body=init.body?JSON.parse(init.body):null;
  if(body){actions.push(body);if(body.action==='edit_post')post={...post,status:'editing',qaStatus:'checking',content:body.content,studioSettings:body.studioSettings,revision:1};if(body.action==='publish_preview'){post={...post,status:'queued',publishAt:body.startAt};trigger='manual';}if(body.action==='save_controls')controls={...body.controls};return new Response(JSON.stringify({ok:true}));}
  return new Response(JSON.stringify({controls,configured:{telegram:true,gemini:true,nvidia:true,ready:true},connection:null,schedules:[schedule],recentRuns:[{id:'run',scheduleId:schedule.id,status:'queued',trigger,requestedCount:1,generatedCount:1,publishedCount:0,duplicateCount:0,createdAt:new Date().toISOString()}],queuedPosts:[post]}));
};
let controls={paused:false,dailyLimit:5,timezone:'Asia/Seoul'};
const root=createRoot(document.getElementById('root'));
const button=(text,scope=document)=>[...scope.querySelectorAll('button')].find((b)=>b.textContent.trim()===text);
const click=async(text,scope)=>act(async()=>button(text,scope).click());
const edit=async(element,value)=>act(async()=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element),'value').set.call(element,value);element.dispatchEvent(new window.Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));});
after(async()=>{await act(async()=>root.unmount());globalThis.fetch=original;dom.window.close();fs.rmSync(dir,{recursive:true,force:true});});

test('opening a generated preview shows a card without sending or queuing it',async()=>{
  await act(async()=>root.render(React.createElement(TelegramStudioWorkspace)));
  await click('Preview',document.querySelector('nav[aria-label="Telegram Studio sections"]'));
  assert.ok(document.querySelector('article').textContent.includes('QA passed'));
  assert.equal(actions.length,0);assert.equal(button('Publish to queue').disabled,false);
  await click('Preview',document.querySelector('article'));
  assert.ok(document.querySelector('[data-studio-preview] svg'));
  await click('Close',document.querySelector('[role="dialog"]'));
});
test('editing choices, answer and branding sends the new complete structured card for QA',async()=>{
  await click('Edit card',document.querySelector('article'));
  const dialog=document.querySelector('[role="dialog"]');
  await edit(dialog.querySelector('[aria-label="Choice 2"]'),'새로운 정답');
  await edit(dialog.querySelector('[aria-label="Correct answer"]'),'2');
  await click('Theme & branding',dialog);
  await edit(dialog.querySelector('[aria-label="Blank theme"]'),'exam');
  await edit(dialog.querySelector('[aria-label="Logo text"]'),'My Korean Channel');
  await click('Save & recheck with AI',dialog);
  const body=actions.find((a)=>a.action==='edit_post');
  assert.equal(body.content.correct_answer,'새로운 정답');assert.equal(body.content.correct_option,2);assert.equal(body.studioSettings.themes.blank,'exam');assert.equal(body.studioSettings.branding.logoText,'My Korean Channel');assert.equal(body.revision,0);
  assert.equal(button('Publish to queue').disabled,true);
  assert.equal(actions.filter((a)=>a.action==='publish_preview').length,0);
});
test('publication requires explicit action after QA and converts the chosen Korean time correctly',async()=>{
  post={...post,status:'held',qaStatus:'approved'};
  await click('Refresh');
  await edit(document.querySelector('[aria-label="Publish start time"]'),'2026-10-20T20:00');
  await edit(document.querySelector('[aria-label="Publication interval"]'),'3');
  await click('Publish to queue');
  const body=actions.find((a)=>a.action==='publish_preview');
  assert.equal(body.startAt,'2026-10-20T11:00:00.000Z');assert.equal(body.intervalMinutes,3);
  assert.equal(document.querySelector('nav[aria-label="Telegram Studio sections"] [aria-current="page"]').textContent,'Queue');
});
test('global Pause is saved with the owner-wide daily cap and timezone',async()=>{
  await click('Pause Studio');
  const body=actions.find((a)=>a.action==='save_controls');
  assert.equal(body.controls.paused,true);assert.equal(body.controls.dailyLimit,5);assert.equal(body.controls.timezone,'Asia/Seoul');assert.ok(button('Resume Studio'));
});
