// A lake seen from the west. All coordinates use the same 900 by 240 view.
let drawing;
function drawLake() {
  let seed = 417;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
  const pine = (x,y,h) => '<use href="#fir" transform="translate('+Math.round(x)+' '+Math.round(y)+')scale('+(h/100).toFixed(2)+')"/>';
  const forest = (n,x,w,line,h) => repeat(n, () => {
    const offset = rand();
    return pine(x + offset*w, line(offset), h*(.15+.85*rand()));
  });
  const gradient = (id, ...stops) => '<linearGradient id="'+id+'" x2="0" y2="1">'+stops.map((s,i)=>'<stop offset="'+i/(stops.length-1)+'" stop-color="var(--'+s+')"/>').join("")+'</linearGradient>';
  return `<svg viewBox="0 0 900 240" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <defs>
    ${gradient("alps","sky","mist","sand")}
    ${gradient("lake","waterline","deep")}
    <radialGradient id="halo"><stop stop-color="var(--glow)"/><stop stop-color="var(--glow)" stop-opacity="0" offset="1"/></radialGradient>
    <linearGradient id="fade"><stop stop-color="var(--veil)"/><stop offset="1" stop-color="var(--veil)" stop-opacity="0"/></linearGradient>
    <path id="fir" d="M-1 0v-9l-17 2 4-4-8 1 8-8-4 1 8-10-8 3 5-7-3 1 9-13-7 3 6-9-4 1 7-12-5 3 6-13-3 2 4-12-2 1 5-21 4 20-1-1 4 13-3-3 6 14-5-3 7 14-5-2 7 9-6-2 9 14-5-3 7 8-9-3 9 12-5-2 8 10-8-3 4 5L1-9V0Z"/>
    <path id="bird" d="M0 2q6-1 9 3Q11 0 19 0q-7 2-10 8Q5 3 0 2"/>
  </defs>
  <path fill="url(#alps)" d="M0 0h900v240H0Z"/>
  <g class="orbit"><circle cx="620" cy="83" r="218" fill="url(#halo)"/>
  <g fill="var(--sunlight)">
    <circle class="sun-disc" cx="620" cy="87" r="40"/>
    <path class="moon-disc" d="M631 41a32 32 0 1 0 26 45 29 29 0 0 1-26-45"/>
  </g></g><g fill="var(--sunlight)">
    <g class="moon-disc stars">${repeat(72,()=>'<circle cx="'+Math.round(rand()*900)+'" cy="'+Math.round(rand()*125)+'" r="'+(rand()+.4).toFixed(1)+'"/>')}</g>
  </g>
  <g class="drift" fill="var(--cloud)" opacity=".68">
    <path d="M334 60q22-5 34-4 27-14 47-10c10-6 26-8 41 2q21 1 32 7l59 3-101 3zM677 40l37-3q9-4 26-3c13-10 34-12 53-1q12 0 19 4l30 2zM535 107l56-5 16-2 77 5z"/>
    <path d="M405 71l93-4 18 3zM635 71l56-4 96 3zM278 90l152-3-29 4z"/>
  </g>
  <g class="hill-layer"><path fill="var(--far)" d="M130 178l194-54 31-17 27-3 31-23 24 9 17-6 41 28 29-6 15-10 56 31 38-17 12 2 44-25 20-14 18 6 39-24 20 8 20-18 24 20 18-3 52-30v155H130Z"/>
  <path fill="var(--snow)" d="m361 107 52-26 24 9 17-6 29 20-34-11-7 6-20-4-9-11-3 11-16 3-10 11zm270 6 59-27 19-13 18 6 39-24 20 8 20-18 24 20-28-8-12 17-5-7-11 5-9-14-18 21-13 2-6 9-23-13-14 15-9 1z"/>
  <path fill="var(--middle)" d="M185 166q88-18 135-49l40 5 11-5 70 16 53-12 31 4 31 13 36-3 39 6 54-19 29-16 26 2 34-10 42-26 24-2 60-32v146H185Z"/>
  <path fill="var(--ridge)" d="M470 160q89-12 136-7c46-7 55-19 88-19 36 2 64-18 108-30l98-25v102H470Z"/>
  <g fill="var(--near)">${forest(138,642,260,t=>161-44*t,28)}
    <path d="M561 173Q737 149 900 103v75Z"/>
  </g>
  </g><path fill="url(#lake)" d="M0 169h900v71H0Z"/>
  <g class="ripples" fill="var(--sunlight)">${repeat(68,()=>'<rect opacity="'+(.15+rand()*.72).toFixed(2)+'" x="'+Math.round(600+(rand()-.5)*rand()*173)+'" y="'+Math.round(169+rand()*72)+'" width="'+Math.round(3+rand()*37)+'" height="'+(.4+rand()*1.3).toFixed(2)+'"/>')}</g>
  <g class="shore-layer"><g fill="var(--ridge)">${forest(115,220,290,t=>107+t*70,22)}
    <path d="M0 89l216-2c179 38 199 69 330 91l-131 8L0 207Z"/>
  </g>
  <g fill="var(--near)">${forest(72,220,214,t=>144+t*53,37)}<path d="M0 94q157-10 306 61t174 44L0 223Z"/></g>
  <g fill="var(--pine)">${forest(42,270,110,t=>200+t*43,72)}<path d="M0 112q242 10 425 128H0Z"/></g>
  <g fill="var(--pine)">${forest(40,754,149,t=>175-34*t,82)}${pine(826,158,107)}${pine(859,161,127)}
    <path d="M669 187c62-9 91-29 165-43l66-17v113H766c-6-8-21-11-55-13l72-8c-19-12-62-10-75-19l31-3Z"/>
  </g>
  <path fill="var(--bank)" d="M650 185q68-20 167-25l-38 15-24 3 27 5-98 5Z"/>
  <g fill="var(--pine)">${pine(707,174,42)}${pine(718,175,62)}${pine(795,168,54)}</g>
  <path fill="var(--cabin)" d="M732 176v-23l16-18 15 19v21z"/>
  <path fill="var(--trunk)" d="M759 154h27v20l-27 2zm-19 22v-16h8v16z"/>
  <path fill="var(--roof)" d="m725 157 20-26h28l21 23-34 4-15-21-14 20z"/>
  <path class="lit-windows" fill="var(--window)" d="M751 160h5v7h-5zm15-1h6v7h-6zm9-1h6v7h-6zm-33-9h6v6h-6z"/>
  <path d="M765 137v-13h5v16" fill="var(--trunk)"/>
  <path d="M767 122c-15-13 13-13 1-24-12-8-15-9-13-18" fill="none" stroke="var(--cloud)" stroke-width="3" opacity=".7"/>
  <g class="lantern"><path stroke="var(--pine)" stroke-width="3" d="M708 179v-26h12v6"/><circle cx="720" cy="163" r="28" fill="url(#halo)"/><rect x="715" y="157" width="10" height="13" rx="4" fill="#fff6a0" stroke="#c36426" stroke-width="2"/></g>
  <g class="fireflies" fill="#ffed7a">${repeat(12,i=>'<circle cx="'+(662+i*11)+'" cy="'+(173+Math.sin(i*9)*12)+'" r="1.9"/>')}</g>
  <g fill="var(--trunk)">${forest(22,821,86,t=>228-t*16,120)}${pine(894,193,206)}${pine(847,212,142)}<path d="M655 240q125-27 245-42v42z"/>
  <use href="#bird" x="510" y="56"/><use href="#bird" transform="translate(539 44)scale(.72)"/><use href="#bird" transform="translate(532 70)scale(.52)"/></g>
  </g><g class="sail" fill="var(--sunlight)"><path d="M639 184v-18l-12 18Zm2-13v13h6Z"/><path d="M624 186h27l-5 4h-18Z" fill="var(--roof)"/></g>
  <g class="paddle"><path fill="var(--roof)" d="M532 209q19 4 41-1l-8 7h-26Z"/>
  <path fill="var(--trunk)" d="M549 211v-7q4-7 9 0l2 7Z"/><circle cx="553" cy="200" r="3" fill="var(--trunk)"/>
  <path stroke="var(--trunk)" stroke-width="1.8" d="m546 199 15 18m-3-4 5 6"/>
  <path opacity=".25" fill="var(--pine)" d="M524 217h53l-21 2h-17zm15 5h15v1h-15Z"/>
  </g><path fill="url(#fade)" d="M0 0h530v240H0Z"/>
  </svg>`;
}
export const lake = () => drawing ??= drawLake();
