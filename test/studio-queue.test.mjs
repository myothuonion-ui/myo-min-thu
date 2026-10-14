import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultStudioSettings } from '../supabase/functions/_shared/studio-layout.ts';
globalThis.Deno={env:{get:(name)=>({SUPABASE_URL:'https://project.example',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test'})[name]||''}};
const { chooseOutputMode, validateStudioEditInput, enqueueSchedule, processGenerationQueue, publishDuePosts } = await import('../supabase/functions/_shared/telegram-automation.ts');
const owner='12345678-1234-1234-1234-123456789abc';
const plan={chapter:1,mode:'fixed',counts:{vocab:0,grammar:0,blank:1,reading:0,listening:0},allowedTypes:['blank'],totalCount:1};
const schedule={id:'schedule',owner_id:owner,owner_email:'test@example.com',name:'Test',enabled:false,paused:false,output_mode:'auto',studio_settings:defaultStudioSettings(),chapter_plans:[plan],chapter_strategy:'sequential',chapters_per_run:1,rotation_cursor:0,rotation_question_offset:0,max_posts_per_run:1,post_interval_minutes:5};
const reply=(value)=>new Response(JSON.stringify(value));

test('type-specific image and text output does not alternate by question number',()=>{
  const settings=defaultStudioSettings();settings.outputs.blank='text';
  for(let sequence=1;sequence<8;sequence++){assert.equal(chooseOutputMode('auto','blank',sequence,undefined,settings),'text');assert.equal(chooseOutputMode('auto','reading',sequence,undefined,settings),'template');}
});
test('edited answer must match one complete choice, without truncating reading paragraphs',()=>{
  const item={type:'reading',title:'Test',passage:'첫 번째 문단입니다.\n\n두 번째 문단입니다.',question_text:'맞는 것은?',options:['한'.repeat(110),'둘째','셋째','넷째'].map((text,i)=>({id:i+1,text})),correct_option:1,correct_answer:'한'.repeat(110),explanation_mm:'첫째가 맞습니다.'};
  assert.equal(validateStudioEditInput(item).passage,item.passage);
  assert.equal(validateStudioEditInput(item).correct_answer,item.correct_answer);
  assert.throws(()=>validateStudioEditInput({...item,correct_answer:'wrong'}),/four different/);
  assert.throws(()=>validateStudioEditInput({...item,passage:'한'.repeat(20001)}),/No text was removed/);
});
test('preview enqueue stores an immutable snapshot, creates drafts and does not advance chapter rotation or send',async()=>{
  const original=globalThis.fetch;const updates=[];
  globalThis.fetch=async(url,init={})=>{
    assert.ok(!String(url).includes('api.telegram.org'));
    const path=String(url).split('/rest/v1/')[1];const body=init.body?JSON.parse(init.body):null;
    if(path.startsWith('telegram_studio_controls'))return reply([]);
    if(path.startsWith('telegram_schedules')){if(init.method==='PATCH')updates.push(body);return reply([schedule]);}
    if(path.startsWith('generation_jobs'))return reply([{id:'job'}]);
    if(path.startsWith('telegram_generation_tasks')){assert.equal(body[0].expected_count,1);return reply([]);}
    if(path.startsWith('telegram_schedule_runs')){
      if(init.method==='POST'){assert.equal(body.trigger,'preview');assert.equal(body.schedule_snapshot.studio_settings.version,1);return reply([{id:'run',...body}]);}
      return reply([{id:'run',schedule_id:'schedule',trigger:'preview',...body}]);
    }
    throw Error('Unexpected '+path);
  };
  try{const run=await enqueueSchedule({...schedule},'preview','preview:test');assert.equal(run.trigger,'preview');assert.ok(updates.every((update)=>!('rotation_cursor' in update)));}finally{globalThis.fetch=original;}
});
test('Pause stops queued generation before claiming work or calling a model',async()=>{
  const original=globalThis.fetch;let claimed=0;
  globalThis.fetch=async(url,init={})=>{
    assert.ok(String(url).includes('/rest/v1/'),'No model or Telegram request is allowed');
    const path=String(url).split('/rest/v1/')[1];
    if(init.method==='PATCH'){claimed++;return reply([]);}
    if(path.startsWith('telegram_studio_controls'))return reply([{paused:true}]);
    if(path.startsWith('telegram_schedules'))return reply([schedule]);
    if(path.startsWith('telegram_schedule_runs'))return reply([{id:'run',trigger:'preview'}]);
    if(path.includes('status=eq.running'))return reply([]);
    if(path.startsWith('telegram_generation_tasks'))return reply([{id:1,run_id:'run',schedule_id:'schedule'}]);
    return reply([]);
  };
  try{await processGenerationQueue(1);assert.equal(claimed,0);}finally{globalThis.fetch=original;}
});
test('a denied owner-wide delivery claim never reaches Telegram or reads private credentials',async()=>{
  for(const reason of ['paused','daily_limit','late','earlier_post','spacing']){
    const original=globalThis.fetch;let claims=0;
    globalThis.fetch=async(url,init={})=>{
      assert.ok(!String(url).includes('api.telegram.org'));
      const path=String(url).split('/rest/v1/')[1];
      assert.ok(!path.includes('connection_secret'));
      if(path.startsWith('rpc/claim_telegram_studio_item')){claims++;return reply({claimed:false,reason});}
      if(path.includes('status=eq.queued&publish_at='))return reply([{id:1,run_id:'run',sequence_number:1}]);
      if(path.startsWith('telegram_schedule_runs'))return reply([{id:'run',schedule_id:'schedule',requested_count:1}]);
      return reply([]);
    };
    try{await publishDuePosts(1);assert.equal(claims,1);}finally{globalThis.fetch=original;}
  }
});
