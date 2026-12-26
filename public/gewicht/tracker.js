// Justins Gewichts-Tracker, aus dem Original übernommen. Aussehen und Rechenwege sind gleich, gespeichert wird im eigenen Konto.
{
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const DAY=864e5,pd=s=>{const[a,b,c]=String(s).split('-').map(Number);return new Date(a,b-1,c)},days=(a,b)=>Math.round((pd(b)-pd(a))/DAY);
const f=(n,d=0)=>n==null||!isFinite(n)?'–':n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const kg=n=>f(n,Math.abs(n%1)>.04&&Math.abs(n%1)<.96?1:0),sg=(n,d=0)=>(n>0?'+':n<0?'−':'±')+f(Math.abs(n),d);
const dt=(s,o={day:'numeric',month:'short'})=>(s instanceof Date?s:pd(s)).toLocaleDateString('de-DE',o),dl=s=>dt(s,{day:'2-digit',month:'2-digit',year:'numeric'});
const V={front:'Vorn',side:'Seite',back:'Hinten'};
// Umfänge, für die es mindestens eine Messung gibt. Die anderen lassen sich auch nicht hochrechnen.
const has=()=>MK.filter(k=>D[0]?.m[k]!=null);
const M={neck:['Hals','aus Fotos'],chest:['Brust','aus Fotos'],waist:['Bauch','aus Fotos'],hip:['Hüfte','teils verdeckt'],arm:['Oberarm','aus Fotos, unsicher'],forearm:['Unterarm','aus Fotos, unsicher'],thigh:['Oberschenkel','nur Modell'],calf:['Wade','nur Modell']};
const MK=Object.keys(M);
// D: alle Messungen mit Rechenwerten, Q: Auswahl mit Abstand für Diagramme je Messung. period: Tage im Verlauf, 0 heißt alle.
let person=null,loaded=0,raw=[],D=[],Q=[],all=false,period=0,P=null,view='side',fv='side',A,B,Mk,edit=null,armed=false,ready=false;
const BASE='/trends/gewicht/',src=id=>BASE+'fotos/'+encodeURIComponent(id);

/* ---------- Berechnung ---------- */
const fit=k=>{const q=raw.filter(e=>e.m?.[k]>0),n=q.length;if(!n)return()=>null;const mx=q.reduce((s,e)=>s+e.weight,0)/n,my=q.reduce((s,e)=>s+e.m[k],0)/n,xx=q.reduce((s,e)=>s+(e.weight-mx)**2,0),b=xx>1?q.reduce((s,e)=>s+(e.weight-mx)*(e.m[k]-my),0)/xx:my/mx/2;return w=>my+b*(w-mx)};
const healthy=h=>Math.floor(24.9*(h/100)**2*2)/2;
function calc(){
  if(P.auto)P.goal=healthy(P.height);
  const fits=Object.fromEntries(MK.map(k=>[k,fit(k)])),H=P.height;
  D=raw.filter(e=>e.date&&e.weight>0).sort((a,b)=>a.date<b.date?-1:1).map(e=>{
    const m={};for(const k of MK)m[k]=e.m?.[k]>0?+e.m[k]:fits[k](e.weight);
    const bmi=e.weight/(H/100)**2,l=Math.log10;
    const bf=[['Navy',m.waist&&m.neck?86.01*l(Math.max(m.waist-m.neck,10)/2.54)-70.041*l(H/2.54)+36.76:NaN],['RFM',m.waist?64-20*H/m.waist:NaN],['Deurenberg',1.2*bmi+.23*P.age-16.2]].filter(x=>isFinite(x[1])).map(([a,b])=>[a,Math.min(60,Math.max(4,b))]);
    const fat=bf.reduce((s,x)=>s+x[1],0)/bf.length,fm=e.weight*fat/100;
    return{...e,m0:e.m,m,bmi,bf,fat,lo:Math.min(...bf.map(x=>x[1])),hi:Math.max(...bf.map(x=>x[1])),fm,lm:e.weight-fm,bmr:10*e.weight+6.25*H-5*P.age+5}});
  // Wer sich täglich wiegt, hat viele Tage nur mit Gewicht. Messungen mit Fotos oder Umfängen bleiben alle, dazwischen genügt eine alle vier Wochen.
  const plain=D.filter(e=>![e.photos,e.m0,e.look].some(o=>o&&Object.keys(o).length));if(plain.length>10)for(const e of plain)e.auto=true;
  Q=[];for(const e of D)if(!e.auto||!Q.length||e===D.at(-1)||days(Q.at(-1).date,e.date)>=28)Q.push(e);
  Q=Q.filter((e,i)=>!e.auto||!i||i===Q.length-1||days(e.date,Q[i+1].date)>=7);
}
const full=()=>D.filter(e=>!e.auto);
const cls=b=>b<18.5?'Untergewicht':b<25?'Normalgewicht':b<30?'Übergewicht':b<35?'Adipositas Grad I':b<40?'Adipositas Grad II':'Adipositas Grad III';

/* ---------- Tooltip und Achsen ---------- */
const tip=$('tip');
function show(t,x,y){tip.textContent=t;tip.hidden=false;const r=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x+14))+'px';tip.style.top=Math.max(8,y-r.height-12)+'px'}
const hideTip=()=>tip.hidden=true;addEventListener('scroll',hideTip,{passive:true});
function hover(svg,pts,txt,top,bot){
  const g=svg.querySelector('.x');let i=-1;
  const go=(n,cx,cy)=>{i=n;const p=pts[n];g.innerHTML=`<path d="M${p[0]} ${top}V${bot}" stroke="var(--mut)"/><circle cx="${p[0]}" cy="${p[1]}" r="7" fill="none" stroke="var(--ink)" stroke-width="2"/>`;show(txt(n),cx,cy)};
  svg.onpointermove=e=>{const r=svg.getBoundingClientRect(),x=e.clientX-r.left;let b=0;pts.forEach((p,n)=>{if(Math.abs(p[0]-x)<Math.abs(pts[b][0]-x))b=n});go(b,e.clientX,r.top+pts[b][1])};
  svg.onpointerleave=svg.onblur=()=>{hideTip();g.innerHTML='';i=-1};
  svg.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();const n=Math.max(0,Math.min(pts.length-1,i<0?(d>0?0:pts.length-1):i+d)),r=svg.getBoundingClientRect();go(n,r.left+pts[n][0],r.top+pts[n][1])};
}
const path=p=>p.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join('');
function months(a,b,x){let s='',d=new Date(a.getFullYear(),a.getMonth()+1,1),n=Math.ceil((b-a)/DAY/30/Math.max(2,(x(b)-x(a))/70));for(;d<=b;d=new Date(d.getFullYear(),d.getMonth()+n,1))s+=`<text x="${x(d)}" y="@" text-anchor="middle">${dt(d,{month:'short'})}${d.getMonth()<n?' '+String(d.getFullYear()).slice(2):''}</text>`;return s}

/* ---------- Diagramme ---------- */
// Ein Weg vom Start zum Ziel: oben die drei Zahlen, die zählen, unten jede zehnte Marke.
function tape(){
  const s=$('tape'),W=s.clientWidth,a=D[0].weight,z=D.at(-1).weight,hi=Math.max(a,z),lo=Math.min(P.goal,z),pad=8,Y=72,x=w=>pad+(hi-w)/Math.max(1,hi-lo)*(W-2*pad);
  const X=x(z),bar=(p,q,c)=>`<path d="M${p} ${Y}H${q}" stroke="${c}" stroke-width="16" stroke-linecap="round"/>`;
  let t='<defs><linearGradient id="tG" gradientUnits="userSpaceOnUse" x1="0" x2="'+Math.max(1,X)+'" y1="0" y2="0"><stop stop-color="#5ac8fa"/><stop offset="1" stop-color="var(--blue)"/></linearGradient></defs>'+bar(pad,W-pad,'var(--fill)');
  if(z<a)t+=bar(x(a),X+.01,'url(#tG)');
  const step=10*(x(0)-x(10)<42?2:1);
  for(let w=Math.floor(hi/10)*10;w>=lo;w-=10){const m=x(w);if(m<pad+8||m>W-pad-8)continue;
    if(Math.abs(m-X)>22)t+=`<circle cx="${m}" cy="${Y}" r="2.5" fill="${w>z&&w<=a?'#fff':'var(--mut)'}" opacity="${w>z&&w<=a?.95:.55}"/>`;
    if(w%step===0&&m>24&&m<W-24)t+=`<text x="${m}" y="${Y+36}" text-anchor="middle">${w}</text>`}
  t+=`<circle class="now" cx="${X}" cy="${Y}" r="14" fill="#fff"/><circle cx="${X}" cy="${Y}" r="8" fill="var(--blue)"/>`;
  // Die Zahl von heute steht über ihrem Punkt. Start und Ziel weichen, wenn sie sich sonst berühren.
  const l=(q,n,v,k,on)=>`<text x="${q}" y="13" text-anchor="${k}">${n}</text><text class="${on?'big':'v'}" x="${q}" y="${on?42:36}" text-anchor="${k}">${kg(v)}</text>`;
  if(X>108)t+=l(0,'Start',a,'start');
  if(z>P.goal&&X<W-108)t+=l(W,'Ziel',P.goal,'end');
  s.innerHTML=t+(X<50?l(0,'Jetzt',z,'start',1):X>W-50?l(W,'Jetzt',z,'end',1):l(X,'Jetzt',z,'middle',1));
  s.setAttribute('aria-label',`Vom Start mit ${kg(a)} kg bis zum Ziel mit ${kg(P.goal)} kg. Jetzt ${kg(z)} kg.`);
}
// Von Tag zu Tag schwankt das Gewicht stark. Mit täglichen Werten zählt deshalb das Tempo über mindestens vier Wochen.
const since=()=>D.some(e=>e.auto)?D.findLast(e=>days(e.date,D.at(-1).date)>=28)||D[0]:D.at(-2);
function rate(){const z=D.at(-1),a=since();return D.length<2?0:(a.weight-z.weight)/Math.max(1,days(a.date,z.date))}
const shown=()=>{const l=period?D.filter(e=>days(e.date,D.at(-1).date)<=period):D;return l.length>1?l:D};
// Bei täglichen Werten zeigt die Linie den Schnitt der Tage ringsum, je näher, desto stärker. Anfang und Ende bleiben genau.
const calm=(p,y,list)=>p.map((c,i)=>{if(list[i]===D[0]||i===p.length-1)return c;let s=0,n=0;for(const e of D){const g=5-Math.abs(days(list[i].date,e.date));if(g>0){s+=g*e.weight;n+=g}}return[c[0],y(s/n)]});
function weight(D=shown()){
  const s=$('cW'),W=s.clientWidth,H=380,L=38,R=16,T=16,Bm=H-30,d0=pd(D[0].date),last=D.at(-1),dl_=pd(last.date),r=rate(),ext=!period&&r>0&&P.goal<last.weight?Math.min(120,(last.weight-P.goal)/r):0,d1=new Date(+dl_+Math.max(ext,period?1:4)*DAY);
  const fw=last.weight-r*ext,ws=D.map(e=>e.weight).concat(fw),high=Math.max(...ws),low=Math.min(...ws),st=!period||high-low>15?10:high-low>6?5:2,hi=Math.ceil(high/st)*st,lo=Math.floor((low-1)/st)*st;
  const x=d=>L+(d-d0)/(d1-d0)*(W-L-R),y=w=>T+(hi-w)/(hi-lo)*(Bm-T);let t='';
  for(let w=lo;w<=hi;w+=st)t+=`<path d="M${L} ${y(w)}H${W-R}" stroke="var(--line)"/><text x="${L-8}" y="${y(w)+4}" text-anchor="end">${w}</text>`;
  for(const b of[25,30,35,40]){const w=b*(P.height/100)**2;if(w>lo+1&&w<hi-1)t+=`<path d="M${L} ${y(w)}H${W-R}" stroke="var(--mut)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${w<last.weight?L+6:W-R}" y="${y(w)-6}" text-anchor="${w<last.weight?"start":"end"}">BMI ${b}: ${f(w,1)} kg</text>`}
  if(period===30)for(let i=7;i<=28;i+=7){const d=new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()+i);if(d<=dl_)t+=`<text x="${x(d)}" y="${H-6}" text-anchor="middle">${d.getDate()}.${d.getMonth()+1}.</text>`}
  else t+=months(d0,d1,x).replaceAll('@',H-6);
  const p=D.map(e=>[x(pd(e.date)),y(e.weight)]),dense=(p.at(-1)[0]-p[0][0])/p.length<16&&D.some(e=>e.auto),q=dense?calm(p,y,D):p;
  t+=`<path d="${path(q)}L${p.at(-1)[0]} ${Bm}L${p[0][0]} ${Bm}Z" fill="var(--blue)" opacity=".1"/>`;
  if(ext)t+=`<path d="M${p.at(-1)}L${x(d1)} ${y(fw)}" stroke="var(--blue)" stroke-width="2" stroke-dasharray="3 5" fill="none"/><text x="${x(d1)}" y="${y(fw)+20}" text-anchor="end">Prognose ${kg(Math.round(fw))} kg</text>`;
  if(dense)t+=`<path id="dots" d="${p.map(c=>`M${c[0].toFixed(1)} ${c[1].toFixed(1)}h.01`).join('')}" stroke="var(--blue)" stroke-width="4" stroke-linecap="round" opacity=".35"/>`;
  t+=`<path d="${path(q)}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`+p.map((q,i)=>D[i].auto&&dense&&i<p.length-1?'':`<circle cx="${q[0]}" cy="${q[1]}" r="${i===p.length-1?8:5}" fill="var(--blue)" stroke="var(--soft)" stroke-width="${i===p.length-1?3:2}"/>`).join('');
  t+=(period?'':`<text class="v" x="${p[0][0]+12}" y="${p[0][1]+2}">${kg(D[0].weight)} kg</text>`)+`<text class="v" x="${p.at(-1)[0]+4}" y="${p.at(-1)[1]-14}" text-anchor="middle">${kg(last.weight)} kg</text><g class="x"></g>`;
  s.innerHTML=t;hover(s,p,i=>`${kg(D[i].weight)} kg\n${dl(D[i].date)}\nBMI ${f(D[i].bmi,1)}\n${i?sg(D[i].weight-D[i-1].weight,1)+' kg seit der letzten Messung':period?'':'Start'}`,T,Bm);
}
function fat(D=Q){
  const s=$('cF'),W=s.clientWidth,H=280,L=34,R=18,T=18,Bm=H-30,d0=pd(D[0].date),d1=new Date(Math.max(+pd(D.at(-1).date),+d0+5*DAY)),hi=Math.ceil((Math.max(...D.map(e=>e.hi))+1)/5)*5,lo=Math.floor((Math.min(...D.map(e=>e.lo))-1)/5)*5;
  const x=d=>L+8+(d-d0)/(d1-d0)*(W-L-R-8),y=w=>T+(hi-w)/(hi-lo)*(Bm-T);let t='';
  for(let w=lo;w<=hi;w+=5)t+=`<path d="M${L} ${y(w)}H${W-R}" stroke="var(--line)"/><text x="${L-8}" y="${y(w)+4}" text-anchor="end">${w}</text>`;
  t+=months(d0,d1,x).replaceAll('@',H-6);
  const X=D.map(e=>x(pd(e.date))),p=D.map((e,i)=>[X[i],y(e.fat)]);
  t+=`<path d="${path(D.map((e,i)=>[X[i],y(e.hi)]))}${path(D.map((e,i)=>[X[i],y(e.lo)]).reverse()).replace('M','L')}Z" fill="var(--org)" opacity=".16"/><path d="${path(p)}" fill="none" stroke="var(--org)" stroke-width="2.5" stroke-linejoin="round"/>`+p.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="5" fill="var(--org)" stroke="var(--soft)" stroke-width="2"/>`).join('');
  t+=`<text class="v" x="${p[0][0]+10}" y="${p[0][1]-8}">${f(D[0].fat)} %</text>`+(D.length>1?`<text class="v" x="${p.at(-1)[0]}" y="${p.at(-1)[1]-13}" text-anchor="end">${f(D.at(-1).fat)} %</text>`:'')+'<g class="x"></g>';
  s.innerHTML=t;hover(s,p,i=>`${f(D[i].fat,1)} %\n${dl(D[i].date)}\n`+D[i].bf.map(b=>`${b[0]}: ${f(b[1],1)} %`).join('\n'),T,Bm);
}
function mass(D=Q){
  const s=$('cM'),W=s.clientWidth,H=280,T=24,Bm=H-30,hi=Math.max(...D.map(e=>e.weight)),n=D.length,bw=W/n,w=Math.min(24,bw*.5),k=(Bm-T)/hi;let t=`<path d="M0 ${Bm}H${W}" stroke="var(--line)"/>`;
  D.forEach((e,i)=>{const c=bw*(i+.5),a=e.lm*k,b=e.fm*k,X=c-w/2,Y=Bm-a-2-b;t+=`<g data-i="${i}" tabindex="0" role="img" aria-label="${dl(e.date)}: Fett ${f(e.fm,1)} kg, fettfrei ${f(e.lm,1)} kg"><rect x="${c-bw/2}" y="0" width="${bw}" height="${H}" fill="transparent"/><rect x="${X}" y="${Bm-a}" width="${w}" height="${a}" fill="var(--blue)"/><path d="M${X} ${Y+b}V${Y+4}q0-4 4-4h${w-8}q4 0 4 4V${Y+b}Z" fill="var(--org)"/>${!i||i===n-1?`<text class="v" x="${c}" y="${Y-8}" text-anchor="middle">${f(e.fm)} + ${f(e.lm)}</text>`:''}${bw>48||i%2===0&&i!==n-2||i===n-1?`<text x="${c}" y="${H-8}" text-anchor="middle">${bw>48?dt(e.date):pd(e.date).getDate()+'.'+(pd(e.date).getMonth()+1)+'.'}</text>`:''}</g>`});
  s.innerHTML=t;s.querySelectorAll('g').forEach(g=>{const e=D[g.dataset.i],go=v=>{const r=g.getBoundingClientRect();show(`Fett ${f(e.fm,1)} kg\nFettfrei ${f(e.lm,1)} kg\n${dl(e.date)}`,v.clientX||r.left,v.clientY||r.top+40)};g.onpointermove=go;g.onfocus=go;g.onpointerleave=g.onblur=hideTip});
}
function bmi(D=Q){
  const s=$('cB'),W=s.clientWidth,a=Math.min(18,Math.floor(Math.min(...D.map(e=>e.bmi)))),b=Math.max(45,Math.ceil(D[0].bmi)+1),x=v=>(v-a)/(b-a)*W,C=[[18,18.5],[18.5,25,'Normal'],[25,30,'Übergewicht'],[30,35,'Grad I'],[35,40,'Grad II'],[40,b,'Grad III']],op=[.1,.18,.32,.5,.72,.95];let t='';
  C.forEach((c,i)=>{const w=x(c[1])-x(c[0]);t+=`<rect x="${x(c[0])+1}" y="52" width="${Math.max(0,w-2)}" height="16" rx="8" fill="var(--blue)" opacity="${op[i]}"/>`;if(c[2])t+=`<text x="${x(c[0])+3}" y="106">${w>74?c[2]:c[2].replace('Grad ','').replace('Übergewicht','Über').slice(0,Math.max(3,w/8|0))}</text><text x="${x(c[0])+3}" y="88">${f(c[0],c[0]%1?1:0)}</text>`});
  D.forEach((e,i)=>{const l=i===D.length-1;t+=`<circle cx="${x(e.bmi)}" cy="60" r="${l?10:5}" fill="${l?'var(--ink)':'var(--mut)'}" stroke="var(--soft)" stroke-width="2"><title>${dl(e.date)}: ${f(e.bmi,1)}</title></circle>`});
  const q=D.at(-1);t+=`<text class="v" x="${x(q.bmi)}" y="38" text-anchor="middle">Jetzt ${f(q.bmi,1)}</text>`;if(Math.abs(x(D[0].bmi)-x(q.bmi))>96)t+=`<text class="v" x="${Math.min(W-40,x(D[0].bmi))}" y="38" text-anchor="middle">Start ${f(D[0].bmi,1)}</text>`;
  s.innerHTML=t;
}
function mini(D=Q){
  const K=has(),ch=K.map(k=>D.map(e=>e.m[k]-D[0].m[k])),lo=Math.min(-1,...ch.flat()),hi=Math.max(1,...ch.flat()),d0=pd(D[0].date),sp=Math.max(1,pd(D.at(-1).date)-d0);
  $('mini').innerHTML=K.map((k,n)=>{const p=D.map((e,i)=>[4+(pd(e.date)-d0)/sp*92,6+(hi-ch[n][i])/(hi-lo)*58]),q=D.at(-1),from=q.src?.[k];
    return`<figure class="card"><h3>${M[k][0]}</h3><p class="num">${f(q.m[k],q.m[k]%1?1:0)} <small>cm</small></p><svg class="ch" viewBox="0 0 100 70" height="84" preserveAspectRatio="none" role="img" aria-label="${M[k][0]}: ${D.map(e=>f(e.m[k],1)).join(', ')} cm"><path d="M0 ${6+hi/(hi-lo)*58}H100" stroke="var(--line)" vector-effect="non-scaling-stroke"/><path d="${path(p)}" fill="none" stroke="var(--blue)" stroke-width="2.5" vector-effect="non-scaling-stroke"/>${p.map((c,i)=>`<path d="M${c[0]} ${c[1]}h.001" stroke="var(--blue)" stroke-width="${i===p.length-1?11:7}" stroke-linecap="round" vector-effect="non-scaling-stroke"><title>${dl(D[i].date)}: ${f(D[i].m[k],1)} cm</title></path>`).join('')}</svg><small>Start ${f(D[0].m[k],1)} cm, ${from==='tape'?'selbst eingetragen':from==='claude'?'von Claude geschätzt':q.m&&raw.find(e=>e.date===q.date)?.m?.[k]?M[k][1]:'hochgerechnet'}</small></figure>`}).join('');
}
function mark(){
  const e=D.find(e=>e.date===Mk)||D.at(-1),o=$('mark');
  if(!e?.photos?.front){o.innerHTML='<div class="none sm">Für diesen Termin gibt es kein Foto von vorn.</div>';return}
  const L=e.marks||{};
  o.innerHTML=`<img class="ph" src="${E(src(e.photos.front))}" alt="Foto von vorn, ${dl(e.date)}"><svg viewBox="0 0 300 400" aria-hidden="true">`+Object.entries(L).filter(([k])=>M[k]).map(([k,v])=>{const[a,b,y]=v.map(Number),x1=a*300,x2=b*300,Y=y*400,txt=`${M[k][0]} ${f(e.m[k],0)} cm`,w=txt.length*7+18;
    return`<path d="M${x1} ${Y}H${x2}M${x1} ${Y-6}v12M${x2} ${Y-6}v12" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><g transform="translate(${k==='arm'?6:(x1+x2)/2-w/2} ${k==='neck'?Y+8:Y-(k==='arm'?30:26)})"><rect width="${w}" height="20" rx="10" fill="#000" opacity=".62"/><text x="${w/2}" y="14.5" text-anchor="middle" style="fill:#fff;font-size:13px;font-weight:600">${txt}</text></g>`}).join('')+'</svg>';
}

/* ---------- Seite ---------- */
const trow=r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`,thead=r=>`<thead><tr>${r.map(c=>`<th>${c}</th>`).join('')}</tr></thead>`;
function compare(){
  const has=D.filter(e=>e.photos?.[view]);
  if(!has.find(e=>e.date===A))A=has[0]?.date;if(!has.find(e=>e.date===B))B=has.at(-1)?.date;
  const opt=has.map(e=>`<option value="${E(e.date)}">${dt(e.date)}, ${kg(e.weight)} kg</option>`).join('');
  for(const[i,d,im,c]of[['selA',A,'imgA','capA'],['selB',B,'imgB','capB']]){$(i).innerHTML=opt;$(i).value=d;const e=has.find(e=>e.date===d);$(im).hidden=!e;$(c).textContent=e?`${dt(e.date)}, ${kg(e.weight)} kg`:'Noch kein Foto';if(e){const u=src(e.photos[view]);if($(im).getAttribute('src')!==u)$(im).src=u;$(im).alt=`${V[view]}, ${dl(e.date)}, ${kg(e.weight)} kg`}}
  seg('views',view,v=>{view=v;compare()});
}
function seg(id,cur,cb){const o=$(id);if(!o.children.length)o.innerHTML=Object.entries(V).map(([k,n])=>`<button type="button" data-k="${k}">${n}</button>`).join('');o.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.k===cur);b.onclick=()=>cb(b.dataset.k)})}
const ranges=()=>{const o=$('span');o.innerHTML=[[30,'Monat'],[90,'3 Monate'],[0,'Alles']].map(([d,n])=>`<button type="button" data-d="${d}" aria-pressed="${d===period}">${n}</button>`).join('');o.querySelectorAll('button').forEach(b=>b.onclick=()=>{period=+b.dataset.d;o.querySelectorAll('button').forEach(c=>c.setAttribute('aria-pressed',c===b));weight()})};
function film(D=full()){
  seg('filmV',fv,v=>{fv=v;film()});
  $('film').innerHTML=D.map((e,i)=>e.photos?.[fv]?`<button data-i="${i}" aria-label="${V[fv]}, ${dl(e.date)} vergrößern"><div class="pic"><img class="ph" loading="lazy" src="${E(src(e.photos[fv]))}" alt=""></div><b>${kg(e.weight)} kg</b><small>${dl(e.date)}</small></button>`:`<div><div class="pic"><div class="none sm">Kein Foto</div></div><b>${kg(e.weight)} kg</b><small>${dl(e.date)}</small></div>`).join('');
  $('film').querySelectorAll('button').forEach(b=>b.onclick=()=>{const e=D[b.dataset.i];$('zImg').src=src(e.photos[fv]);$('zImg').alt=`${V[fv]}, ${dl(e.date)}`;$('zCap').textContent=`${V[fv]}, ${dl(e.date)}, ${kg(e.weight)} kg`;$('zoom').showModal()});
}
function graphs(){if(!D.length)return;tape();weight();fat();mass();bmi()}
function render(){
  const home=$(P?'profHome':'setupProf');if($('prof').parentElement!==home)home.append($('prof'));
  $('setup').hidden=!!P;if(!P){D=[];$('app').hidden=$('state').hidden=true;return}
  calc();const ok=D.length>0;$('app').hidden=!ok;$('state').hidden=ok;
  if(!ok){$('state').innerHTML='<h2>Noch keine Messung</h2><p style="margin:12px 0 20px">Trag dein Gewicht und, wenn du magst, Fotos ein.</p><button class="main" id="first">Erste Messung eintragen</button>';$('first').onclick=()=>openForm();return}
  const a=D[0],z=D.at(-1),loss=a.weight-z.weight,n=days(a.date,z.date),wk=n?loss/n*7:0,r=rate();
  $('title').textContent=D.length>1?`${kg(Math.abs(loss))} kg ${loss>=0?'leichter':'schwerer'} in ${n} Tagen`:`Start bei ${kg(a.weight)} kg`;
  $('sub').textContent=`Von ${kg(a.weight)} auf ${kg(z.weight)} kg, das sind ${f(Math.abs(loss)/a.weight*100)} % des Startgewichts.`;
  $('profText').textContent=`Normalgewicht heißt BMI unter 25, bei ${f(P.height,P.height%1?1:0)} cm also höchstens ${kg(healthy(P.height))} kg. Bist du 1 cm größer, sinkt dein BMI um etwa ${f(z.bmi-z.weight/((P.height+1)/100)**2,1)}.`;
  if(document.activeElement?.form!==$('prof')){$('pN').checked=!!P.auto;$('pG').disabled=!!P.auto}
  const span=a.weight-P.goal,pc=span>0?Math.max(0,Math.min(1,loss/span)):1,ci=2*Math.PI*48;
  $('ring').innerHTML=`<circle cx="56" cy="56" r="48" stroke="var(--fill)"/><circle cx="56" cy="56" r="48" stroke="var(--blue)" stroke-linecap="round" stroke-dasharray="${ci*pc} ${ci}" transform="rotate(-90 56 56)"/><text class="v" x="56" y="64" text-anchor="middle" style="font-size:24px;font-weight:700">${f(pc*100)} %</text>`;$('ring').setAttribute('aria-label',`${f(pc*100)} % des Wegs zum Ziel`);
  $('gT').textContent=z.weight>P.goal?`Noch ${kg(z.weight-P.goal)} kg`:'Ziel erreicht';$('gS').textContent=`bis ${kg(P.goal)} kg${P.auto?', dem Normalgewicht':''}. Geschafft: ${kg(loss)} kg.`;
  for(const[i,k]of[['pH','height'],['pA','age'],['pG','goal']])if(document.activeElement!==$(i))$(i).value=P[k];
  const F=(t,v,u,s,i,c='blue')=>`<div class="card" style="--c:var(--${c})"><dt><svg class="ic" aria-hidden="true"><use href="#i-${i}"/></svg>${t}</dt><dd class="num">${v} <small>${u}</small></dd><dd class="sm">${s}</dd></div>`;
  $('facts').innerHTML=F('BMI',f(z.bmi,1),'',`Start ${f(a.bmi,1)}, jetzt ${cls(z.bmi)}`,'body')+F('Körperfett',f(z.fat),'%',`Geschätzt ${f(z.lo)} bis ${f(z.hi)} %, Start ${f(a.fat)} %`,'drop','org')+F('Bauchumfang',f(z.m.waist),'cm',z.m.waist?`Start ${f(a.m.waist)} cm, ${sg(z.m.waist-a.m.waist)} cm`:'Noch nicht eingetragen','tape')+F('Fettmasse',f(z.fm,1),'kg',`${sg(z.fm-a.fm,1)} kg seit dem Start`,'scale','org')+F('Pro Woche',f(Math.abs(wk),2),'kg',`Im Schnitt, zuletzt ${f(r*7,2)} kg`,'clock');
  const iv=Q.slice(1).map((e,i)=>({l:`${dt(Q[i].date)} bis ${dt(e.date)}`,d:days(Q[i].date,e.date),k:Q[i].weight-e.weight,auto:e.auto})).filter(i=>!i.auto||i.d>=7).map(i=>({...i,r:i.k/Math.max(1,i.d)*7})),mx=Math.max(.1,...iv.map(i=>Math.abs(i.r))),best=iv.reduce((b,i)=>!b||i.r>b.r?i:b,null);
  $('hV').textContent=!iv.length?'Verlauf':best===iv[0]&&iv.length>1?'Am schnellsten ging es am Anfang':'So ist das Gewicht gelaufen';
  $('lV').textContent=best?`Stärkste Phase: ${best.l} mit ${f(best.r,2)} kg pro Woche. In den ersten Wochen geht meist auch viel Wasser mit.`:'Ab der zweiten Messung steht hier das Tempo.';
  $('cT').innerHTML=iv.map(i=>`<div><span>${i.l}<br><small>${sg(-i.k,1)} kg in ${i.d} Tagen</small></span><b>${f(i.r,2)}</b><i style="--w:${Math.abs(i.r)/mx*100}%;--c:${i.r<0?'var(--org)':'var(--blue)'}"></i></div>`).join('');
  const dm=has().map(k=>[k,z.m[k]-a.m[k]]).sort((p,q)=>p[1]-q[1]);
  $('hK').textContent=dm[0]?.[1]<-1?`${M[dm[0][0]][0]}: rund ${f(-dm[0][1])} cm weniger Umfang`:'Umfänge';
  const md=Math.max(1,...dm.map(q=>Math.abs(q[1])));$('cU').innerHTML=dm.map(([k,v])=>`<div><span>${M[k][0]}</span><b>${sg(v,1)}</b><i style="--w:${Math.abs(v)/md*100}%"></i></div>`).join('')||'<p class="sm">Noch keine Umfänge eingetragen.</p>';
  const R=(t,g,d,h)=>trow([`${t}<br><small>${h}</small>`,f(g(a)||null,d),`<b>${f(g(z)||null,d)}</b>`]);
  $('ratio').innerHTML=thead(['','Start','Jetzt'])+R('Bauch zu Größe',e=>e.m.waist/P.height,2,'Richtwert: unter 0,50')+R('Bauch zu Hüfte',e=>e.m.waist/e.m.hip,2,'Richtwert für Männer: unter 0,90')+R('Brust zu Bauch',e=>e.m.chest/e.m.waist,2,'Über 1: Brust breiter als Bauch');
  const T=full().length?full():[z];$('selM').innerHTML=T.map(e=>`<option value="${E(e.date)}">${dl(e.date)}, ${kg(e.weight)} kg</option>`).join('');if(!T.find(e=>e.date===Mk))Mk=(T.filter(e=>e.marks).at(-1)||T.at(-1)).date;$('selM').value=Mk;
  $('hF').textContent=`Vom BMI ${f(a.bmi,1)} auf ${f(z.bmi,1)}`;
  const c1=cls(a.bmi),c2=cls(z.bmi),nx=[40,35,30,25].find(b=>b<z.bmi);
  $('lF').textContent=(c1!==c2?`Das ist der Schritt von ${c1} zu ${c2}. `:`Einstufung: ${c2}. `)+(nx?`Die nächste Schwelle, BMI ${nx}, liegt bei ${f(nx*(P.height/100)**2,1)} kg.`:'');
  const df=a.fm-z.fm,dm2=a.lm-z.lm,good=df>0&&dm2>0;$('split').parentElement.hidden=!good;
  if(good){const q=Math.round(df/(df+dm2)*100);$('hS').textContent=`Woraus die ${kg(loss)} kg bestehen`;$('split').innerHTML=`<span style="--c:var(--org);--f:${q}">${q} %</span><span style="--c:var(--blue);--f:${100-q}">${100-q} %</span>`;$('tS').textContent=`Rund ${f(df)} kg Fett und ${f(dm2)} kg fettfreie Masse.`}
  const L=D.filter(e=>e.look?.length).at(-1),S=L?[...L.look].sort((p,q)=>q.s-p.s):[];
  $('hL').textContent=S.length?`Am deutlichsten verändert: ${S[0].r}`:'Was man sieht';$('lL').textContent=S.length?`Einschätzung nach den Fotos bis ${dl(L.date)}. Vier Striche heißen: sehr deutlich verändert.`:'';
  $('look').innerHTML=S.map(o=>{const s=Math.max(0,Math.min(4,+o.s||0));return`<div class="card"><h3>${E(o.r)}</h3><div class="dots" role="img" aria-label="${s} von 4">${[1,2,3,4].map(i=>`<i class="${i<=s?'on':''}"></i>`).join('')}</div><p>${E(o.t)}</p></div>`}).join('');
  $('log').innerHTML=D.filter(e=>e.note).reverse().map(e=>`<li><b>${dl(e.date)}</b><span class="num">${kg(e.weight)} kg</span><p>${E(e.note)}</p></li>`).join('');
  const G=[];for(let w=Math.ceil(z.weight/5)*5-5;w>P.goal&&G.length<3;w-=5)if(![35,30,25].some(b=>Math.abs(b*(P.height/100)**2-w)<1))G.push([w,`${w} kg`]);for(const b of[35,30,25]){const w=b*(P.height/100)**2;if(w<z.weight&&w>P.goal+.5)G.push([w,`BMI ${b}`])}if(P.goal<z.weight)G.push([P.goal,'Ziel']);G.sort((p,q)=>q[0]-p[0]);
  const eta=w=>r>0?new Date(+pd(z.date)+(z.weight-w)/r*DAY):null,ge=eta(P.goal);
  $('hP').textContent=P.goal>=z.weight?'Ziel erreicht':ge?`${kg(P.goal)} kg sind bis ${dt(ge,{month:'long',year:'numeric'})} möglich`:'Prognose';
  $('goals').innerHTML=thead(['Etappe','Gewicht','Noch','Etwa am'])+G.map(([w,t])=>trow([t,f(w,1)+' kg',f(z.weight-w,1)+' kg',eta(w)?dt(eta(w),{day:'numeric',month:'short',year:'numeric'}):'–'])).join('');
  if(D.some(e=>e.auto))$('lP').textContent=`seit dem ${dl(since().date)}`;
  const de=n?loss*7700/n:0;
  $('energy').innerHTML=trow(['Grundumsatz am Start',f(a.bmr)+' kcal'])+trow(['Grundumsatz jetzt',`<b>${f(z.bmr)} kcal</b>`])+trow(['Defizit pro Tag, gesamter Zeitraum',f(de)+' kcal'])+trow(['Defizit pro Tag, zuletzt',f(r*7700)+' kcal'])+trow(['Eingespart insgesamt',f(loss*7700)+' kcal'])+trow(['<small>Mifflin-St.-Jeor und 7.700 kcal je kg, grobe Näherung</small>','']);
  $('span').hidden=!D.some(e=>e.auto);if($('span').hidden)period=0;ranges();
  const rows=all?D:D.filter((e,i)=>!e.auto||i>=D.length-7);
  $('more').hidden=rows.length===D.length;$('more').textContent=`Alle ${D.length} Messungen zeigen`;$('more').onclick=()=>{all=true;render()};
  $('table').innerHTML=thead(['Datum','Gewicht','Seit Start','BMI','Fett',...has().map(k=>M[k][0]),''])+[...rows].reverse().map(e=>trow([dl(e.date),`<b>${f(e.weight,1)}</b>`,sg(e.weight-a.weight,1),f(e.bmi,1),f(e.fat)+' %',...has().map(k=>f(e.m[k],e.m[k]%1?1:0)),`<button data-e="${E(e.date)}" aria-label="Messung vom ${dl(e.date)} bearbeiten">Bearbeiten</button>`])).join('');
  $('table').querySelectorAll('button').forEach(b=>b.onclick=()=>openForm(b.dataset.e));
  compare();film();mini();mark();graphs();spy();
}

/* ---------- Formular ---------- */
$('ups').innerHTML=Object.entries(V).map(([k,n])=>`<label class="up"><svg class="ic" aria-hidden="true"><use href="#i-pic"/></svg><img class="ph" id="fI-${k}" alt="" hidden><span>${n}<small id="fQ-${k}"></small></span><input id="fP-${k}" type="file" accept="image/*" aria-label="Foto ${n}"></label>`).join('');
let previews=[];
function names(){
  previews.forEach(u=>URL.revokeObjectURL(u));previews=[];
  for(const k of Object.keys(V)){
    const x=$('fP-'+k).files[0],old=edit?.photos?.[k],i=$('fI-'+k);let u=old&&src(old);if(x)previews.push(u=URL.createObjectURL(x));
    // Manche Formate kann der Browser nicht zeigen. Dann bleibt das Symbol, und der Text sagt, dass ein Foto da ist.
    i.hidden=true;i.onload=()=>i.hidden=false;if(u)i.src=u;else i.removeAttribute('src');
    $('fQ-'+k).textContent=x?'Ausgewählt':old?'Ersetzen':'Hinzufügen'}
}
$('ups').onchange=names;
$('fM').innerHTML=MK.map(k=>`<label>${M[k][0]}<span><input id="fM-${k}" type="number" min="10" max="250" step="0.5" inputmode="decimal" placeholder="–">cm</span></label>`).join('');
// Der letzte Wert vor dem gewählten Tag: Vergleich beim Tippen und Ausgangspunkt für Plus und Minus.
const last=()=>D.filter(e=>e.date<($('fD').value||today())&&e.date!==edit?.date).at(-1);
function hint(){
  const p=last(),w=+$('fW').value;$('fW').placeholder=p?f(p.weight,1):'0,0';
  $('fH').textContent=!p?'Deine erste Messung':w>0?`${sg(w-p.weight,1)} kg seit dem ${dt(p.date)}`:`Zuletzt ${kg(p.weight)} kg am ${dt(p.date)}`;
}
$('fW').oninput=$('fD').onchange=hint;
for(const[id,d]of[['fLess',-.1],['fMore',.1]])$(id).onclick=()=>{const w=+$('fW').value||last()?.weight||80;$('fW').value=Math.min(350,Math.max(30,w+d)).toFixed(1);hint()};
const today=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
let up={};
function openForm(id){
  edit=raw.find(e=>e.date===id)||null;up={};armed=false;$('form').reset();names();$('fMsg').textContent='';$('dT').textContent=edit?'Messung bearbeiten':'Neue Messung';$('del').hidden=!edit;$('del').textContent='Messung löschen';
  $('fD').value=edit?.date||today();$('fW').value=edit?.weight??'';$('extra').open=[edit?.photos,edit?.m].some(o=>o&&Object.keys(o).length);$('fN').value=edit?.note||'';MK.forEach(k=>$('fM-'+k).value=edit?.m?.[k]??'');
  hint();$('dlg').showModal();$('fBody').scrollTop=0;$(edit?'dT':'fW').focus();
}
async function shrink(file){const b=await createImageBitmap(file),k=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return new Promise((y,n)=>c.toBlob(o=>o?y(o):n(Error('Bild')),'image/jpeg',.87))}
const files=()=>Object.keys(V).map(v=>[v,$('fP-'+v).files[0]]).filter(x=>x[1]);
const say=t=>$('fMsg').textContent=t;
$('form').onsubmit=async ev=>{
  ev.preventDefault();const was=edit,d=$('fD').value,w=+$('fW').value;
  if(d!==was?.date&&raw.some(e=>e.date===d))return say('Für dieses Datum gibt es schon eine Messung. Bearbeite sie im Protokoll.');
  $('save').disabled=true;say('Wird gespeichert …');
  try{
    const e=JSON.parse(JSON.stringify(was||{}));Object.assign(e,{date:d,weight:w,note:$('fN').value.trim()});e.photos=e.photos||{};e.m={};e.src=e.src||{};
    for(const k of MK){const v=+$('fM-'+k).value;if(v>0){e.m[k]=v;if(v!==was?.m?.[k])e.src[k]='tape'}else delete e.src[k]}
    for(const[v,x]of files()){
      // Beim zweiten Versuch dieselbe Kennung, damit kein Foto doppelt liegt.
      const u=up[v]?.file===x?up[v]:up[v]={file:x,id:crypto.randomUUID()};
      if(!u.done){say(`Foto ${V[v]} wird hochgeladen …`);await sendPhoto(u.id,await shrink(x).catch(()=>{throw{t:`Das Foto „${V[v]}“ lässt sich nicht lesen. Wähl ein anderes.`}}));u.done=true}
      e.photos[v]=u.id;if(v==='front')delete e.marks}
    await send('PUT','daten',{entry:e,was:was?.date??null});
    raw=raw.filter(x=>x.date!==was?.date&&x.date!==d).concat(e);$('dlg').close();render();
  }catch(x){say(x?.t||'Speichern hat nicht geklappt. Versuch es noch einmal.')}
  $('save').disabled=false;
};
$('del').onclick=async()=>{if(!armed){armed=true;$('del').textContent='Wirklich löschen?';return say('Die Messung und ihre Fotos werden endgültig entfernt.')}
  const day=edit.date;try{await send('DELETE','daten?tag='+day);raw=raw.filter(e=>e.date!==day);$('dlg').close();render()}catch(x){say(x?.t||'Löschen hat nicht geklappt. Versuch es noch einmal.')}};
$('cancel').onclick=()=>$('dlg').close();$('zClose').onclick=()=>$('zoom').close();$('add').onclick=()=>openForm();
$('prof').onsubmit=async e=>{e.preventDefault();const b=$('prof').querySelector('button'),auto=$('pN').checked,h=+$('pH').value,p={height:h,age:+$('pA').value,goal:auto?healthy(h):+$('pG').value,auto};b.disabled=true;let t='Gespeichert';try{await send('PATCH','daten',p);P=p;render()}catch(x){t='Nicht gespeichert';$('profText').textContent=x?.t||'Versuch es noch einmal.'}b.textContent=t;b.disabled=false;setTimeout(()=>b.textContent='Profil speichern',2000)};
$('pN').onchange=$('pH').oninput=()=>{const on=$('pN').checked;$('pG').disabled=on;if(on&&+$('pH').value>100)$('pG').value=healthy(+$('pH').value)};
// Das iPhone bewegt einen Regler nur am eigenen, hier unsichtbaren Griff. Deshalb folgt das ganze Foto dem Finger.
{const s=$('stage'),r=$('slide'),set=v=>{r.value=v;s.style.setProperty('--p',r.value+'%')};let d=null;
  const end=()=>{d=null;s.classList.remove('drag')};
  r.oninput=()=>set(r.value);
  s.onpointerdown=e=>{if(!e.isPrimary||e.button>0)return;d={x:e.clientX,v:+r.value};s.classList.add('drag');if(e.pointerType==='mouse')s.setPointerCapture(e.pointerId)};
  s.onpointermove=e=>{if(!d||!e.isPrimary)return;const x=e.clientX-d.x;if(Math.abs(x)>3)d.moved=true;if(d.moved)set(d.v+x/s.clientWidth*100)};
  s.onpointerup=e=>{if(!d||!e.isPrimary)return;if(!d.moved)set((e.clientX-s.getBoundingClientRect().left)/s.clientWidth*100);end()};
  s.onpointercancel=end}
$('selA').onchange=e=>{A=e.target.value;compare()};$('selB').onchange=e=>{B=e.target.value;compare()};$('selM').onchange=e=>{Mk=e.target.value;mark()};
const blur=on=>{document.body.classList.toggle('hide',on);$('blur').setAttribute('aria-pressed',on);$('blur').querySelector('span').textContent=on?'Fotos zeigen':'Fotos verbergen';try{localStorage.setItem('gewicht-fotos-verbergen',on?1:'')}catch{}};
$('blur').onclick=()=>blur(!document.body.classList.contains('hide'));try{if(localStorage.getItem('gewicht-fotos-verbergen'))blur(true)}catch{}
const links=[...$('nav').querySelectorAll('a')];
function spy(){
  let c=links[0];const end=innerHeight+scrollY>=document.documentElement.scrollHeight-4;
  for(const l of links)if(end||document.querySelector(l.hash).getBoundingClientRect().top<innerHeight*.4)c=l;
  for(const l of links)if(l===c)l.setAttribute('aria-current','true');else l.removeAttribute('aria-current');
  $('pill').style.left=c.offsetLeft+'px';$('pill').style.width=c.offsetWidth+'px';
}
addEventListener('scroll',spy,{passive:true});
/* Lichtbrechung am Glasrand. Nur Chromium kann SVG-Filter im Hintergrund, sonst bleibt es beim Weichzeichnen. */
const solid=matchMedia('(prefers-reduced-transparency:reduce),(prefers-contrast:more)').matches;
function lens(el,id,edge,pull,blur){
  if(solid||!navigator.userAgentData?.brands?.some(b=>b.brand==='Chromium'))return;
  const w=el.offsetWidth,h=el.offsetHeight;if(!w||!h||el.dataset.l===w+'x'+h)return;el.dataset.l=w+'x'+h;
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),o=g.createImageData(w,h),q=Math.min(w,h)/2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const X=x+.5-w/2,Y=y+.5-h/2,ax=Math.max(0,Math.abs(X)-(w/2-q))*Math.sign(X),ay=Math.max(0,Math.abs(Y)-(h/2-q))*Math.sign(Y),r=Math.hypot(ax,ay)||1,k=Math.max(0,Math.min(1,1-(q-r)/edge))**2,i=(y*w+x)*4;
    o.data[i]=128-ax/r*k*127;o.data[i+1]=128-ay/r*k*127;o.data[i+2]=128;o.data[i+3]=255}
  g.putImageData(o,0,0);document.getElementById(id)?.remove();
  $('defs').insertAdjacentHTML('beforeend',`<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${pull}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
  el.style.backdropFilter=`blur(${blur}px) url(#${id}) saturate(1.6)`;
}
const glass=()=>{lens($('knob'),'lensK',20,46,.6);lens($('nav'),'lensN',18,40,9);lens($('add'),'lensA',16,30,6)};
const ro=new ResizeObserver(()=>{graphs();if(ready){spy();glass()}});ro.observe($('nav'));ro.observe($('cW'));ro.observe($('tape'));ro.observe($('cF'));

/* ---------- Daten ---------- */
async function api(path,o={}){
  const r=await fetch(BASE+path,{...o,redirect:'manual',cache:'no-store'}).catch(()=>{throw{t:'Keine Verbindung. Prüf dein Internet und versuch es noch einmal.'}});
  if(r.type==='opaqueredirect')throw{out:true,t:'Du bist nicht mehr angemeldet. Melde dich neu an und versuch es noch einmal.'};
  const b=await r.json().catch(()=>null);if(!r.ok||!b)throw{t:b?.error||'Das hat nicht geklappt. Versuch es noch einmal.'};
  return b;
}
// Der Server lehnt ab, wenn inzwischen ein anderes Konto angemeldet ist.
const send=(method,path,data)=>api(path,{method,headers:{'x-person':person,'content-type':'application/json'},body:data&&JSON.stringify(data)});
const sendPhoto=(id,photo)=>api('fotos/'+id,{method:'PUT',headers:{'x-person':person,'content-type':'image/jpeg'},body:photo});
async function load(){
  const d=await api('daten');if(person&&person!==d.person)return location.reload();
  person=d.person;raw=d.entries;P=d.profile;ready=true;loaded=Date.now();render();
}
const start=()=>load().catch(x=>{
  if(x.out)return location.replace('/anmelden');
  $('state').innerHTML=`<h2>Gerade nicht erreichbar</h2><p style="margin:12px 0 20px">${E(x.t||'Die Messungen konnten nicht geladen werden.')}</p><button id="again">Noch einmal versuchen</button>`;
  $('again').onclick=()=>{$('state').textContent='Messungen werden geladen …';start()};
});
// Zurück in der App: Werte von einem anderen Gerät holen, aber nie während einer Eingabe.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&P&&Date.now()-loaded>6e4&&!document.querySelector('dialog[open]')&&!$('prof').contains(document.activeElement))load().catch(x=>{if(x.out)location.replace('/anmelden')})});
// Der Browser darf die Seite nach dem Abmelden nicht aus dem Speicher zeigen.
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});

/* ---------- Umzug aus dem alten Tracker ---------- */
$('old').onchange=async()=>{
  const file=$('old').files[0],tell=t=>$('oldMsg').textContent=t;if(!file)return;$('old').disabled=true;
  try{
    const d=await file.text().then(JSON.parse).catch(()=>null);
    if(d?.format!=='gewichts-tracker-1')throw{t:'Das ist keine Datei aus dem alten Gewichts-Tracker.'};
    const all=Object.entries(d.photos);let n=0;
    for(const[id,data]of all){tell(`Foto ${++n} von ${all.length} wird übernommen …`);await sendPhoto(id,Uint8Array.from(atob(data),c=>c.charCodeAt(0)))}
    n=0;for(const entry of d.entries){tell(`Messung ${++n} von ${d.entries.length} wird übernommen …`);await send('PUT','daten',{entry,was:null})}
    // Das Profil zuletzt: Bricht es vorher ab, lässt sich dieselbe Datei hier noch einmal laden.
    await send('PATCH','daten',d.profile);await load();
  }catch(x){tell(x?.t||'Das hat nicht geklappt. Lade die Datei noch einmal.')}
  $('old').value='';$('old').disabled=false;
};
start();
}
