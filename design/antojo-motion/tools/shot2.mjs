import {createRequire} from 'module';
const {chromium}=createRequire('/home/alejo/devwork/.projects/apps/horno-landing/package.json')('playwright');
const which=process.argv[2]||'d';const [w,h]=which==='d'?[1440,900]:[390,844];
const b=await chromium.launch({executablePath:'/usr/bin/chromium'});const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,isMobile:which==='m',hasTouch:which==='m'});
const e=[];p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()=='error'&&e.push(m.text()));p.on('requestfailed',r=>e.push('REQ '+r.url()));p.on('response',r=>r.status()>399&&e.push(r.status()+' '+r.url()));
await p.goto('http://127.0.0.1:4177/02-galleta/index.html');await p.waitForSelector('body.ready',{timeout:20000});await p.waitForTimeout(3500);
const S=[0,1.2,1.9,2.5,3.0,3.5,4.1,4.8,5.3,6.2,6.9,8.0];let i=0;
for(const s of S){await p.evaluate(([s])=>scrollTo(0,s*innerHeight),[s]);await p.waitForTimeout(1300);await p.screenshot({path:'/tmp/horno-3d/v-'+which+'-'+String(i++).padStart(2,'0')+'.png'})}
for(const q of ['#sabores','#pedir','footer']){await p.evaluate(q=>document.querySelector(q).scrollIntoView(),q);await p.waitForTimeout(1300);await p.screenshot({path:'/tmp/horno-3d/v-'+which+'-'+String(i++).padStart(2,'0')+'.png'})}
console.log(which,'errors',e.length,e.slice(0,3),'overflow',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth));await b.close();
