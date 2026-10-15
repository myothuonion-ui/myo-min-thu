import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTelegramDestination, telegramTokenHash } from '../supabase/functions/_shared/telegram-connection.ts';

globalThis.Deno={env:{get:name=>({SUPABASE_URL:'https://project.example',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test'})[name] || ''}};
const {connectTelegramBot,requireUser,sendTelegramTestMessage,callGeminiJson}=await import('../supabase/functions/_shared/telegram-automation.ts');
const token='123456:abcdefghijklmnopqrstuvwxyz123456789';
const owner='12345678-1234-1234-1234-123456789abc';

test('channel links, public post links and private post IDs normalize to the same destination',()=>{
  for(const value of ['@mychannel','https://t.me/mychannel','t.me/mychannel','https://telegram.me/mychannel','https://t.me/s/mychannel/34','https://t.me/mychannel/34?single']) assert.equal(normalizeTelegramDestination(value),'@mychannel');
  assert.equal(normalizeTelegramDestination('-1001234567890'),'-1001234567890');
  assert.equal(normalizeTelegramDestination('https://t.me/c/1234567890/34'),'-1001234567890');
});
test('foreign URLs and invite tokens never become a guessed channel',()=>{
  for(const value of ['https://evil.example/mychannel','https://t.me.evil.example/mychannel','https://x:t@t.me/mychannel','https://t.me/mychannel/invalid','tg://mychannel']) assert.throws(()=>normalizeTelegramDestination(value));
  assert.throws(()=>normalizeTelegramDestination('https://t.me/+InviteToken'),/private invite/);
});
test('only bot token and channel are sufficient; connect performs no bank login, AI check or external send',async()=>{
  const original=globalThis.fetch,calls=[];let stored;
  globalThis.fetch=async(url,init={})=>{
    calls.push(url);const body=init.body?JSON.parse(init.body):{};
    if(url.endsWith('/getMe'))return Response.json({ok:true,result:{id:123456,is_bot:true,username:'testbot'}});
    if(url.endsWith('/getChat')){assert.equal(body.chat_id,'@mychannel');return Response.json({ok:true,result:{id:-1001234567890,type:'channel',title:'Test',username:'mychannel'}});}
    if(url.endsWith('/getChatMember'))return Response.json({ok:true,result:{status:'administrator',can_post_messages:true}});
    if(url.includes('telegram_automation_owners?'))return Response.json([]);
    if(url.endsWith('/rpc/telegram_connect_bot')){stored=body;return Response.json(owner);}
    throw Error('Unexpected network request: '+url);
  };
  try{
    assert.equal(await connectTelegramBot({botToken:token,chatId:'https://t.me/mychannel'}),owner);
    assert.equal(stored.p_token_hash,await telegramTokenHash(token));
    const secret=JSON.parse(stored.p_secret_payload);assert.equal(secret.geminiKey,'');assert.equal(secret.nvidiaKey,'');assert.equal(secret.telegramChatId,'-1001234567890');
    assert.equal(calls.length,5);assert.ok(calls.every(url=>!/(auth\/v1|sendMessage|generativelanguage|nvidia)/.test(url)));
  }finally{globalThis.fetch=original;}
});
test('a bot without admin/post rights cannot create or alter a server connection',async()=>{
  const original=globalThis.fetch;let writes=0;
  globalThis.fetch=async(url)=>{
    if(url.endsWith('/getMe'))return Response.json({ok:true,result:{id:123456,is_bot:true}});
    if(url.endsWith('/getChat'))return Response.json({ok:true,result:{id:-1001234567890,type:'channel'}});
    if(url.endsWith('/getChatMember'))return Response.json({ok:true,result:{status:'member'}});
    writes++;throw Error('Unexpected database write');
  };
  try{await assert.rejects(connectTelegramBot({botToken:token,chatId:'@mychannel'}),/channel admin/);assert.equal(writes,0);}finally{globalThis.fetch=original;}
});
test('bot authorization scopes requests to the stored token hash without using database sign-in',async()=>{
  const original=globalThis.fetch;let valid=true;
  globalThis.fetch=async(url)=>{assert.ok(url.includes('telegram_automation_owners?'));assert.ok(url.includes(await telegramTokenHash(token)));return Response.json(valid?[{owner_id:owner,bot_id:123456}]:[]);};
  try{
    const request=new Request('https://project.example',{headers:{'x-telegram-bot-token':token}});
    assert.equal((await requireUser(request)).id,owner);
    valid=false;assert.equal((await requireUser(request)).status,401);
    assert.equal((await requireUser(new Request('https://project.example'))).status,401);
  }finally{globalThis.fetch=original;}
});

function mockChannelTest({ member='administrator', sendResult, sendError }={}) {
  const calls=[];
  const fetch=async(url,init={})=>{
    const body=init.body?JSON.parse(init.body):{};calls.push({url,body,method:init.method});
    if(url.endsWith('/rpc/telegram_get_user_connection_secret'))return Response.json(JSON.stringify({telegramToken:token,telegramChatId:'-1001234567890',geminiKey:'',nvidiaKey:''}));
    if(url.endsWith('/getMe'))return Response.json({ok:true,result:{id:123456,is_bot:true,username:'testbot'}});
    if(url.endsWith('/getChat'))return Response.json({ok:true,result:{id:-1001234567890,type:'channel',title:'Test channel'}});
    if(url.endsWith('/getChatMember'))return Response.json({ok:true,result:{status:member,can_post_messages:member==='administrator'}});
    if(url.endsWith('/sendMessage'))return sendError?Response.json({ok:false,description:sendError},{status:403}):Response.json({ok:true,result:sendResult??{message_id:42,chat:{id:-1001234567890}}});
    throw Error('Unexpected network request: '+url);
  };
  return {fetch,calls};
}

test('direct channel test sends the typed text with no AI keys and returns a real delivery receipt',async()=>{
  const original=globalThis.fetch,mock=mockChannelTest();globalThis.fetch=mock.fetch;
  try{
    const receipt=await sendTelegramTestMessage(owner,'  စမ်းသပ်စာ\n한국어  ');
    assert.equal(receipt.messageId,42);assert.equal(receipt.channelTitle,'Test channel');
    assert.equal(receipt.messageUrl,'https://t.me/c/1234567890/42');
    assert.equal(mock.calls.find(c=>c.url.endsWith('/sendMessage')).body.text,'စမ်းသပ်စာ\n한국어');
    assert.equal(mock.calls.length,5);
    assert.ok(mock.calls.every(c=>!/(auth\/v1|generativelanguage|nvidia|telegram_generation_tasks|telegram_run_items)/.test(c.url)));
  }finally{globalThis.fetch=original;}
});
test('test rechecks revoked admin rights before posting and never reports a false success',async()=>{
  const original=globalThis.fetch,mock=mockChannelTest({member:'member'});globalThis.fetch=mock.fetch;
  try{await assert.rejects(sendTelegramTestMessage(owner,'test'),/channel admin/);assert.ok(mock.calls.every(c=>!c.url.endsWith('/sendMessage')));}finally{globalThis.fetch=original;}
});
test('a Telegram send error remains visible and is not replaced by a success message',async()=>{
  const original=globalThis.fetch,mock=mockChannelTest({sendError:'Forbidden: bot is not a member of the channel chat'});globalThis.fetch=mock.fetch;
  try{await assert.rejects(sendTelegramTestMessage(owner,'test'),/Forbidden: bot is not a member/);}finally{globalThis.fetch=original;}
});
test('a missing Telegram message ID is an uncertain outcome, never a delivered test',async()=>{
  const original=globalThis.fetch,mock=mockChannelTest({sendResult:{chat:{id:-1001234567890}}});globalThis.fetch=mock.fetch;
  try{await assert.rejects(sendTelegramTestMessage(owner,'test'),/did not return a delivery receipt/);}finally{globalThis.fetch=original;}
});
test('a depleted Telegram generation model falls back to the same models used by Create',async()=>{
  const original=globalThis.fetch,originalEnv=globalThis.Deno.env.get,calls=[];
  globalThis.Deno.env.get=name=>name==='GEMINI_MODEL'?'gemini-3.8-flash':originalEnv(name);
  globalThis.fetch=async(url,init)=>{
    calls.push(url);assert.equal(init.headers['x-goog-api-key'],'test-key');
    return calls.length===1?Response.json({error:{message:'Quota exceeded; retry in 16 hours'}},{status:429}):Response.json({candidates:[{content:{parts:[{text:'{"questions":[]}'}]}}]});
  };
  try{
    assert.equal(await callGeminiJson('test','test-key\u200b'),' {"questions":[]}'.trim());
    assert.equal(calls.length,2);assert.ok(calls[0].includes('gemini-3.8-flash'));assert.ok(calls[1].includes('gemini-3.1-pro-preview'));
  }finally{globalThis.fetch=original;globalThis.Deno.env.get=originalEnv;}
});
test('Gemini timeouts try another model but invalid credentials stop immediately',async()=>{
  const original=globalThis.fetch;let calls=0;
  try{
    globalThis.fetch=async()=>{calls++;if(calls===1)throw new DOMException('Signal timed out.','TimeoutError');return Response.json({candidates:[{content:{parts:[{text:'{}'}]}}]});};
    assert.equal(await callGeminiJson('test','key'),'{}');assert.equal(calls,2);
    calls=0;globalThis.fetch=async()=>{calls++;return Response.json({error:{message:'API key invalid'}},{status:401});};
    await assert.rejects(callGeminiJson('test','key'),/API key invalid/);assert.equal(calls,1);
  }finally{globalThis.fetch=original;}
});
