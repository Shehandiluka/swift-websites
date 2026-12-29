// Run against a local copy: npx wrangler dev, then BASE=http://localhost:8788 node test/api.test.mjs
const B=process.env.BASE||'http://localhost:8788',O={origin:B,'content-type':'application/json'};let bad=0;
const ok=(n,c,x)=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,c?'':JSON.stringify(x))};
const call=async(m,p,b,ck,h=O)=>{const r=await fetch(B+p,{method:m,headers:{...h,...(ck?{cookie:ck}:{})},body:b===undefined?undefined:typeof b=='string'?b:JSON.stringify(b)});return{s:r.status,j:await r.json().catch(()=>null),ck:(r.headers.get('set-cookie')||'').split(';')[0],raw:r.headers.get('set-cookie')||''}};
const u='සෙට්_'+Math.random().toString(36).slice(2,8),A='a'.repeat(64),C='c'.repeat(64),save=(x=1)=>({saga:JSON.stringify({ch:3,st:x}),first:JSON.stringify({q:10})});
let r=await call('POST','/api/register',{name:u,secret:A});const a=r.ck,code=r.j.code;ok('register',r.s==200&&code?.length==19&&/HttpOnly; Secure; SameSite=Lax/.test(r.raw),r);
r=await call('POST','/api/register',{name:u.toUpperCase(),secret:C});ok('name taken',r.s==409,r);
r=await call('POST','/api/register',{name:'<b>x</b>',secret:A});ok('bad name',r.s==400,r);
r=await call('POST','/api/register',{name:'abcd',secret:'plain'});ok('plain password refused',r.s==400,r);
r=await call('POST','/api/login',{name:u,secret:C});ok('wrong password',r.s==401,r);const w=r.j.error;r=await call('POST','/api/login',{name:'nobody_here',secret:C});ok('unknown user looks the same',r.s==401&&r.j.error==w,r);
r=await call('POST','/api/save',{rev:0,data:save()});ok('save without login',r.s==401,r);
r=await call('POST','/api/save',{rev:0,data:save()},a);ok('first save',r.s==200&&r.j.rev==1,r);
r=await call('POST','/api/save',{rev:1,data:save(2)},a);ok('second save',r.j.rev==2,r);
r=await call('POST','/api/save',{rev:1,data:save(9)},a);ok('stale save refused',r.s==409&&JSON.parse(r.j.save.data.saga).st==2,r);
r=await call('POST','/api/save',{rev:2,data:{saga:'{"ch":99}'}},a);ok('bad save',r.s==400,r);
r=await call('POST','/api/save',{rev:2,data:{saga:JSON.stringify({ch:2,x:'y'.repeat(30000)})}},a);ok('huge save',r.s==400,r);
r=await call('POST','/api/save',{rev:2,user_id:'other',data:save(3)},a);ok('extra fields ignored',r.j.rev==3,r);
r=await call('POST','/api/login',{name:u,secret:A});const b=r.ck;ok('login other device',r.s==200&&r.j.save.rev==3&&b!=a,r);
r=await call('GET','/api/me',undefined,b);ok('me',r.j.user==u&&!JSON.stringify(r.j).includes('hash'),r);
const v='dev_'+Math.random().toString(36).slice(2,8);r=await call('POST','/api/register',{name:v,secret:A});r=await call('GET','/api/me',undefined,r.ck);ok('other user sees own empty save',r.j.user==v&&r.j.save===null,r);
r=await call('POST','/api/logout',{},b);r=await call('GET','/api/me',undefined,b);ok('logout ends session',r.j.user===null,r);
r=await call('POST','/api/save',{rev:3,data:save()},a,{...O,origin:'https://evil.example'});ok('cross-site refused',r.s==403,r);r=await call('POST','/api/save','{}',a,{origin:B,'content-type':'text/plain'});ok('text/plain refused',r.s==403,r);
r=await call('POST','/api/recover',{name:u,code:'AAAA-AAAA-AAAA-AAAA',secret:C});ok('wrong code',r.s==401,r);r=await call('POST','/api/recover',{name:u,code:code.toLowerCase(),secret:C});ok('recover',r.s==200&&r.j.save.rev==3&&r.j.code!=code,r);
r=await call('GET','/api/me',undefined,a);ok('recover ends old sessions',r.j.user===null,r);r=await call('POST','/api/recover',{name:u,code,secret:A});ok('code is single use',r.s==401,r);r=await call('POST','/api/login',{name:u,secret:C});ok('new password works',r.s==200,r);
for(let i=0;i<12;i++)r=await call('POST','/api/login',{name:v,secret:C});ok('login limited',r.s==429,r);
r=await call('GET','/api/stats');ok('stats closed',r.s==401&&!r.j.total,r);r=await call('POST','/api/stats/login',{secret:A});ok('stats wrong password',r.s==401,r);r=await call('GET','/api/stats',undefined,a);ok('player cookie is not owner',r.s==401,r);
const id=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join(''),p=id();
r=await call('POST','/api/ping',{id:p,t:'visit'});ok('visit',r.s==200,r);await call('POST','/api/ping',{id:p,t:'start',ch:1,spot:'1/0',phone:1});r=await call('POST','/api/ping',{id:p,t:'beat',secs:99999,ch:2,done:1,spot:'2/3'});ok('beat',r.s==200,r);r=await call('POST','/api/ping',{id:"x' OR 1",t:'visit'});ok('bad id',r.s==400,r);
if(process.env.SETUP){r=await call('POST','/api/stats/setup',{token:process.env.SETUP,secret:A});const k=r.ck;ok('stats setup',r.s==200&&/SameSite=Strict/.test(r.raw),r);r=await call('POST','/api/stats/setup',{token:process.env.SETUP,secret:C});ok('setup single use',r.s==401,r);r=await call('GET','/api/stats',undefined,k);ok('stats',r.s==200&&r.j.live.n>=1&&r.j.total.played>=1&&r.j.total.secs<=99,r.j);console.log(JSON.stringify(r.j).slice(0,700));r=await call('POST','/api/stats/logout',{},k);r=await call('GET','/api/stats',undefined,k);ok('stats logout',r.s==401,r)}
console.log(bad?'FAILED '+bad:'all passed');process.exit(bad?1:0)
