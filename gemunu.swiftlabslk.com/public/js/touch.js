// Touch play: a floating stick on the left, looking around on the right, and round buttons under the right thumb.
const I={
 atk:'<path d="M5 27 21 11l6-6-1 7-16 16zM5 21l6 6M4 28l3-3"/>',grd:'<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="3.6" fill="currentColor"/><path d="M16 4v5M16 23v5M4 16h5M23 16h5"/>',
 rol:'<path d="M25 9a11 11 0 1 0 2 9"/><path d="M26 3v7h-7"/>',hvy:'<path d="M16 3v17M9 14l7 8 7-8"/><path d="M5 28h22"/>',kik:'<path d="M11 3l1 13-3 7c-1 3 1 5 3 5h14c2 0 2-4-1-5l-7-3V3"/>',
 bow:'<path d="M9 3c14 5 14 21 0 26M9 3v26M3 16h24M22 12l5 4-5 4"/>',stn:'<path d="M7 24 4 16l6-8 10-2 7 7-1 9-8 4z"/>',cr:'<path d="M9 6l7 7 7-7M9 15l7 7 7-7M6 28h20"/>',
 pot:'<path d="M13 3h6M14 3v7L7 24c-1 3 0 5 3 5h12c3 0 4-2 3-5L18 10V3M10 20h12"/>',wep:'<path d="M5 11h20l-5-6M27 21H7l5 6"/>',mor:'<circle cx="7" cy="16" r="2.4" fill="currentColor"/><circle cx="16" cy="16" r="2.4" fill="currentColor"/><circle cx="25" cy="16" r="2.4" fill="currentColor"/>',
 smk:'<path d="M9 24a5 5 0 0 1 0-10 7 7 0 0 1 13-3 6 6 0 0 1 1 13zM8 29h16"/>',eye:'<path d="M3 16c7-11 19-11 26 0-7 11-19 11-26 0z"/><circle cx="16" cy="16" r="4"/>',whi:'<path d="M4 12h9l12-5v18l-12-5H4zM29 12v8"/>',
 skl:'<path d="M16 4l4 8 8 1-6 6 2 9-8-5-8 5 2-9-6-6 8-1z"/>',mov:'<path d="M11 8h17M11 16h17M11 24h17M4 8h1M4 16h1M4 24h1"/>',jou:'<path d="M16 8C12 4 7 5 4 6v20c3-1 8-2 12 2 4-4 9-3 12-2V6c-3-1-8-2-12 2zM16 8v20"/>',pau:'<path d="M11 6v20M21 6v20"/>',map:'<path d="M12 6 4 9v18l8-3 8 3 8-3V6l-8 3-8-3zM12 6v18M20 9v18"/>',snd:'<path d="M4 12h6l8-7v22l-8-7H4zM23 11c3 3 3 7 0 10"/>'};
const B=[['atk','පහර'],['grd','පලිහ'],['rol','මගහැරීම'],['hvy','බර පහර'],['kik','පයින්'],['bow','දුන්න'],['stn','ගල්'],['cr','පහත්'],['pot','බෙහෙත්'],['mor','තවත්']],
 TRAY=[['wep','අවිය','KeyB'],['smk','දුම්','KeyX'],['eye','අඳුන් ඇස','KeyV'],['whi','විසිල්','KeyH'],['skl','skills','KeyT'],['mov','පහර ලැයිස්තුව','KeyL'],['map','සිතියම','KeyN'],['jou','කතාව','KeyJ'],['snd','ශබ්දය','KeyM']];
export const ICON=(k,s=26)=>`<svg viewBox="0 0 32 32" width="${s}" height="${s}" aria-hidden="true">${I[k]}</svg>`;
// the same advice, in words that fit a phone
const TL=[['WASD ගමන.  Mouse එකෙන් වටපිට බලන්න.  Shift දිවීම','වම් පැත්තෙන් අදින්න: ගමන, දුරට ඇද්දොත් දිවීම.  දකුණු පැත්තෙන් අදින්න: වටපිට බැලීම'],['WASD: ඇතා මෙහෙයවන්න.  Shift: දිව යන්න.  වම් click: හොඬවැල් පහර','වම් පැත්තෙන් අදින්න: ඇතා මෙහෙයවන්න, දුරට ඇද්දොත් දුවනවා.  පහර බොත්තම: හොඬවැල් පහර'],['WASD: මෙහෙයවන්න.  Shift: වේගයෙන්.  වම් click: කඩු පහර.  E: බහින්න','වම් පැත්තෙන් අදින්න: මෙහෙයවන්න, දුරට ඇද්දොත් වේගයෙන්.  පහර බොත්තම: කඩු පහර'],
 ['වම් click: කඩු පහර.  දකුණු click: පලිහ.  Space: මගහැරීම','දකුණු පැත්තේ බොත්තම්: පහර, පලිහ (අල්ලගෙන ඉන්න), මගහැරීම'],['C ඔබලා පහත් වෙන්න','පහත් බොත්තම ඔබලා පහත් වෙන්න'],['T ඔබලා','තවත්, skills ඔබලා'],['ළඟට දුවන්න (Shift)','ළඟට දුවන්න'],['Q: බෙහෙත් පැන්','බෙහෙත් බොත්තමත් තියෙනවා'],['E හෝ W: එළියට','අදින්න: එළියට'],['E: නගින්න.  H: ඕන තැනකට කැඳවන්න','ළඟට ගිහින් නගින්න.  විසිල් ගහලා ඕන තැනකට කැඳවන්න'],['E: වටපිට බලන්න.  Space: පිදුරු ගොඩට පනින්න','රන් පාට බොත්තම: වටපිට බලන්න.  මගහැරීම: පිදුරු ගොඩට පනින්න'],['Space ඔබන්න','මගහැරීම ඔබන්න']];
export const HELP='වම් පැත්තෙන් අදින්න: ගමන. දුරට ඇද්දොත් දිවීම\nදකුණු පැත්තෙන් අදින්න: වටපිට බැලීම. ඇඟිලි දෙකෙන්: ළං කිරීම\nරන් පාට බොත්තම: කතා කිරීම, වැඩ කිරීම\nපලිහ: අල්ලගෙන ඉන්න. දුන්න: ඉලක්කය බලලා ඔබන්න\nතවත්: අවි මාරු කිරීම, දුම්, විසිල්, skills, පහර ලැයිස්තුව';
export const phone=matchMedia('(pointer:coarse)').matches&&!matchMedia('(any-pointer:fine)').matches;
export const J={x:0,y:0,on:0,used:0,active:phone};
export const tx=s=>J.active?TL.reduce((a,[b,c])=>a.replaceAll(b,c),s):s;
export function touch(g){
  const css=document.createElement('style');css.textContent=`
#pad{position:fixed;inset:0;touch-action:none;display:none;-webkit-touch-callout:none;-webkit-user-select:none}
.touch{touch-action:none;overscroll-behavior:none}.touch #pad.on{display:block}
#stick{position:absolute;width:124px;height:124px;margin:-62px 0 0 -62px;border-radius:50%;background:#2a130a55;box-shadow:inset 0 0 0 2px #fff4dc66;left:max(92px,14vw);bottom:-30px;opacity:.55}#stick.on{opacity:1}#stick.run{box-shadow:inset 0 0 0 3px var(--ochre)}
#stick i{position:absolute;left:35px;top:35px;width:54px;height:54px;border-radius:50%;background:#fff4dccc}
#pad button{position:absolute;display:grid;place-items:center;align-content:center;gap:0;padding:0;min-height:0;border-radius:50%;background:#2a130a99;color:var(--cream);box-shadow:inset 0 0 0 1.5px #fff4dc77;font:600 11px/1.15 var(--body);touch-action:none;text-shadow:0 1px 2px #000}
#pad button svg,#ml svg.ic{fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}#pad button.dn{background:var(--ochre);color:var(--deep);text-shadow:none}#pad button.off{opacity:.4}
#pad em{position:absolute;right:-1px;top:-3px;min-width:19px;padding:0 4px;border-radius:10px;background:var(--ochre);color:var(--deep);font:800 12px/19px var(--body);text-shadow:none}
#pad .b{width:52px;height:52px;right:var(--r);bottom:var(--b)}#pad .b.m{width:62px;height:62px}#pad #t_atk{width:84px;height:84px;font-size:13px;background:#8d2a19cc}
#t_atk{--r:22px;--b:24px}#t_grd{--r:116px;--b:16px}#t_rol{--r:104px;--b:86px}#t_hvy{--r:28px;--b:118px}#t_kik{--r:88px;--b:158px}#t_bow{--r:188px;--b:20px}#t_stn{--r:176px;--b:82px}#t_cr{--r:148px;--b:144px}#t_pot{--r:26px;--b:180px}#t_mor{--r:250px;--b:20px}
#tray{position:absolute;right:16px;bottom:16px;display:grid;grid-template-columns:repeat(5,68px);gap:8px;padding:12px;border-radius:8px;background:#2a130aee}#pad #tray button{position:static;width:68px;height:66px;border-radius:6px;gap:3px;font-size:12px;background:#4a2415}
#pad #t_pau{left:14px;top:12px;width:44px;height:44px}
.touch.talk #pad>:not(#tapz){display:none}#turn{position:absolute;left:0;right:0;top:46%;width:max-content;max-width:88vw;margin:auto;text-align:center;font-weight:700;padding:8px 16px;border-radius:6px;background:#2a130ae0;display:none;pointer-events:none}
.touch #arts .it,.touch #pots,.touch .keys,.touch #mans kbd,.touch #act kbd{display:none}
 .touch #left{position:static;display:block}.touch #map{position:absolute;right:12px;top:12px;width:92px;height:92px}.touch #vit{position:absolute;left:68px;top:14px;width:150px}.touch .bar{margin-top:5px}
.touch #quest{left:16px;top:62px;max-width:min(330px,38vw)}.touch #qt{font-size:19px}.touch #qo{font-size:14px;line-height:1.4;display:block}.touch #qd{font-size:17px}
.touch #arts{right:116px;bottom:auto;top:12px;gap:6px}.touch #mans{gap:6px}.touch #mans div{width:78px;min-height:46px;display:grid;place-items:center;pointer-events:auto;touch-action:none}.touch #mans div[hidden]{display:none}.touch #mans span{font-size:11.5px}.touch #en{width:246px}
.touch #act{pointer-events:auto;touch-action:none;bottom:25%;background:var(--ochre);color:var(--deep);text-shadow:none;padding:11px 20px;border-radius:26px;font-weight:700;box-shadow:0 2px 12px #0008;max-width:44vw;text-align:center;line-height:1.3}.touch #act[hidden]{display:none}
.touch #hint{top:28%;left:50%;right:auto;translate:-50% 0;width:max-content;max-width:52vw;font-size:15px;line-height:1.5;padding:7px 16px;border-radius:6px;background:#2a130ab8}.touch #boss{top:72px;width:min(300px,38vw);font-size:17px}.touch #sub{font-size:16px;line-height:1.45;width:min(760px,86vw)}.touch:not(.talk) #sub{bottom:6%;width:36vw;font-size:15px}.touch #seen{bottom:39%}.touch #skip{right:18px}
.touch .screen{justify-content:safe center;padding:18px clamp(20px,6vw,80px);touch-action:pan-y}.touch #menu .lead{font-size:15px}.touch h1{font-size:clamp(46px,14vh,90px)}.touch #choice{padding-bottom:6vh}.touch #panel .lead{font-size:15px;line-height:1.6}.touch #panel h2{font-size:34px}
.touch .screen .row{flex-shrink:0}.tkeys{display:none;margin:0;font-size:15px;max-width:44ch}.touch .tkeys{display:block}#ml .tk{display:inline-grid;justify-items:center;font-size:11.5px;line-height:1.2;color:var(--ochre)}
@media (orientation:landscape) and (max-height:350px){#pad .b{scale:.88;transform-origin:100% 100%}#t_pot{--b:158px}#t_hvy{--b:104px}#t_kik{--b:140px}#t_cr{--b:128px}#t_rol{--b:76px}}
@media (orientation:portrait){.touch #quest{max-width:52vw}.touch #hint{top:29%;max-width:90vw}.touch #menu{background:linear-gradient(0deg,#2a130af2 0,#2a130ad0 55%,#2a130a33 100%);justify-content:flex-end}.touch #act{bottom:270px;max-width:80vw}.touch:not(.talk) #sub{bottom:330px;width:88vw}.touch #seen{bottom:320px}.touch #arts{top:116px;right:12px}.touch #boss{top:182px;width:70vw}#t_bow{--r:22px;--b:238px}#t_stn{--r:82px;--b:216px}#t_mor{--r:142px;--b:204px}#tray{grid-template-columns:repeat(4,72px)}#pad #tray button{width:72px}#turn.on{display:block}}`;document.head.append(css);
  const pad=document.createElement('div');pad.id='pad';const bt=(k,t,c)=>`<button id="t_${k}" class="${c}" type="button" tabindex="-1">${ICON(k,k=='atk'?36:k=='grd'||k=='rol'?25:22)}<span>${t}</span></button>`;
  pad.innerHTML=`<div id="stick"><i></i></div>${B.map(([k,t])=>bt(k,t,'b'+(k=='grd'||k=='rol'?' m':''))).join('')}<button id="t_pau" type="button" tabindex="-1" aria-label="විරාමය">${ICON('pau',22)}</button><div id="tray" hidden>${TRAY.map(([k,t])=>bt(k,t,'')).join('')}</div><div id="turn">Phone එක හරස් අතට හැරෙව්වොත් වඩා හොඳට පේනවා</div>`;
  document.getElementById('hud').before(pad);const $=i=>document.getElementById(i),stick=$('stick'),nub=stick.firstChild,{K,M}=g;
  const ks=document.createElement('p');ks.className='tkeys';ks.textContent='වම් පැත්තෙන් අදින්න: ගමන සහ දිවීම. දකුණු පැත්තෙන් අදින්න: වටපිට බැලීම. පහර, පලිහ සහ අනිත් දේවල් දකුණු පැත්තේ බොත්තම් වලින්.';document.querySelector('.keys').after(ks);
  const use=on=>{if(J.active==on&&document.body.classList.contains('touch')==on)return;J.active=on;document.body.classList.toggle('touch',on);$('skip').textContent=on?'තට්ටු කරන්න: මඟ හරින්න':'Space: මඟ හරින්න';if(!on)clear()};
  const P=new Map;let st=null,pinch=0,R=62;
  const stop=()=>{st=null;J.x=J.y=J.on=0;K.ShiftLeft=0;K.AltLeft=0;stick.className='';stick.style.left=stick.style.top=stick.style.bottom='';nub.style.transform=''};
  function clear(){P.clear();stop();M.l=M.r=0;for(const b of pad.querySelectorAll('.dn'))b.classList.remove('dn')}
  const buzz=n=>{try{navigator.vibrate?.(n)}catch(e){}};
  const down={atk(){M.l=1;g.press('atk')},grd(){M.r=1},rol(){g.key('Space')},hvy(){g.press('heavy')},kik(){g.key('KeyR')},bow(){g.key('KeyG')},stn(){g.key('KeyZ')},cr(){g.key('KeyC')},pot(){g.key('KeyQ')},mor(){$('tray').hidden=false},pau(){g.pause()}},up={atk(){M.l=0},grd(){M.r=0}};
  for(const[k,,c]of TRAY)down[k]=()=>{$('tray').hidden=true;g.key(c)};
  pad.addEventListener('pointerdown',e=>{e.preventDefault();if(g.busy()){g.skip();return}const b=e.target.closest('button'),o={x:e.clientX,y:e.clientY,b:null,k:''};try{pad.setPointerCapture(e.pointerId)}catch(_){}
    if(b){o.b=b;o.k=b.id.slice(2);b.classList.add('dn');buzz(8);down[o.k]?.();if(b.closest('#tray')||o.k=='pau')b.classList.remove('dn')}
    else if(!$('tray').hidden&&!e.target.closest('#tray')){$('tray').hidden=true;return}
    else if(e.clientX<innerWidth*.42&&!st){st=o;o.k='st';o.ox=o.x;o.oy=o.y;J.used=1;stick.style.left=o.x+'px';stick.style.top=o.y+'px';stick.style.bottom='auto';stick.className='on'}
    else o.k='look';P.set(e.pointerId,o)});
  pad.addEventListener('pointermove',e=>{const o=P.get(e.pointerId);if(!o)return;const dx=e.clientX-o.x,dy=e.clientY-o.y;o.x=e.clientX;o.y=e.clientY;
    if(o===st){let x=o.x-o.ox,y=o.y-o.oy,d=Math.hypot(x,y);if(d>R*1.35){const s=(d-R*1.35)/d;o.ox+=x*s;o.oy+=y*s;stick.style.left=o.ox+'px';stick.style.top=o.oy+'px';x=o.x-o.ox;y=o.y-o.oy;d=R*1.35}const m=Math.min(1,R/(d||1));nub.style.transform=`translate(${x*m*.62}px,${y*m*.62}px)`;const v=d/R;J.on=v>.16?1:0;J.x=J.on?x/d:0;J.y=J.on?-y/d:0;K.ShiftLeft=v>.9?1:0;K.AltLeft=v<.5?1:0;stick.className=v>.9?'on run':'on';return}
    const L=[...P.values()].filter(q=>q.k=='look');if(o.k=='look'&&L.length==2){const d=Math.hypot(L[0].x-L[1].x,L[0].y-L[1].y);if(pinch)g.zoom((pinch-d)*.012);pinch=d;return}
    if(o.k!='pau')g.look(dx,dy)});
  const end=e=>{const o=P.get(e.pointerId);if(!o)return;P.delete(e.pointerId);pinch=0;if(o===st)stop();else if(o.b){o.b.classList.remove('dn');up[o.k]?.()}};pad.addEventListener('pointerup',end);pad.addEventListener('pointercancel',end);pad.addEventListener('lostpointercapture',end);
  const tap=(el,f)=>el.addEventListener('pointerdown',e=>{if(!J.active)return;e.preventDefault();e.stopPropagation();const b=e.target.closest(el.id=='mans'?'#mans>div':'#act');if(b){buzz(8);f(b)}});tap($('act'),()=>g.act());tap($('mans'),b=>g.key('Digit'+([...$('mans').children].indexOf(b)+1)));
  addEventListener('pointerdown',e=>{if(e.pointerType=='touch')use(true)},true);addEventListener('keydown',()=>{if(!phone)use(false)},true);addEventListener('mousemove',e=>{if(!phone&&J.active&&e.movementX&&performance.now()-lastT>1500)use(false)});let lastT=0;addEventListener('touchstart',()=>lastT=performance.now(),{passive:true,capture:true});addEventListener('touchend',()=>lastT=performance.now(),{passive:true,capture:true});
  for(const n of['gesturestart','dblclick'])document.addEventListener(n,e=>e.preventDefault());
  const cnt=(k,n)=>{const b=$('t_'+k);let e=b.querySelector('em');if(!e){e=document.createElement('em');b.append(e)}if(e.textContent!=n)e.textContent=n;b.classList.toggle('off',n===0)};
  let was='';use(J.active);
  return{clear,full(){if(!J.active)return;try{const p=document.documentElement.requestFullscreen?.({navigationUI:'hide'});p?.then(()=>screen.orientation?.lock?.('landscape')).catch(()=>{})}catch(e){}},
    update(s){if(!J.active)return;pad.classList.toggle('on',s.play);if(!s.play){if(P.size||st)clear();$('tray').hidden=true;return}
      const v=(s.armed?1:0)+'|'+(s.ride?1:0)+'|'+s.t;if(v!=was){was=v;for(const k of['atk','grd','hvy','kik','bow','stn'])$('t_'+k).hidden=!s.armed&&!(s.ride&&k=='atk')||s.ride&&k!='atk';$('t_rol').hidden=$('t_cr').hidden=!!s.ride;$('t_pot').hidden=!s.armed;for(const k of['wep','smk','eye','skl','mov'])$('t_'+k).hidden=!s.armed}
      if(s.armed){cnt('pot',s.pots);cnt('bow',s.arr);cnt('smk',s.bomb);if(s.pt)cnt('skl',s.pt);else $('t_skl').querySelector('em')?.remove();$('t_wep').lastElementChild.textContent!=0;const w=$('t_wep').querySelector('span');if(w.textContent!=s.wep)w.textContent=s.wep}
      $('t_cr').classList.toggle('dn',!!s.cr);$('turn').className=innerHeight>innerWidth&&s.t<9?'on':''}}}
