// Goes with the visitor while a scene stays pinned, and tells them there is more to scroll. No dependencies; works with any engine, because it only reads the page.
//
// <button class="cue" type="button" data-track=".motion .scene[data-motion]" data-more="Sigue" aria-label="Seguir bajando"><span><b>Desliza</b></span><i></i></button>
//   data-track  the tall blocks that give the scroll its length (a sticky scene's parent, a GSAP ".pin-spacer").
//               Write the class that says the page is alive in it (".motion ..."): the still version then never shows the cue.
//   data-more   the word once the first screen is behind; <b> holds the one for the first screen
// Small while they scroll: an arrow in a ring that fills with the story. When they stop it grows, says its word and bounces.
// Pressing it moves on most of a screen. It leaves where the pinned part is about to end.
(() => {
const el=document.querySelector('.cue');if(!el)return;
const word=el.querySelector('b'),first=word.textContent,FIRST=1200,LATER=2500; // ms without scrolling
let timer=0,from=0;
/** Screens from the top of the pinned part, and screens left in it; null outside. Blocks that touch count as one. */
function where(){
 const H=innerHeight;let top=null,end=null;
 for(const e of document.querySelectorAll(el.dataset.track)){const r=e.getBoundingClientRect();
  if(end!==null&&r.top<=end+2){end=r.bottom;continue}
  if(end!==null&&end>H)break;
  top=r.top;end=r.bottom}
 return end===null||top>2||end-H<H*.5?null:{gone:-top/H,left:end/H-1};
}
function place(at){el.classList.toggle('first',at.gone<.3);el.style.setProperty('--p',(at.gone/(at.gone+at.left)).toFixed(3))}
function wait(at){clearTimeout(timer);timer=setTimeout(call,at&&at.gone<.3?FIRST:LATER)}
function call(){
 const at=where();if(!at)return scrollY<2?wait():0; // at the top the page may still be getting ready
 place(at);word.textContent=at.gone<.3?first:el.dataset.more||first;from=scrollY;el.classList.add('here','on')}
function follow(){
 const at=where();el.classList.toggle('here',!!at);if(at)place(at);
 if(at&&el.classList.contains('on')&&Math.abs(scrollY-from)<8)return;
 el.classList.remove('on');wait(at)}
addEventListener('scroll',follow,{passive:true});
el.addEventListener('click',()=>scrollBy({top:innerHeight*.8,behavior:'smooth'}));
wait(where());
})();
