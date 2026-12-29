import {boot} from './account.js';
import {count} from './ping.js';
count();
await boot().catch(e=>console.error(e));
import('./game.js').catch(e=>{console.error(e);document.getElementById('start').textContent='පූරණය වුණේ නැහැ';document.getElementById('note').textContent='3D පූරණය කරන්න බැරි වුණා. Chrome හෝ Edge අලුත් version එකකින්, internet සම්බන්ධතාවය බලලා refresh කරන්න.'})
// loading bar, full screen
{const $=i=>document.getElementById(i),s=$('start'),upd=()=>{const m=/(\d+)%/.exec(s.textContent);if(m)$('load').firstChild.style.width=m[1]+'%';else if(/හදමින්/.test(s.textContent))$('load').firstChild.style.width='100%';if(!s.disabled)document.body.classList.add('loaded')};
new MutationObserver(upd).observe(s,{childList:true,attributes:true,subtree:true,characterData:true});upd();
const f=$('fs'),E=document.documentElement;if(!E.requestFullscreen)f.hidden=true;f.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else{await E.requestFullscreen({navigationUI:'hide'});await screen.orientation?.lock?.('landscape')}}catch(e){}}}
