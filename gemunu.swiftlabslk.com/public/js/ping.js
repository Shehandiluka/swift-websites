// Anonymous play counter: a random id for this browser, minutes played and the chapter reached. No name, no save content.
const K='gemunu.vid';let id=null;try{id=localStorage.getItem(K)}catch(e){}if(!/^[0-9a-f]{32}$/.test(id||'')){id=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');try{localStorage.setItem(K,id)}catch(e){}}
const phone=matchMedia('(pointer:coarse)').matches?1:0;let secs=0,started=false,waited=0;
const send=(t,o={})=>{fetch('/api/ping',{method:'POST',credentials:'omit',keepalive:true,headers:{'content-type':'application/json'},body:JSON.stringify({id,t,phone,...o})}).catch(()=>{})};
const at=()=>{const g=window.__game;if(!g)return{};const c=g.C?g.SV.ch:1;return{ch:c,done:g.SV.done||0,spot:c+'/'+(g.C?g.CR.i:g.q)+(g.CR?.side?'/'+g.CR.side.id.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12):''),member:document.querySelector('#who')?.dataset.in?1:0}};
export function count(){send('visit');setInterval(()=>{const g=window.__game;if(document.hidden||!g||g.mode!='play')return;if(!started){started=true;send('start',at())}secs+=5;waited+=5;if(waited>=60){send('beat',{secs,...at()});secs=waited=0}},5000);
 const out=()=>{if(started&&secs>=10){send('beat',{secs,...at()});secs=waited=0}};document.addEventListener('visibilitychange',()=>{if(document.hidden)out()});addEventListener('pagehide',out)}
