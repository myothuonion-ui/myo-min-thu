// Local visual QA; @resvg/resvg-wasm 2.6.2 is the production renderer.
import fs from 'node:fs';
import {createStudioTextShaper} from '../supabase/functions/_shared/studio-text-shaping.ts';
import hbPromise from 'harfbuzzjs';
import {initWasm,Resvg} from '@resvg/resvg-wasm';
import {renderStudioPages,defaultStudioSettings} from '../supabase/functions/_shared/studio-layout.ts';
const out=process.env.MT_STUDIO_QA_OUTPUT || '../studio-native-qa';fs.mkdirSync(out,{recursive:true});
await initWasm(fs.readFileSync('supabase/functions/_shared/fonts/resvg_bg.wasm'));
const fonts=['NotoSansKR.ttf','NotoSansMyanmar.ttf'].map(name=>fs.readFileSync('supabase/functions/_shared/fonts/'+name));
const shapeText=createStudioTextShaper(await hbPromise,fonts);
let count=0;
for(const type of ['vocab','grammar','blank','reading','listening'])for(const theme of ['mint','exam','soft']){
 const settings=defaultStudioSettings();settings.themes[type]=theme;settings.branding.logoText='မြန်မာ ကိုရီးယားစာ လေ့လာရေး';settings.branding.footer='နေ့စဉ် လေ့ကျင့်ပြီး ကိုရီးယားစာ ပိုတိုးတက်လာမယ်။';
 const item={type,title:'한국어 연습',passage:type==='reading'?Array.from({length:12},()=> '공장에서는 안전 장비를 착용해야 합니다. 휴식 시간에는 작업을 멈추고 쉬세요.\n\n').join(''):undefined,question_text:'빈칸에 알맞은 것을 고르세요. 오늘은 일이 많아서 조금 (________).',options:['바쁩니다','쉽니다','깨끗합니다','အဖြေရွေးစရာ နမူနာစာသား'].map((text,i)=>({id:i+1,text})),transcript_kr:'This must never appear',correct_option:1,correct_answer:'바쁩니다',explanation_mm:'Answer must never appear'};
 const pages=renderStudioPages(1,item,1,settings);
 for(let p=0;p<pages.length;p++){
  const renderer=new Resvg(shapeText(pages[p].svg),{font:{fontBuffers:fonts,defaultFontFamily:'Noto Sans KR'},fitTo:{mode:'width',value:1200}});
  const rendered=renderer.render();fs.writeFileSync(`${out}/${type}-${theme}-${p+1}.png`,rendered.asPng());rendered.free();renderer.free();count++;
 }
}
console.log(JSON.stringify({renderedPages:count,output:out}));
