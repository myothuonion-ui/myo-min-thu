import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultStudioSettings, normalizeStudioSettings, renderStudioPages, studioTextParts, CARD_MAX_HEIGHT } from '../supabase/functions/_shared/studio-layout.ts';

const question = { type:'reading', title:'작업 안내', question_text:'이 글의 내용과 같은 것은 무엇입니까?', options:['안전 장비를 착용합니다.','작업 중에 뛰어다닙니다.','문을 항상 닫습니다.','매일 휴무입니다.'].map((text,i)=>({id:i+1,text})),correct_option:1,correct_answer:'안전 장비를 착용합니다.',explanation_mm:'လုပ်ငန်းခွင်တွင် အကာအကွယ်ပစ္စည်း ဝတ်ဆင်ရပါမယ်။' };
const compact = (text)=>text.replace(/\s/g,'');

test('long reading keeps every passage character and all choices together at readable sizes',()=>{
  const passage = Array.from({length:32},(_,i)=>`${i+1}. 작업을 시작하기 전에 안전 장비를 확인하고 설명을 잘 읽으세요.\n`).join('\n');
  for(const theme of ['mint','exam','soft']) {
    const settings=defaultStudioSettings();settings.themes.reading=theme;
    const pages=renderStudioPages(8,{...question,passage},3,settings);
    assert.ok(pages.length>1 && pages.length<=10);
    assert.equal(compact(pages.flatMap((p)=>p.passageLines).join('')),compact(passage));
    assert.equal(pages.filter((p)=>p.questionPage).length,1);
    assert.equal(pages.at(-1).questionPage,true);
    for(const page of pages) { assert.ok(page.height<=CARD_MAX_HEIGHT);assert.doesNotMatch(page.svg,/လုပ်ငန်းခွင်/); }
    for(const option of question.options) assert.ok(pages.at(-1).svg.includes(option.text));
    assert.match(pages.at(-1).svg,/font-size="40"/);
  }
});

test('short and medium cards resize without changing page count with branding or device width',()=>{
  const settings=defaultStudioSettings();const item={...question,passage:'회사에서는 안전을 위해 보호 장비를 사용합니다.'};
  const a=renderStudioPages(1,item,1,settings);assert.equal(a.length,1);
  settings.branding.logoText='မြန်မာကိုရီးယားစာလေ့လာရေး';settings.branding.footer='Practice every day';
  const b=renderStudioPages(1,item,1,settings);assert.equal(b.length,1);assert.equal(a[0].height,b[0].height);
});

test('listening images hide transcripts, answers and explanations',()=>{
  const item={...question,type:'listening',transcript_kr:'NEVER_DISPLAY_THIS_TRANSCRIPT',passage:'NEVER_DISPLAY_PASSAGE',correct_answer:'NEVER_DISPLAY_ANSWER',explanation_mm:'NEVER_DISPLAY_EXPLANATION'};
  const pages=renderStudioPages(1,item,1,defaultStudioSettings());
  assert.doesNotMatch(pages[0].svg,/NEVER_DISPLAY/);assert.match(pages[0].svg,/Listen to the attached audio/);
  const text=studioTextParts(1,item,1,defaultStudioSettings().branding).join('\n');assert.doesNotMatch(text,/NEVER_DISPLAY_THIS_TRANSCRIPT|NEVER_DISPLAY_PASSAGE/);
});

test('custom branding escapes markup and only raster data logos are accepted',()=>{
  const settings=defaultStudioSettings();settings.branding.logoText='<script>&channel';
  const svg=renderStudioPages(1,question,1,settings)[0].svg;
  assert.match(svg,/&lt;script&gt;&amp;channel/);assert.doesNotMatch(svg,/<script>/);
  assert.throws(()=>normalizeStudioSettings({branding:{logo:'https://example.com/logo.svg'}}),/PNG/);
  assert.throws(()=>normalizeStudioSettings({branding:{logo:'data:image/svg+xml;base64,abcd'}}),/PNG/);
});

test('text output preserves long passages and hides the complete solution in a spoiler',()=>{
  const passage='읽기 연습 <안전> & 확인하세요. '.repeat(450);
  const parts=studioTextParts(3,{...question,passage},5,defaultStudioSettings().branding);
  assert.ok(parts.length>1);
  for(const part of parts) assert.ok(part.replace(/<[^>]*>/g,'').replace(/&lt;|&gt;|&amp;/g,'x').length<=4096);
  const joined=parts.join('\n').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  assert.equal((joined.match(/읽기 연습/g)||[]).length,450);
  assert.match(joined,/<tg-spoiler>အဖြေမှန်:[\s\S]*လုပ်ငန်းခွင်[\s\S]*<\/tg-spoiler>/);
});

test('excessive cards fail explicitly without silently clipping or replacing output',()=>{
  assert.throws(()=>renderStudioPages(1,{...question,passage:'한'.repeat(20000)},1,defaultStudioSettings()),/more than 10/);
  assert.throws(()=>renderStudioPages(1,{...question,question_text:'한'.repeat(1000)},1,defaultStudioSettings()),/fit together/);
});
