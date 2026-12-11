/* Geolaboratorio — puerta de acceso (Cloudflare Pages, modo avanzado).
   Guarda las claves de Claude/OpenAI como secretos del servidor y solo las usa
   si quien llama inició sesión con una cuenta de Google autorizada.
   Variables (Cloudflare ▸ Pages ▸ Configuración ▸ Variables y secretos):
     GOOGLE_CLIENT_ID   ID de cliente OAuth (público)
     ALLOWED_EMAILS     correos autorizados, separados por coma
     ANTHROPIC_API_KEY  (secreto, opcional)
     OPENAI_API_KEY     (secreto, opcional)
     GEMINI_API_KEY     (secreto, opcional — clave de Google AI Studio)
   Sin secretos en el repositorio. */
const DAY=86400;
const enc=new TextEncoder();
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64u=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Uint8Array.from(atob(s),c=>c.charCodeAt(0));};
const json=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...h}});
const allowed=env=>(env.ALLOWED_EMAILS||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
async function hmacKey(env){const seed=[env.SESSION_SECRET||'',env.ANTHROPIC_API_KEY||'',env.OPENAI_API_KEY||'','geolab-v1'].join('|');
  const h=await crypto.subtle.digest('SHA-256',enc.encode(seed));return crypto.subtle.importKey('raw',h,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function mint(env,email){const p=b64u(enc.encode(JSON.stringify({e:email,x:Math.floor(Date.now()/1000)+30*DAY})));
  const sig=await crypto.subtle.sign('HMAC',await hmacKey(env),enc.encode(p));return{session:p+'.'+b64u(sig),exp:Date.now()+30*DAY*1000};}
async function check(env,req){const m=/^Bearer\s+(.+)$/i.exec(req.headers.get('authorization')||'');if(!m)return null;
  const[p,s]=m[1].split('.');if(!p||!s)return null;
  let ok=false;try{ok=await crypto.subtle.verify('HMAC',await hmacKey(env),ub64u(s),enc.encode(p));}catch(e){}
  if(!ok)return null;let d;try{d=JSON.parse(new TextDecoder().decode(ub64u(p)));}catch(e){return null;}
  if(!d||d.x<Date.now()/1000||!allowed(env).includes(String(d.e).toLowerCase()))return null;return d.e;}
async function login(env,req){
  if(!env.GOOGLE_CLIENT_ID||!allowed(env).length)return json({error:'El servidor aún no está configurado (falta GOOGLE_CLIENT_ID o ALLOWED_EMAILS).'},503);
  let b;try{b=await req.json();}catch(e){return json({error:'Solicitud no válida'},400);}
  if(!b||typeof b.access_token!=='string'||b.access_token.length>4096)return json({error:'Falta el acceso de Google'},400);
  const r=await fetch('https://oauth2.googleapis.com/tokeninfo?access_token='+encodeURIComponent(b.access_token));
  if(!r.ok)return json({error:'Google no aceptó el inicio de sesión'},401);
  const t=await r.json();
  if(t.aud!==env.GOOGLE_CLIENT_ID&&t.azp!==env.GOOGLE_CLIENT_ID)return json({error:'El inicio de sesión no corresponde a esta aplicación'},401);
  const email=String(t.email||'').toLowerCase();
  if(!email||String(t.email_verified)!=='true')return json({error:'Tu cuenta de Google no entregó un correo verificado'},401);
  if(!allowed(env).includes(email))return json({error:'Esta cuenta ('+email+') no está autorizada para usar la IA de Geolaboratorio'},403);
  return json({...await mint(env,email),email});}
async function proxy(env,req,prov){
  const who=await check(env,req);if(!who)return json({error:{message:'Sesión no válida o vencida. Vuelve a entrar con Google.'}},401);
  const key=prov==='anthropic'?env.ANTHROPIC_API_KEY:prov==='gemini'?env.GEMINI_API_KEY:env.OPENAI_API_KEY;
  const nom=prov==='anthropic'?'Anthropic':prov==='gemini'?'Gemini':'OpenAI';
  if(!key)return json({error:{message:'El servidor no tiene clave de '+nom}},503);
  const raw=await req.text();if(raw.length>1500000)return json({error:{message:'Solicitud demasiado grande'}},413);
  let b;try{b=JSON.parse(raw);}catch(e){return json({error:{message:'JSON no válido'}},400);}
  if(prov==='anthropic'){b.max_tokens=Math.min(+b.max_tokens||1024,8192);b.stream=false;
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'},body:JSON.stringify(b)});
    return new Response(r.body,{status:r.status,headers:{'content-type':r.headers.get('content-type')||'application/json','cache-control':'no-store'}});}
  if(prov==='gemini'){/* Gemini por su endpoint compatible con OpenAI; solo modelos gemini-* */
    if(typeof b.model!=='string'||!/^gemini-[a-z0-9.\-]{1,60}$/.test(b.model))b.model='gemini-3.5-flash';
    b.max_tokens=Math.min(+b.max_tokens||1024,8192);delete b.max_completion_tokens;b.stream=false;
    const r=await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(b)});
    return new Response(r.body,{status:r.status,headers:{'content-type':r.headers.get('content-type')||'application/json','cache-control':'no-store'}});}
  for(const k of['max_tokens','max_completion_tokens'])if(b[k])b[k]=Math.min(+b[k]||1024,8192);b.stream=false;
  const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(b)});
  return new Response(r.body,{status:r.status,headers:{'content-type':r.headers.get('content-type')||'application/json','cache-control':'no-store'}});}
/* Puerta de datos abiertos: reenvía SOLO lecturas (GET) hacia servidores públicos de datos geográficos, para saltar el bloqueo CORS del navegador.
   No guarda nada ni usa claves. Lista cerrada de dominios. */
const geoHostOk=h=>/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)&&!/^(\d+\.){3}\d+$/.test(h)&&!/(^|\.)(localhost|local|internal|lan|home|corp)$/.test(h);
async function geo(req,u){
  if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Solo lectura (GET)'},405);
  const sf=req.headers.get('sec-fetch-site');if(sf&&sf!=='same-origin'&&sf!=='none')return json({error:'Solo se puede usar desde Geolaboratorio'},403);
  let t;try{t=new URL(u.searchParams.get('u')||'');}catch(e){return json({error:'Dirección no válida'},400);}
  if(t.protocol!=='https:'&&t.protocol!=='http:')return json({error:'Protocolo no permitido'},400);
  if(t.port&&!['80','443','8080','8443','6443'].includes(t.port))return json({error:'Puerto no permitido'},400);
  if(!geoHostOk(t.hostname.toLowerCase()))return json({error:'Servidor no permitido: '+t.hostname},403);
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),25000);let r,cur=t;
  try{for(let k=0;k<4;k++){r=await fetch(cur.toString(),{method:req.method,redirect:'manual',signal:ctl.signal,headers:{'user-agent':'Mozilla/5.0 (compatible; Geolaboratorio/1.0; datos abiertos)',accept:'*/*'}});
      if(r.status>=300&&r.status<400&&r.headers.get('location')){cur=new URL(r.headers.get('location'),cur);if(!geoHostOk(cur.hostname.toLowerCase()))return json({error:'Redirección no permitida'},403);continue;}break;}}
  catch(e){clearTimeout(tm);return json({error:e&&e.name==='AbortError'?'El servidor de origen no respondió en 25 s (suele bloquear conexiones desde centros de datos)':'No se pudo conectar con el servidor de origen'},504);}
  clearTimeout(tm);const h=new Headers();h.set('content-type',r.headers.get('content-type')||'application/octet-stream');h.set('access-control-allow-origin','*');h.set('cache-control','public, max-age=300');
  return new Response(r.body,{status:r.status,headers:h});}
export default{async fetch(req,env){
  const u=new URL(req.url);
  if(u.pathname==='/api/config'&&req.method==='GET')return json({geolab:1,cid:env.GOOGLE_CLIENT_ID||'',ready:!!(env.GOOGLE_CLIENT_ID&&allowed(env).length),anthropic:!!env.ANTHROPIC_API_KEY,openai:!!env.OPENAI_API_KEY,gemini:!!env.GEMINI_API_KEY});
  if(u.pathname==='/api/geo')return geo(req,u);
  if(u.pathname==='/api/login'&&req.method==='POST')return login(env,req);
  const m=/^\/api\/ai\/(anthropic|openai|gemini)$/.exec(u.pathname);
  if(m&&req.method==='POST')return proxy(env,req,m[1]);
  if(u.pathname.startsWith('/api/'))return json({error:'No existe'},404);
  return env.ASSETS.fetch(req);}};
