import {createRequire} from 'module';
const {chromium}=createRequire('/home/alejo/devwork/.projects/apps/horno-landing/package.json')('playwright');
const b=await chromium.launch({executablePath:'/usr/bin/chromium'});const U='http://127.0.0.1:4177/02-galleta/index.html';
let p=await b.newPage({viewport:{width:1440,height:900}});const ext=[];p.on('request',r=>!r.url().startsWith('http://127.0.0.1')&&!r.url().startsWith('blob:')&&ext.push(r.url()));
await p.goto(U);await p.waitForSelector('body.ready');await p.waitForTimeout(3000);
const ft=await p.evaluate(async()=>{const d=[];let l=performance.now();const t0=l;await new Promise(r=>{const f=n=>{d.push(n-l);l=n;const k=(n-t0)/9000;scrollTo(0,k*7.8*innerHeight);k<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)});d.sort((a,b)=>a-b);return {med:d[d.length>>1].toFixed(1),p95:d[Math.floor(d.length*.95)].toFixed(1),max:d.at(-1).toFixed(1)}});
console.log('frame ms',ft,'external',ext.length);
for(const [s,n] of [[3.1,'a'],[6.85,'b']]){await p.evaluate(s=>scrollTo(0,s*innerHeight),s);await p.waitForTimeout(1500);await p.screenshot({path:'/tmp/horno-3d/k'+n+'.png'})}
await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(2500);await p.screenshot({path:'/tmp/horno-3d/kc.png'});await p.close();
for(const [w,h] of [[768,1024],[1920,1080],[844,390],[360,640]]){p=await b.newPage({viewport:{width:w,height:h}});await p.goto(U);await p.waitForSelector('body.ready');await p.evaluate(()=>scrollTo(0,7.9*innerHeight));await p.waitForTimeout(2500);await p.screenshot({path:'/tmp/horno-3d/z'+w+'.png'});console.log(w,'overflow',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth));await p.close()}
const c=await b.newContext({reducedMotion:'reduce',viewport:{width:1440,height:900}});p=await c.newPage();await p.goto(U);await p.waitForSelector('body.ready');await p.waitForTimeout(800);await p.screenshot({path:'/tmp/horno-3d/kr.png',fullPage:true});await b.close();
