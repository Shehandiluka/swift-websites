// Player accounts: sign up or log in with a username, and keep the save in the cloud.
const $=i=>document.getElementById(i),SAGA='gemunu.saga1',FIRST='gemunu.v3',ACC='gemunu.acct';
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}},put=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
const local=()=>{const d={},a=get(SAGA),b=get(FIRST);if(a)d.saga=a;if(b)d.first=b;return a||b?d:null};
const write=d=>{put(SAGA,d?.saga??null);put(FIRST,d?.first??null);try{window.name=''}catch(e){}};
const sig=d=>{const s=(d?.saga||'')+'|'+(d?.first||'');let h=5381,g=7;for(let i=0;i<s.length;i++){h=h*33^s.charCodeAt(i);g=g*31+s.charCodeAt(i)|0}return(h>>>0).toString(36)+(g>>>0).toString(36)+s.length};
let acc=null;try{acc=JSON.parse(get(ACC))}catch(e){}const keep=()=>put(ACC,acc?JSON.stringify(acc):null);
let user=null,offline=false,stopped=false,savedAt=0;
async function api(path,body,o={}){const c=new AbortController,t=setTimeout(()=>c.abort(),o.ms||12000);try{const r=await fetch('/api/'+path,{method:body?'POST':'GET',credentials:'same-origin',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:c.signal,keepalive:!!o.last});return{status:r.status,...await r.json()}}catch(e){return{status:0,error:'net'}}finally{clearTimeout(t)}}
const secretOf=async(name,pw)=>{const e=new TextEncoder,k=await crypto.subtle.importKey('raw',e.encode(pw.normalize('NFC')),'PBKDF2',false,['deriveBits']),b=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:e.encode('gemunu.v1:'+name.trim().normalize('NFC').toLowerCase()),iterations:400000},k,256);return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')};

/* ---------- look ---------- */
const css=document.createElement('style');css.textContent=`
#acc{border:0;padding:0;width:min(440px,calc(100vw - 28px));max-height:calc(100dvh - 24px);overflow:auto;background:#2a130a;color:var(--cream);border-radius:8px;box-shadow:0 0 0 2px #f0b44066,0 30px 90px #000;user-select:text;font:16px/1.55 var(--body)}
#acc::backdrop{background:#0b0503c8}#acc>div{padding:26px 28px 28px;display:grid;gap:14px}#acc h2{font:800 32px/1.25 var(--title);color:var(--ochre);margin:0}#acc p{margin:0}#acc .tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px}#acc .tabs button{background:#4a2415;color:var(--cream);min-height:44px;font-size:16px;padding:8px}#acc .tabs button[aria-selected=true]{background:var(--ochre);color:var(--deep)}
#acc label{display:grid;gap:5px;font-weight:600;font-size:15px}#acc input{font:400 17px/1.3 var(--body);padding:12px 14px;min-height:48px;border-radius:4px;border:2px solid #f0b44055;background:#170903;color:var(--cream);width:100%}#acc input:focus{outline:none;border-color:var(--ochre)}#acc small{font-weight:400;opacity:.8;font-size:13.5px}
#acc .bad{color:#ff9d84;font-weight:600;min-height:0}#acc .bad:empty{display:none}#acc .link{background:none;color:var(--cream);font-weight:600;font-size:15px;text-decoration:underline;min-height:44px;padding:6px}#acc .link:hover{color:var(--ochre)}#acc .code{font:700 23px/1.4 ui-monospace,Consolas,monospace;letter-spacing:.04em;text-align:center;background:#170903;border:2px dashed var(--ochre);border-radius:6px;padding:14px 8px}
#acc .pick{display:grid;gap:3px;text-align:left;background:#4a2415;color:var(--cream);width:100%;padding:14px 16px;font-weight:400}#acc .pick b{font-size:17px;color:var(--ochre)}#acc .pick:hover{background:#6a361f}
#cl{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9;background:#2a130ae6;color:var(--cream);font:600 14px/1.4 var(--body);padding:7px 16px;border-radius:20px;opacity:0;transition:opacity .4s;pointer-events:none;max-width:88vw;text-align:center}#cl.on{opacity:1}
#who{max-width:46vw}#who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}@media(max-width:560px){#by #who span{display:block}}
#svline{font-size:15px;margin:0;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}#svline button{background:none;color:var(--ochre);text-decoration:underline;min-height:36px;padding:2px 0;font-size:15px}`;document.head.append(css);
const toast=document.createElement('div');toast.id='cl';toast.setAttribute('role','status');document.body.append(toast);let tt=0;const say=(t,ms=1800)=>{toast.textContent=t;toast.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>toast.classList.remove('on'),ms)};
const dlg=document.createElement('dialog');dlg.id='acc';document.body.append(dlg);for(const e of['keydown','keyup','keypress','pointerdown','mousedown','touchstart','touchmove','wheel'])dlg.addEventListener(e,v=>v.stopPropagation());
const el=(t,p={},...k)=>{const e=document.createElement(t);for(const i in p)i=='cls'?e.className=p[i]:i.startsWith('aria')||i=='role'?e.setAttribute(i,p[i]):e[i]=p[i];e.append(...k);return e};
const show=(...k)=>{dlg.replaceChildren(el('div',{},...k));if(!dlg.open)dlg.showModal();dlg.scrollTop=0};
const MSG={net:'Internet එකට සම්බන්ධ වෙන්න බැරි වුණා. ආයෙ උත්සාහ කරන්න.',taken:'ඒ username එක වෙන කෙනෙක් අරගෙන. වෙන එකක් දාන්න.',wrong:'Username එක හරි password එක හරි වැරදියි.',slow:'උත්සාහයන් වැඩියි. මිනිත්තු 15කින් විතර ආයෙ බලන්න.',code:'Username එක හරි recovery code එක හරි වැරදියි.',name:'Username එකට අකුරු 3ත් 20ත් අතර ඕන. අකුරු, ඉලක්කම්, _ . - විතරයි.',password:'Password එකට අඩුම අකුරු 8ක් ඕන.'};
const msg=c=>MSG[c]||'මොකක් හරි වැරදුණා. ටිකකින් ආයෙ උත්සාහ කරන්න.';
const NAME=/^[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200d_.-]{2,19}$/u;

/* ---------- which save wins ---------- */
let names=null;const chapter=async d=>{names??=Promise.all([import('./chapters.js'),import('./chapters2.js'),import('./story.js')]);const[a,,c]=await names;let s={},f={};try{s=JSON.parse(d.saga||'{}')}catch(e){}try{f=JSON.parse(d.first||'{}')}catch(e){}const ch=s.ch>1?s.ch:1,C=a.CHAP[ch],t=Math.round((ch>1?s.time:f.time)/60)||0;return[ch+'. '+(C?C.name:'වැවේ අගුල'),(C?C.steps[s.st]?.o:c.OB[f.q||0]?.[1])||'පටන් ගැනීම',t?'play කරපු කාලය: මිනිත්තු '+t:'']};
const ask=(server)=>new Promise(async ok=>{const mine=local(),opt=async(t,d,v)=>{const[a,b,c]=await chapter(d);return el('button',{type:'button',cls:'pick',onclick(){dlg.oncancel=null;dlg.close();ok(v)}},el('b',{textContent:t}),el('span',{textContent:a}),el('span',{textContent:b}),el('small',{textContent:c}))};
  dlg.oncancel=e=>e.preventDefault();show(el('h2',{textContent:'කොයි save එකෙන්ද යන්නේ?'}),el('p',{textContent:'තැන් දෙකක save දෙකක් තියෙනවා. තෝරන එක තියෙනවා, අනිත් එක මැකෙනවා.'}),await opt('ගිණුමේ තියෙන save එක',server.data,'server'),await opt('මේ device එකේ save එක',mine,'local'))});
async function settle(server){const mine=local(),own=acc&&acc.user===user;
  const take=()=>{write(server?.data);acc={user,rev:server?.rev||0,dirty:0,sent:[sig(server?.data)]};savedAt=server?.at||0;keep()},give=async()=>{acc={user,rev:server?.rev||0,dirty:1,sent:acc?.sent};keep();await push()};
  if(acc&&!own)return take();if(!server)return mine?give():(acc={user,rev:0,dirty:0},keep());if(!mine)return take();
  const s=sig(server.data);savedAt=server.at;if(s===sig(mine))return take();
  if(own&&(server.rev===acc.rev||(acc.sent||[]).includes(s)))return acc.dirty||server.rev===acc.rev?give():take();
  if(own&&!acc.dirty)return take();return await ask(server)=='server'?take():give()}

/* ---------- saving ---------- */
let busy=null,timer=0,due=0,leaving=false,place='',loud=0;
const spotKey=d=>{try{const s=JSON.parse(d.saga||'{}');if(s.ch>1)return s.ch+'/'+s.st+'/'+(s.q?.side||0)+Object.keys(s.side||{}).length;return'1/'+JSON.parse(d.first||'{}').q}catch(e){return''}};
async function push(last){clearTimeout(timer);due=0;if(!user||stopped)return;if(busy&&!last){await busy;if(!acc?.dirty)return}const d=local();if(!d||!acc)return;const h=sig(d);if(last&&acc.sent?.at(-1)===h&&busy)return;acc.sent=[...(acc.sent||[]),h].slice(-8);keep();
  const run=(async()=>{let r=await api('save',{rev:acc.rev,data:d},{last});if(r.status==409&&r.save&&acc.sent.includes(sig(r.save.data))){acc.rev=r.save.rev;keep();r=sig(r.save.data)===h?{status:200,rev:r.save.rev,at:r.save.at}:await api('save',{rev:acc.rev,data:d},{last})}
    if(r.status==200){acc.rev=r.rev;savedAt=r.at;offline=false;if(sig(local())===h)acc.dirty=0;keep();if(loud){say('✓ Save වුණා');loud=0}line()}
    else if(r.status==409){stopped=true;say('මේ ගිණුමෙන් වෙන device එකක play කරලා තියෙනවා. Page එක refresh කරන්න.',9000)}
    else if(r.status==401){stopped=true;user=null;who();say('Cloud save එක නැවතුණා. මුල් පිටුවෙන් ආයෙ ඇතුල් වෙන්න.',7000)}
    else{offline=true;line();if(!last)timer=setTimeout(push,20000)}})();busy=run;await run;if(busy===run)busy=null}
addEventListener('gemunu:save',()=>{if(!user||!acc||stopped)return;const d=local();if(!d||sig(d)===acc.sent?.at(-1)&&!acc.dirty)return;if(!acc.dirty){acc.dirty=1;keep()}if(leaving||document.hidden){push(true);return}
  const k=spotKey(d),now=Date.now();let w=25000;if(k!==place){if(place){w=1500;loud=1}place=k}if(!due||now+w<due){clearTimeout(timer);due=now+w;timer=setTimeout(push,w)}});
addEventListener('pagehide',()=>{leaving=true;setTimeout(()=>leaving=false,0);if(acc?.dirty&&due)push(true)});addEventListener('pageshow',e=>{if(e.persisted)location.reload()});addEventListener('online',()=>{if(acc?.dirty)push()});

/* ---------- windows ---------- */
const field=(t,p,h)=>{const i=el('input',{required:true,...p});return[el('label',{},t,i,...(h?[el('small',{textContent:h})]:[])),i]};
const eye=i=>{const b=el('button',{type:'button',cls:'link',textContent:'Password එක පෙන්නන්න',onclick(){const s=i.type=='password';i.type=s?'text':'password';b.textContent=s?'Password එක හංගන්න':'Password එක පෙන්නන්න'}});return b};
let after=null;const done=reload=>{dlg.close();who();const f=after;after=null;if(reload)location.reload();else f?.()};
function codeWin(code,reload){dlg.oncancel=e=>e.preventDefault();const c=el('button',{type:'button',cls:'quiet',textContent:'Copy කරන්න',async onclick(){try{await navigator.clipboard.writeText(code);c.textContent='Copy වුණා ✓'}catch(e){c.textContent='අතින් ලියාගන්න'}}});
  show(el('h2',{textContent:'මේක ලියාගන්න'}),el('p',{textContent:'Password එක අමතක වුණොත් save එක ආපසු ගන්න පුළුවන් මේ recovery code එකෙන් විතරයි. Screenshot එකක් ගන්න, නැත්නම් copy කරගන්න.'}),el('div',{cls:'code',textContent:code}),c,el('button',{type:'button',textContent:'ලියාගත්තා, ඉදිරියට',onclick(){dlg.oncancel=null;done(reload)}}))}
async function enter(r,wasNew){user=r.user;stopped=false;const before=sig(local());await settle(r.save);return sig(local())!==before}
function login(tab='new',skip){dlg.oncancel=()=>{after=null};const isNew=tab=='new',rec=tab=='code',err=el('p',{cls:'bad',role:'alert'}),[l1,n]=field('Username',{name:'username',autocomplete:'username',maxLength:20,autocapitalize:'none',spellcheck:false,value:login.n||acc?.user||''},isNew?'සිංහල හෝ English අකුරු, ඉලක්කම්. උදා: shehan_95':''),[l3,c]=field('Recovery code',{name:'code',autocomplete:'off',maxLength:24,spellcheck:false},'ගිණුම හදද්දී දුන්න අකුරු 16'),[l2,p]=field(rec?'අලුත් password එක':'Password',{name:'password',type:'password',minLength:8,maxLength:100,autocomplete:isNew||rec?'new-password':'current-password'},isNew||rec?'අඩුම අකුරු 8ක්':'');
  const go=el('button',{type:'submit',textContent:isNew?'ගිණුම හදන්න':rec?'Password එක මාරු කරන්න':'ඇතුල් වෙන්න'}),t=(k,x)=>el('button',{type:'button',role:'tab','aria-selected':String(tab==k),textContent:x,onclick(){login.n=n.value;login(k,skip)}});
  const f=el('form',{noValidate:true,async onsubmit(e){e.preventDefault();err.textContent='';const nm=n.value.trim().normalize('NFC');if(!NAME.test(nm)){err.textContent=msg('name');n.focus();return}if(p.value.length<8){err.textContent=msg('password');p.focus();return}go.disabled=true;const old=go.textContent;go.textContent='පොඩ්ඩක් ඉන්න…';
    const secret=await secretOf(nm,p.value),r=await api(isNew?'register':rec?'recover':'login',{name:nm,secret,...(rec?{code:c.value}:{})});if(r.status!=200){go.disabled=false;go.textContent=old;err.textContent=msg(r.error);return}
    const re=await enter(r);if(r.code)codeWin(r.code,re);else done(re||!after)}},l1,...(rec?[l3]:[]),l2,eye(p),err,go);f.style.cssText='display:grid;gap:12px';
  show(el('h2',{textContent:rec?'Password අමතකද?':'ඔබේ ගිණුම'}),el('p',{textContent:rec?'Recovery code එකෙන් අලුත් password එකක් දාගන්න.':'Username එකක් තිබ්බොත් නවත්තපු තැනින්ම ආයෙ පටන් ගන්න පුළුවන්. වෙන phone එකකින් හරි PC එකකින් හරි වුණත්.'}),...(rec?[]:[el('div',{cls:'tabs',role:'tablist'},t('new','අලුත් ගිණුමක්'),t('in','ගිණුමක් තියෙනවා'))]),f,
    ...(tab=='in'?[el('button',{type:'button',cls:'link',textContent:'Password එක අමතකද?',onclick(){login.n=n.value;login('code',skip)}})]:rec?[el('button',{type:'button',cls:'link',textContent:'ආපහු',onclick(){login('in',skip)}})]:[]),el('button',{type:'button',cls:'link',textContent:skip?'ගිණුමක් නැතුව play කරන්න':'වහන්න',onclick(){dlg.close();const f=after;after=null;if(skip)f?.()}}));(n.value?rec?c:p:n).focus()}
const ago=t=>{const d=new Date(t),n=new Date,h=d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});return(d.toDateString()==n.toDateString()?'අද ':new Date(n-864e5).toDateString()==d.toDateString()?'ඊයේ ':d.toLocaleDateString('en-CA')+' ')+h};
function mine(){dlg.oncancel=null;const e=el('p',{cls:'bad',role:'alert'}),out=el('button',{type:'button',cls:'quiet',textContent:'ගිණුමෙන් ඉවත් වෙන්න',async onclick(){out.disabled=true;if(acc?.dirty)await push();if(acc?.dirty&&!stopped&&!out.sure){out.sure=1;out.disabled=false;e.textContent='අන්තිම ටික තාම cloud එකට ගියේ නෑ. Internet බලලා ආයෙ ඔබන්න. නැත්නම් ඒ ටික නැති වෙනවා.';return}
    const r=await api('logout',{});if(r.status!=200){out.disabled=false;e.textContent=msg('net');return}user=null;acc=null;keep();write(null);location.reload()}});
  show(el('h2',{textContent:user}),el('p',{textContent:savedAt?'අන්තිම save එක: '+ago(savedAt):'තාම save එකක් නෑ. Play කරද්දී ඉබේම save වෙනවා.'}),el('p',{textContent:'වෙන device එකකින් දිගටම යන්න: gemunu.swiftlabslk.com ගිහින් මේ username එකෙන් ඇතුල් වෙන්න.'}),e,el('button',{type:'button',textContent:'හරි',onclick(){dlg.close()}}),out)}

/* ---------- menu ---------- */
const btn=$('who');function who(){btn.querySelector('span').textContent=user||'ඇතුල් වෙන්න';btn.dataset.in=user?'1':'';btn.setAttribute('aria-label',user?'ගිණුම: '+user:'ගිණුමට ඇතුල් වෙන්න');line()}
btn.onclick=()=>user?mine():login(acc?.user?'in':'new');
const ln=el('p',{id:'svline'});function line(){if(user)ln.replaceChildren(el('span',{textContent:offline?'Internet නෑ. Save එක මේ device එකේ තියෙනවා, පස්සේ cloud එකට යනවා.':savedAt?'✓ '+user+' ගිණුමේ save වෙලා: '+ago(savedAt):'✓ '+user+' ගිණුමට ඉබේම save වෙනවා'}));else ln.replaceChildren(el('span',{textContent:local()?'දැනට save එක තියෙන්නේ මේ device එකේ විතරයි.':'නවත්තපු තැනින් හෙටත් යන්න:'}),el('button',{type:'button',textContent:local()?'ගිණුමකට දාන්න':'username එකක් හදාගන්න',onclick(){login('new')}}))}
$('note').before(ln);
$('start').addEventListener('click',e=>{if(user||local()||login.asked||$('start').disabled)return;e.stopImmediatePropagation();login.asked=1;after=()=>$('start').click();login('new',true)},true);

export async function boot(){who();const r=await api('me',null,{ms:5000});if(r.status==200){if(r.user){user=r.user;await settle(r.save)}else if(acc){who();ln.firstChild.textContent='ගිණුමෙන් ඉවත් වෙලා. දිගටම cloud save කරන්න ආයෙ ඇතුල් වෙන්න.'}}else if(acc){user=acc.user;offline=true}who();const d=local();if(d)place=spotKey(d)}
