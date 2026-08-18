import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/$/, '');
const LEGACY_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const ALLOWED_TYPES = new Set([
  'vocabulary','grammar','expression','collocation','concept','dialogue_pattern','reading_pattern','listening_pattern',
  'workplace','culture','safety','law','sign','form','other',
]);

function getAdminKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS') || '';
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      return keys.generator_backend || keys.default || Object.values(keys)[0] || LEGACY_SERVICE_ROLE_KEY;
    } catch {}
  }
  return LEGACY_SERVICE_ROLE_KEY;
}

const ADMIN_KEY = getAdminKey();
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(data: unknown, status=200){return new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json'}})}
function text(value: unknown){return String(value ?? '').replace(/\s+/g,' ').trim()}
function decodeJwtPayload(token:string):Record<string,any>|null{try{const part=token.split('.')[1];if(!part)return null;const normalized=part.replace(/-/g,'+').replace(/_/g,'/');const padded=normalized+'='.repeat((4-(normalized.length%4))%4);return JSON.parse(atob(padded))}catch{return null}}
async function sha256Hex(value:string){const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest)).map((b)=>b.toString(16).padStart(2,'0')).join('')}
function adminHeaders(extra:Record<string,string>={}){const headers:Record<string,string>={'Content-Type':'application/json',apikey:ADMIN_KEY,...extra};if(ADMIN_KEY&&!ADMIN_KEY.startsWith('sb_'))headers.Authorization=`Bearer ${ADMIN_KEY}`;return headers}
async function adminRest(path:string,init:RequestInit={}){if(!SUPABASE_URL||!ADMIN_KEY)throw new Error('Supabase admin environment is unavailable.');const response=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{...init,headers:adminHeaders((init.headers||{}) as Record<string,string>)});if(!response.ok)throw new Error(`Database request failed (${response.status}): ${await response.text()}`);if(response.status===204)return null;const body=await response.text();return body?JSON.parse(body):null}
async function requireAdmin(req:Request):Promise<{email:string}|Response>{const token=(req.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'').trim();const email=text(decodeJwtPayload(token)?.email).toLowerCase();if(!email)return json({error:'Admin login required.'},401);const admins=await adminRest(`content_admins?select=email&email=eq.${encodeURIComponent(email)}&is_active=eq.true&limit=1`,{method:'GET'});if(!Array.isArray(admins)||admins.length===0)return json({error:'This account is not authorized for Chapter Knowledge.',email},403);return{email}}
function canonicalKey(item:any,index:number){const base=text(item?.canonical_key||item?.label_ko||item?.label_mm||item?.content_ko||item?.content_mm||`item-${index+1}`).toLowerCase();return base.slice(0,240)||`item-${index+1}`}

Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST')return json({error:'Method not allowed.'},405);
  try{
    const admin=await requireAdmin(req);if(admin instanceof Response)return admin;
    const body=await req.json().catch(()=>null);const chapter=Number(body?.chapterNumber);const items=Array.isArray(body?.items)?body.items:[];const sourceLocation=text(body?.sourceLocation||'')||null;
    if(!Number.isInteger(chapter)||chapter<1||chapter>60)return json({error:'chapterNumber must be between 1 and 60.'},400);
    if(items.length===0)return json({error:'No knowledge items were provided.'},400);
    if(items.length>150)return json({error:'A single import is limited to 150 knowledge items.'},400);
    const book=chapter<=30?1:2;
    const sourceRows=await adminRest(`sources?select=id,title,source_type,book,metadata&source_type=eq.official_textbook&book=eq.${book}&limit=10`,{method:'GET'});
    const officialSource=(Array.isArray(sourceRows)?sourceRows:[]).find((row:any)=>!row?.metadata?.asset_type)||null;
    const saved:any[]=[];let skipped=0;
    for(let index=0;index<items.length;index+=1){
      const raw=items[index]||{};const knowledgeType=ALLOWED_TYPES.has(String(raw.knowledge_type))?String(raw.knowledge_type):'other';
      const key=canonicalKey(raw,index);const labelKo=text(raw.label_ko)||null;const labelMm=text(raw.label_mm)||null;const contentKo=text(raw.content_ko)||null;const contentMm=text(raw.content_mm)||null;
      if(!labelKo&&!labelMm&&!contentKo&&!contentMm){skipped+=1;continue}
      const exactHash=await sha256Hex(`${chapter}|${knowledgeType}|${key}|${labelKo||''}|${contentKo||''}|${labelMm||''}|${contentMm||''}`.toLowerCase());
      const row={chapter_number:chapter,knowledge_type:knowledgeType,canonical_key:key,label_ko:labelKo,label_mm:labelMm,content_ko:contentKo,content_mm:contentMm,examples:Array.isArray(raw.examples)?raw.examples:[],attributes:raw.attributes&&typeof raw.attributes==='object'?raw.attributes:{},tags:Array.isArray(raw.tags)?raw.tags.map((tag:any)=>text(tag)).filter(Boolean).slice(0,30):[],difficulty:['easy','medium','hard'].includes(String(raw.difficulty))?String(raw.difficulty):null,priority:Number.isInteger(Number(raw.priority))?Math.min(5,Math.max(1,Number(raw.priority))):3,verification_status:'gemini_verified',status:'verified',exact_hash:exactHash,content_payload:raw};
      const result=await adminRest('chapter_knowledge_items?on_conflict=chapter_number,knowledge_type,canonical_key&select=id,canonical_key,knowledge_type',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify(row)});
      const savedRow=Array.isArray(result)?result[0]:result;if(!savedRow?.id){skipped+=1;continue}
      saved.push(savedRow);
      if(officialSource?.id){await adminRest('knowledge_item_sources?on_conflict=knowledge_item_id,source_id,source_role',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({knowledge_item_id:savedRow.id,source_id:officialSource.id,source_role:'primary',source_location:sourceLocation,confidence:1,source_notes:`Imported through MT EPS TOPIK Content Factory by ${admin.email}`,metadata:{chapter,book}})});}
    }
    return json({success:true,chapterNumber:chapter,book,source:officialSource?{id:officialSource.id,title:officialSource.title}:null,savedCount:saved.length,skippedCount:skipped,items:saved});
  }catch(error:any){console.error('save-knowledge error',error);return json({error:error?.message||'Failed to save Chapter Knowledge.'},500)}
});
