import { el, button, icon, nav, sub } from "./ui.mjs";
import { object } from "./moments.mjs";
import { growth } from "./focus.mjs";
import { shift } from "./model.mjs";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const lowPower=()=>navigator.connection?.saveData || navigator.hardwareConcurrency<=4 || navigator.deviceMemory<=2;
class GardenView extends HTMLElement {
  connectedCallback() {
    let shown=false, loading=false, island, failed=false;
    const canvas=this.querySelector("canvas");
    const release=()=>{
      canvas.removeAttribute("data-ready");
      island?.dispose();
      island=null;
    };
    const sync=async()=>{
      const visible=shown && !document.hidden;
      if(reduced.matches || failed || lowPower() || this.hasAttribute("flat")){ release();return; }
      if(island){island.pause(!visible);return;}
      if(!visible || loading)return;
      loading=true;
      try{
        const {growIsland}=await import("./garden-3d.mjs");
        if(!this.isConnected || reduced.matches || !shown || document.hidden)return;
        island=growIsland(canvas, Number(this.dataset.hits));
        failed=!island;
        island?.pause(false);
      } catch {failed=true;release();}
      finally {loading=false;}
    };
    const observer=new IntersectionObserver(([entry])=>{shown=entry.isIntersecting;sync()});
    observer.observe(this);
    canvas.onwebglcontextlost=()=>{failed=true;release();};
    reduced.addEventListener("change",sync);
    document.addEventListener("visibilitychange",sync);
    this.clean=()=>{
      observer.disconnect();
      document.removeEventListener("visibilitychange",sync);
      reduced.removeEventListener("change",sync);
      canvas.onwebglcontextlost=null;
      release();
    };
  }
  disconnectedCallback(){this.clean?.();}
}
customElements.define("weekly-island",GardenView);

function gardenImage(hits) {
  const drawing=el("div",{class:"meadow",attrs:{"aria-hidden":true}});
  const blossoms=Array.from({length:Math.min(hits,100)},(_,i)=>{
    const angle=i*2.39996;
    const radius=Math.sqrt((i*.75488+.4)%1);
    let x=160+122*Math.cos(angle)*radius;
    const y=116+Math.sin(angle)*radius*26;
    if(((x-209)/62)**2+((y-112)/23)**2<1) x-=113;
    x=x.toFixed(2);
    const colour=["#ffe480","#fffbee","#ffbaa5","#ff8264","#d5a9ff"][i%5];
    return '<g transform="translate('+x+' '+y+')"><path d="M0 0v11" stroke="#337948" stroke-width="2"/><path fill="'+colour+'" d="M0 1q-8-3-4-8 3 1 4 3 2-4 4-3Q7-1 0 1"/></g>';
  }).join("");
  const size=.44+.56*Math.min(hits/28,1);
  drawing.innerHTML=`<svg viewBox="0 0 320 175">
    <ellipse cx="160" cy="155" rx="123" ry="13" fill="#254757" opacity=".13"/>
    <ellipse cx="160" cy="124" rx="141" ry="36" fill="#a3634f"/>
    <ellipse cx="160" cy="114" rx="142" ry="37" fill="#89bc68"/>
    <path fill="#bada67" d="M18 115q15-36 135-39 67 7 148 37-75-15-118 4T18 115Z"/>
    <ellipse cx="209" cy="119" rx="57" ry="20" fill="#80d3e6"/>
    <path fill="#317354" d="M191 98l24-59 21 59zm35 7 24-53 25 53"/>
    <path fill="#579c62" d="M194 83l21-55 20 55zm35 7 20-53 23 53Z"/>
    <g transform="translate(100 115) scale(${size})">
    <path stroke="#895339" stroke-width="11" d="M0 0v-56"/>
    <circle cx="-22" cy="-51" r="33" fill="#319064"/><circle cx="24" cy="-49" r="29" fill="#63a94a"/>
    <circle cy="-71" r="37" fill="#86be42"/><circle cx="-10" cy="-80" r="22" fill="#98cb47"/>
    </g>${blossoms}</svg>`;
  return drawing;
}

export function awards(ctx,study) {
  const data=growth(ctx.w,ctx.date,study);
  const {current,level,xp,next,badges,gallery}=data;
  const weekLabel=key=>new Date(key+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
  const showGallery=()=>ctx.edit("Garden gallery",[
    sub("A new garden starts every Monday. Older weeks stay here."),
    el("div",{class:"garden-history"},gallery.map(row=>el("article",{},
      gardenImage(row.hits),el("strong",{},row===current?"This week":weekLabel(row.start)),sub(row.hits+" blooms · "+row.days+(row.days===1?" active day":" active days")))))
  ],null,{focus:false});
  const count=badges.filter(b=>b[1]).length;
  const shelf=()=>ctx.edit("Trophy shelf",[
    sub(count+" of "+badges.length+" badges earned"),
    el("div",{class:"awards"},badges.map(([title,earned,message,id])=>el("article",{class:earned?"earned":""},
      object(id),el("div",{},el("strong",{},title),sub(message)),earned?icon("tick"):icon("circle")))),
    sub("A finished habit earns 10 XP. A completed personal or timed study task earns 5 XP. A sailboat joins the lake at level 2 and fireflies appear at level 3.")
  ],null,{focus:false});
  return el("section",{class:"surface garden-stage"},
    el("weekly-island",{attrs:{"data-hits":current.hits,flat:ctx.w.settings.garden3D===false?"":null,"aria-hidden":true}},
      gardenImage(current.hits),el("canvas",{})),
    el("div",{class:"garden-caption"},
      el("h2",{},"Your weekly garden"),
      sub(current.hits?current.hits+(current.hits===1?" bloom":" blooms")+" since Monday. Each habit adds one.":"Log a habit to grow the first flower."),
      el("div",{class:"xp-label"},el("strong",{},"Level "+level),el("span",{},next+" XP to go")),
      el("progress",{max:100,value:xp%100,attrs:{"aria-label":"Progress toward next level"}}),
      el("div",{class:"actions"},button(["Past weeks"],showGallery,{glyph:"vision"}),button(["Trophies",count? " · "+count:""],shelf,{glyph:"trophy"}))));
}

export function recap(ctx,start,stats,weekly) {
  const row=growth(ctx.w,ctx.date,weekly).gallery.find(week=>week.start===start);
  const count=row?.hits||0;
  const one=ctx.w.reviews[start]?.priorities.find(Boolean);
  const dateLabel=day=>new Date(day+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
  const total=stats.hours.total;
  const time=(total>=60?Math.floor(total/60)+"h ":"")+(total%60||total===0?total%60+"m":"");
  return el("div",{class:"week-recap"},
    el("div",{class:"caption"},dateLabel(start)+" – "+dateLabel(shift(start,6))),
    el("h2",{},"Your week"),
    gardenImage(count),el("strong",{},count+(count===1?" bloom":" blooms")+" · "+time.trim()+" of 25h"),
    el("p",{},stats.dsa+(stats.dsa===1?" problem":" problems")+" solved · "+stats.reading+(stats.reading===1?" read":" reads")),
    one&&el("blockquote",{},one),
    nav("Read your review","notes/review-"+start,"button","notes"));
}
