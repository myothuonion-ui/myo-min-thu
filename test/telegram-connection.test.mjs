import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTelegramDestination, telegramTokenHash } from '../supabase/functions/_shared/telegram-connection.ts';

globalThis.Deno={env:{get:name=>({SUPABASE_URL:'https://project.example',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test'})[name] || ''}};
const {connectTelegramBot,requireUser}=await import('../supabase/functions/_shared/telegram-automation.ts');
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
