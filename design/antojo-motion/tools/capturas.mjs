// Screenshots plus checks. Run from a project that has playwright installed.
// node capturas.mjs <url> <out prefix> <WxH> [scroll positions in screens, comma, or "end"] [--reduce] [--time]
import {createRequire} from 'module';
const {chromium}=createRequire(process.cwd()+'/')('playwright');
const flags=process.argv.filter(a=>a.startsWith('--')),[,,url,out,size,pos='0']=process.argv.filter(a=>!a.startsWith('--')),[w,h]=size.split('x').map(Number);
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--use-angle=gl','--enable-gpu','--ignore-gpu-blocklist']});
const c=await b.newContext({viewport:{width:w,height:h},isMobile:w<h,hasTouch:w<h,deviceScaleFactor:w<500?2:1,reducedMotion:flags.includes('--reduce')?'reduce':'no-preference'});const p=await c.newPage();
const e=[];let kb=0;p.on('pageerror',x=>e.push(x.message));p.on('console',m=>['error','warning'].includes(m.type())&&e.push(m.text()));p.on('response',async r=>{if(r.status()>399)e.push(r.status()+' '+r.url());kb+=(+r.headers()['content-length']||0)/1024});
await p.goto(url);await p.waitForSelector('body.ready',{timeout:20000}).catch(()=>{});await p.waitForTimeout(3600);let i=0;
for(const s of pos.split(',')){await p.evaluate(s=>scrollTo(0,s==='end'?1e6:s*innerHeight),s);await p.waitForTimeout(2600);await p.screenshot({path:`${out}-${String(i++).padStart(2,'0')}.jpg`,quality:85,type:'jpeg'})}
if(flags.includes('--time'))console.log('frame ms',await p.evaluate(async()=>{const d=[];let l=performance.now();const t0=l,H=document.documentElement.scrollHeight-innerHeight;await new Promise(r=>{const f=n=>{d.push(n-l);l=n;const k=(n-t0)/10000;scrollTo(0,k*H);k<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)});d.sort((a,b)=>a-b);return ['median',d[d.length>>1].toFixed(1),'p95',d[Math.floor(d.length*.95)].toFixed(1),'max',d.at(-1).toFixed(1)].join(' ')}));
console.log(size,'errors',e.length,e.slice(0,4),'overflow',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),'KB',Math.round(kb));await b.close();
