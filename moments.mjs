import { el, icon } from "./ui.mjs";
import { orbit, lightAt } from "./focus.mjs";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const motion = () => !reduced.matches && !document.hidden;
const objects = new Set(["exercise","dsa","paper","ml","book","project","phone","journal","sleep","water","trophy","week","gem","fire","task","flag","flower","plant","leaf","tent"]);
export function object(id, cls="") {
  const img=el("img", {class:"object "+cls,src:"assets/objects/"+(id==="phone"?"phone.svg":(objects.has(id)?id:"custom")+".webp"),alt:"",draggable:false});
  return img;
}

let active,watch,entrance,tiltEnabled=false,tiltOrigin;
function angle(x,y) {
  if(!active || !motion())return;
  const style=active.style;
  style.setProperty("--hx",x*-2.3+"px");
  style.setProperty("--hy",y*-1.6+"px");
  style.setProperty("--sx",x*3.6+"px");
  style.setProperty("--sy",y*2+"px");
}
function orient(e) {
  if(e.gamma===null || e.beta===null || !active?.classList.contains("living"))return;
  tiltOrigin??=[e.gamma,e.beta];
  const norm=n=>Math.max(-1,Math.min(1,n/20));
  angle(norm(e.gamma-tiltOrigin[0]),norm(e.beta-tiltOrigin[1]));
}
export async function setTilt(on, ask) {
  const Api=window.DeviceOrientationEvent;
  if (on && !Api) throw new Error("This device does not offer tilt.");
  if (on && ask && typeof Api.requestPermission==="function" && await Api.requestPermission()!=="granted")
    throw new Error("Tilt is off. Allow motion access to try again.");
  tiltEnabled=on;
  tiltOrigin=null;
  sync();
  if(!on)angle(0,0);
}
function sync() {
  const run=!!active && entrance && motion();
  active?.classList.toggle("living",Boolean(run));
  window.removeEventListener("deviceorientation",orient);
  if(run && tiltEnabled) window.addEventListener("deviceorientation",orient,{passive:true});
}
document.addEventListener("visibilitychange", sync);
reduced.addEventListener("change",sync);
export function sceneState(container, date, level) {
  const scene=container?.querySelector(".scenery");
  if(active!==scene) {
    watch?.disconnect();
    active=scene;
    entrance=false;
    if(scene) {
      watch=new IntersectionObserver(([entry])=>{entrance=entry.isIntersecting;sync()});
      watch.observe(scene);
    }
    sync();
  }
  if(!scene)return;
  if(level!==undefined){
    scene.toggleAttribute("data-sail",level>=2);
    scene.toggleAttribute("data-lights",level>=3);
  }
  const hour=date.getHours()+date.getMinutes()/60;
  const {x,y}=orbit(hour);
  scene.style.setProperty("--ox",(x-620)+"px");
  scene.style.setProperty("--oy",(y-87)+"px");
  document.documentElement.dataset.sky=lightAt(hour);
}
let tilted;
function clearTilt(){
  if(!tilted)return;
  tilted.style.removeProperty("rotate");
  tilted.style.removeProperty("transform");
  tilted=null;
}
document.addEventListener("pointermove",e=>{
  if(e.pointerType!=="mouse"||!motion())return;
  const card=e.target.closest(".day-horizon,.small-toy,.feature,.today-ring,.next-panel,.habit-profile,.vision-tile,.goal-record");
  if(tilted!==card)clearTilt();
  if(!card)return;
  const b=card.getBoundingClientRect();
  const x=(e.clientX-b.left)/b.width*2-1, y=(e.clientY-b.top)/b.height*2-1;
  if(card.classList.contains("day-horizon")) {angle(x,y);return;}
  if(e.buttons)return;
  tilted=card;
  const n=b.width>200?1:4;
  card.style.transform="perspective(850px) rotateX("+(-y*n)+"deg) rotateY("+x*n+"deg)";
},{passive:true});
document.addEventListener("pointerdown",clearTilt);
document.documentElement.addEventListener("pointerleave",()=>{angle(0,0);clearTilt()});

let audio;
export function prepareSound(enabled) {
  if(!enabled || !window.AudioContext)return;
  try {
    audio??=new AudioContext();
    if(audio.state==="suspended")audio.resume().catch(()=>{});
  } catch {}
}
export function sound(enabled, kind) {
  if(!enabled || !audio || audio.state!=="running")return;
  const start=audio.currentTime;
  const splash=kind==="water";
  const osc=audio.createOscillator(), gain=audio.createGain();
  osc.frequency.setValueAtTime(splash?390:kind==="dsa"?930:620,start);
  osc.frequency.exponentialRampToValueAtTime(splash?890:430,start+.095);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.linearRampToValueAtTime(.032,start+.008);
  gain.gain.exponentialRampToValueAtTime(.0001,start+.115);
  osc.connect(gain).connect(audio.destination);
  osc.start();osc.stop(start+.13);
}

export function slosh(glass) {
  if(!motion()||!glass)return;
  const stroke=glass.querySelector(".ripple");
  if(!stroke)return;
  const start=performance.now();
  function tick(t) {
    if(!glass.isConnected || !motion())return;
    const s=(t-start)/1000;
    if(s>.59){stroke.removeAttribute("style");stroke.setAttribute("d","M-16 6q12-5 23 0t20 0t20 0v48h-70Z");return;}
    const y=14*Math.cos(23*s)*Math.exp(-5*s);
    stroke.setAttribute("d","M-16 6q12 "+(-5+y)+" 23 "+y+"t20 "+(-2*y)+"t20 "+y+"v48h-70Z");
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

const slots=".toy-shelf .small-toy,.next-panel .focus-row";
const slotKey=node=>node.dataset.toy || "task-"+node.dataset.task;
export function habitOrigin(target) {
  const control=target.closest(slots);
  if(!control?.dataset.toy || !motion())return;
  const art=control.querySelector(".emblem,.object");
  const positions=new Map();
  for(const node of document.querySelectorAll(slots)) {
    positions.set(slotKey(node),{row:node.classList.contains("focus-row"),rect:node.getBoundingClientRect()});
  }
  return {from:art.getBoundingClientRect(),positions};
}

function closeGap(positions) {
  for(const node of document.querySelectorAll(slots)) {
    const old=positions.get(slotKey(node));
    const rect=node.getBoundingClientRect();
    const stay=old && old.row===node.classList.contains("focus-row");
    const x=stay?old.rect.x-rect.x:0;
    const y=stay?old.rect.y-rect.y:8;
    if(Math.abs(x)+Math.abs(y)<1)continue;
    node.animate([{transform:"translate("+x+"px,"+y+"px)",opacity:stay?1:0},
      {transform:"translate(0,0)",opacity:1}],
      {delay:300,duration:245,fill:"backwards",easing:"cubic-bezier(.22,.85,.25,1)"});
  }
}

export function flyFrom(id,origin) {
  if(!motion()||!origin)return;
  const {from,positions}=origin;
  if(from.top<0||from.top>=innerHeight)return;
  const end=document.querySelector('.done-shelf [data-toy="'+CSS.escape(id)+'"]');
  if(!end)return;
  closeGap(positions);
  document.querySelector(".caught-up")?.animate([{opacity:0},{opacity:1}],{duration:210,delay:300,fill:"backwards"});
  const dest=end.getBoundingClientRect();
  const dx=dest.x+dest.width/2-from.x-from.width/2,dy=dest.y+dest.height/2-from.y-from.height/2;
  const toShelf=dest.top>=0 && dest.bottom<=innerHeight-70;
  if(toShelf) end.animate([
    {opacity:0,transform:"scale(.75)",offset:0},
    {opacity:0,transform:"scale(.75)",offset:.84},
    {opacity:1,transform:"scale(1.07)",offset:.94},
    {opacity:1,transform:"scale(1)"}
  ],{duration:600});
  const badge=el("span",{class:"arrival moment-"+id,attrs:{"aria-hidden":true}}, object(id),el("b",{},id==="phone"?"zzz":id==="ml"?">_ ✓":id==="sleep"?"✦ ✧":"") ,el("i",{},icon("check")));
  badge.style.background=getComputedStyle(end).backgroundColor;
  badge.style.left=(from.x+from.width/2-30)+"px";
  badge.style.top=(from.y+from.height/2-30)+"px";
  document.body.append(badge);
  const transition=badge.animate([
    {transform:"scale(.7)",opacity:0,easing:"ease-out"},
    {offset:.18,transform:"translateY(-12px) scale(1.08)",opacity:1,easing:"ease-out"},
    {offset:.60,transform:"translateY(-12px)",opacity:1,easing:"cubic-bezier(.45,0,.18,1)"},
    {offset:.93,transform:toShelf?"translate("+dx+"px,"+dy+"px) scale(.7)":"translateY(-24px) scale(.8)",opacity:toShelf?1:0},
    {transform:toShelf?"translate("+dx+"px,"+dy+"px) scale(.7)":"translateY(-24px) scale(.8)",opacity:0}
  ],{duration:600});
  transition.finished.then(()=>badge.remove(),()=>badge.remove());
}
export function ringMotion(before) {
  const dial=document.querySelector(".day-arc");
  if(!dial||!motion()||before==null||Number(dial.dataset.percent)===before)return;
  const end=Number(dial.dataset.percent);
  const digit=document.querySelector(".ring-number");
  dial.animate([{strokeDashoffset:100-before},{strokeDashoffset:100-end}],{duration:470,easing:"cubic-bezier(.18,.93,.27,1)"});
  if(digit)digit.animate([{transform:"translateY("+Math.sign(end-before)*40+"%)",opacity:.1},{transform:"translateY(0)",opacity:1}],{duration:245,easing:"ease-out"});
}
