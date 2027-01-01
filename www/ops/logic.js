/* Pure rules: time, billing, load, clashes. No page code here. */
(function(root){
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const day=s=>new Date(s+'T00:00');
const addDays=(s,n)=>{const d=day(s);d.setDate(d.getDate()+n);return iso(d)};
const DEFAULTS={
 property:'Taj Lands End',city:'Bandra, Mumbai',
 rates:{'62':{},'125':{}},
 planKw:16,maxKw:20,setupMins:120,packMins:60,installMins:20,hub:'Main Ballroom',
 usable:{'20/60':54,'20/40':36},
 factors:{Sound:{avg:.22,peak:.45,avgOut:.3,peakOut:.55},LED:{avg:.15,peak:.35,avgOut:.3,peakOut:.55},Lights:{avg:.45,peak:.7,avgOut:.55,peakOut:.8},SFX:{avg:.2,peak:.8,avgOut:.2,peakOut:.8},Others:{avg:.8,peak:1,avgOut:.8,peakOut:1}},
 venues:[['Main Ballroom','Indoor',5],['Ocean View','Indoor',5],['Salcette 1','Indoor',5],['Salcette 2','Indoor',5],['Salcette 3','Indoor',5],['Salcette 1 and 2','Indoor',5],['Konkan','Indoor',5],['Malabar','Indoor',5],['Seaside Lawns','Outdoor',10],['Poolside Upper Lawn','Outdoor',10],['Poolside Lower Lawn','Outdoor',10],['Alfresco','Outdoor',8],['Palm Garden','Outdoor',10]].map(([name,kind,house])=>({name,kind,house}))};
const CATALOG={
 Sound:[['Top speaker',1000],['Subwoofer',1500],['Delay speaker',1000],['Monitor wedge',400],['Mixing console',300],['Wireless mic rack',150],['DJ setup',500],['Band backline',1500]],
 LED:[['LED wall (sq ft)',65],['LED TV',250],['LED standee',250],['LED processor',150]],
 Lights:[['LED par',180],['Warm LED',160],['LED batten',150],['Sharpy / moving head',350],['LED blinder',400],['Profile light',575],['Parcan',500],['Metal light',400],['Series lights (string)',50],['Lighting console',200]],
 SFX:[['Fog / haze machine',1200],['Low fog machine',1500],['Cold pyro',700],['Confetti blower',500],['CO2 jet',100]],
 Others:[['AC unit',2000],['Coffee machine',2000],['Laptop / camera desk',200],['Fan',100],['Other equipment',500]]};
const CATS=Object.keys(CATALOG);
const LIVE=['lead','quoted','confirmed','done'];
function span(s,actual){let d=s.date,a=s.on,b=s.off;
 if(actual&&s.aOn&&s.aOff)return[new Date(s.aOn),new Date(s.aOff)];
 if(!d||!a||!b)return null;const x=new Date(d+'T'+a);let y=new Date(d+'T'+b);if(y<=x){y=new Date(addDays(d,1)+'T'+b)}return[x,y]}
const hours=(s,actual)=>{const t=span(s,actual);return t?(t[1]-t[0])/36e5:null};
const slab=h=>h<=8?1:h<=12?1.5:h<=16?2:h<=20?2.5:3;
const slabHrs={'1':8,'1.5':12,'2':16,'2.5':20,'3':24};
function shifts(s,actual){if(actual&&s.aOn&&s.aOff)return slab(hours(s,true));if(+s.shift)return +s.shift;const h=hours(s);return h==null?1:slab(h)}
const sysOf=(e,s)=>(e.systems||[]).find(x=>x.id===s.sys)||{load:'Power',rate:'62'};
function price(e,s,cfg){return cfg.rates[sysOf(e,s).rate]?.[String(shifts(s,e.billActual))]||0}
function totals(e,cfg){const sub=(e.slots||[]).reduce((a,s)=>a+price(e,s,cfg),0);const adj=Math.abs(+e.adj||0);return{sub,adj,total:Math.max(0,sub-adj)}}
const venueOf=(e,s)=>s?.venue||e.venue||'';
function order(a,b){return (a.date||'9')<(b.date||'9')?-1:(a.date||'9')>(b.date||'9')?1:(a.on||'')<(b.on||'')?-1:(a.on||'')>(b.on||'')?1:0}
/* quote rows: slots that share a day, label, venue and timing sit together */
function groups(e){const m=new Map();for(const s of [...(e.slots||[])].sort(order)){const k=[s.date,s.label,s.on,s.off,s.shift,venueOf(e,s),e.billActual?s.aOn+'|'+s.aOff:''].join('|');if(!m.has(k))m.set(k,[]);m.get(k).push(s)}return[...m.values()]}
function load(items,cfg,out){const r={rated:0,avg:0,peak:0,sound:false};for(const i of items){const kw=(+i.qty||0)*(+i.w||0)/1000,f=cfg.factors[i.cat]||cfg.factors.Others;r.rated+=kw;r.avg+=kw*(out?f.avgOut:f.avg);r.peak+=kw*(out?f.peakOut:f.peak);if(i.cat==='Sound'&&kw)r.sound=true}return r}
/* longest unbroken run a system has to cover, joining slots that touch */
function longest(e,sysId){const t=(e.slots||[]).filter(s=>s.sys===sysId).map(s=>span(s)).filter(Boolean).sort((a,b)=>a[0]-b[0]);let best=0,cur=null;for(const [a,b] of t){if(cur&&a-cur[1]<=18e5)cur[1]=Math.max(cur[1],b);else cur=[+a,+b];best=Math.max(best,(cur[1]-cur[0])/36e5)}return best}
/* moving a unit from the Ballroom: minutes, people needed, people that make it easier.
   A venue's own saved numbers win; otherwise its name decides. */
const MOVE=[[/seaside/i,30,3,3],[/pool/i,60,3,3],[/ocean|alfresco/i,30,2,2],[/palm/i,45,2,2],[/malabar|konkan|salcette/i,15,1,2,true]];
function moveInfo(name,cfg){if(name===cfg.hub)return{mins:0,people:1,best:2,ground:true};const v=(cfg.venues||[]).find(x=>x.name===name)||{},m=MOVE.find(x=>x[0].test(name))||[0,30,2,2];return{mins:v.mins??m[1],people:v.people??m[2],best:v.best??m[3],ground:v.ground??!!m[4]}}
function route(a,b,cfg){if(!a||!b||a===b)return null;const x=moveInfo(a,cfg),y=moveInfo(b,cfg);return{mins:x.ground&&y.ground?Math.max(x.mins,y.mins):x.mins+y.mins,people:Math.max(x.people,y.people),best:Math.max(x.best,y.best),via:a!==cfg.hub&&b!==cfg.hub&&!(x.ground&&y.ground)}}
const gapMs=(a,b,cfg)=>{const z=route(a,b,cfg);return z?(z.mins+cfg.installMins)*6e4:0};
/* every shift of units: before an event ("by") or straight after one ("at") */
function moves(all,cfg){const by={},raw=[],hub=cfg.hub;for(const x of all)if(x.s.unit&&x.t&&venueOf(x.e,x.s))(by[x.s.unit]=by[x.s.unit]||[]).push(x);
 for(const[unit,l]of Object.entries(by)){l.sort((a,b)=>a.t[0]-b.t[0]);let place=hub,ready=null,prev=null;
  for(const x of[...l,null]){const to=x&&venueOf(x.e,x.s);let af=prev?.s.after||'';if(prev&&x&&to===place&&x.s.date===prev.s.date)af='';
   if(prev&&place!==hub&&(af==='ballroom'||af==='now'&&!x)){const z=route(place,hub,cfg);raw.push({unit,from:place,to:hub,z,ready,need:null,at:true,back:true,e:null,src:prev.e});ready+=z.mins*6e4;place=hub}
   if(!x)break;
   if(to!==place)raw.push({unit,from:place,to,z:route(place,to,cfg),ready,need:+x.t[0],at:af==='now',back:false,e:x.e,src:prev?.e||null,day:x.s.date});
   place=to;ready=+x.t[1];prev=x}}
 const m=new Map();for(const x of raw){const k=[x.from,x.to,x.at,x.at?x.src.id+x.ready:x.e.id+x.day].join('|');if(!m.has(k))m.set(k,[]);m.get(k).push(x)}
 return[...m.values()].map(g=>{const a=g[0],n=g.length,mins=n*(a.z.mins+(a.back?0:cfg.installMins)),needs=g.map(x=>x.need).filter(Boolean),need=needs.length?Math.min(...needs):null,rd=g.map(x=>x.ready).filter(Boolean),ready=rd.length?Math.max(...rd):null;const start=a.at?ready:need-mins*6e4,end=start+mins*6e4,short=need?Math.max(0,Math.round(((ready||0)+mins*6e4-need)/6e4)):0;
  return{from:a.from,to:a.to,units:g.map(x=>x.unit),people:a.z.people,best:a.z.best,via:a.z.via,mins,each:a.z.mins,start,end,at:a.at,back:a.back,e:a.e,src:a.src,day:a.day,short:ready?short:0,date:iso(new Date(start))}}).sort((a,b)=>a.start-b.start)}
/* spread equipment over three phases by expected peak, sound kept together */
function phases(items,cfg,out){const p=[0,0,0],got=[{},{},{}],pk=i=>{const f=cfg.factors[i.cat]||cfg.factors.Others;return(+i.w||0)/1000*(out?f.peakOut:f.peak)};const add=(k,i,q)=>{p[k]+=q*pk(i);got[k][i.type]=(got[k][i.type]||0)+q};const low=()=>p.indexOf(Math.min(...p));
 const snd=items.filter(i=>i.cat==='Sound'),tot=snd.reduce((a,i)=>a+i.qty*pk(i),0),one=tot<=cfg.maxKw/3;if(one)for(const i of snd)add(2,i,i.qty);
 for(const i of items.filter(i=>/sq ft/.test(i.type))){const n=one&&tot?2:3;for(let k=0;k<n;k++)add(k,i,Math.round(i.qty/n))}
 const u=[];for(const i of items){if(/sq ft/.test(i.type)||one&&i.cat==='Sound')continue;for(let k=0;k<Math.min(300,Math.round(i.qty));k++)u.push(i)}u.sort((a,b)=>pk(b)-pk(a)).forEach(i=>add(low(),i,1));
 return p.map((kw,k)=>({name:'RYB'[k],kw,items:got[k],over:kw>cfg.maxKw/3}))}
const overlap=(a,b,gap=0)=>a[0]<+b[1]+gap&&b[0]<+a[1]+gap;
function allSlots(events){const o=[];for(const e of events){if(!LIVE.includes(e.status))continue;for(const s of e.slots||[])o.push({e,s,t:span(s)})}return o.sort((a,b)=>order(a.s,b.s))}
function unitOk(u,t,date){if(!u||u.status==='repair')return false;const d=date||(t&&iso(new Date(t[0])));return !(u.from&&d&&d<u.from)}
function clashes(all,cfg){const out=[];const by={};for(const x of all)if(x.s.unit)(by[x.s.unit]=by[x.s.unit]||[]).push(x);
 for(const [u,l] of Object.entries(by)){const q=l.filter(x=>x.t);for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){const a=q[i],b=q[j];const same=venueOf(a.e,a.s)===venueOf(b.e,b.s);if(overlap(a.t,b.t))out.push({kind:'clash',unit:u,a,b});else if(!same&&overlap(a.t,b.t,gapMs(venueOf(a.e,a.s),venueOf(b.e,b.s),cfg)))out.push({kind:'tight',unit:u,a,b})}}
 return out}
/* most systems running at the same moment on one date */
function demand(all,date){const lo=+day(date),hi=+day(addDays(date,1));const ev=[];let tbc=0;for(const x of all){if(x.t){const a=Math.max(lo,x.t[0]),b=Math.min(hi,x.t[1]);if(a<b)ev.push([a,1],[b,-1])}else if(x.s.date===date)tbc++}ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let c=0,m=0;for(const[,d]of ev){c+=d;m=Math.max(m,c)}return Math.max(m,tbc)}
const onDate=(x,date)=>x.t?(x.t[0]<day(addDays(date,1))&&x.t[1]>day(date)):x.s.date===date;
/* fill empty unit fields: free, available, then best fit */
function suggest(e,events,units,cfg){const others=allSlots(events.filter(x=>x.id!==e.id));const mine=(e.slots||[]).map(s=>({...s}));let left=0;
 for(const s of [...mine].sort(order)){if(s.unit)continue;const t=span(s);const win=t||[day(s.date||'2000-01-01'),day(addDays(s.date||'2000-01-01',1))];const busy=new Set();
  for(const x of others)if(x.s.unit){const w=x.t||[day(x.s.date),day(addDays(x.s.date,1))];if(overlap(win,w,gapMs(venueOf(x.e,x.s),venueOf(e,s),cfg)))busy.add(x.s.unit)}
  for(const m of mine)if(m.unit&&m.id!==s.id){const w=span(m)||[day(m.date),day(addDays(m.date,1))];if(overlap(win,w))busy.add(m.unit)}
  const sys=sysOf(e,s),sound=/^sound/i.test(sys.load);
  const free=units.filter(u=>unitOk(u,t,s.date)&&!busy.has(u.id)).map(u=>{let k=0;if(mine.some(m=>m.sys===s.sys&&m.unit===u.id))k+=10;if(u.home&&u.home===venueOf(e,s))k+=4;if((u.type==='20/40')===sound)k+=2;return{u,k}}).sort((a,b)=>b.k-a.k||(a.u.name<b.u.name?-1:1));
  if(free.length)s.unit=free[0].u.id;else left++}
 return{slots:mine,left}}
function crewCalls(events){const o=[];for(const e of events){if(!LIVE.includes(e.status))continue;for(const c of e.crew||[])o.push({e,c,t:span({date:c.date,on:c.start,off:c.end})})}return o.sort((a,b)=>order({date:a.c.date,on:a.c.start},{date:b.c.date,on:b.c.start}))}
function crewClashes(calls){const o=[];for(let i=0;i<calls.length;i++)for(let j=i+1;j<calls.length;j++){const a=calls[i],b=calls[j];if(!a.t||!b.t||!overlap(a.t,b.t))continue;for(const p of a.c.people||[])if((b.c.people||[]).includes(p))o.push({p,a,b})}return o}
function lastPlace(all,x){let best=null;for(const y of all)if(y!==x&&y.s.unit===x.s.unit&&y.t&&x.t&&y.t[1]<=x.t[0]&&(!best||y.t[1]>best.t[1]))best=y;return best&&venueOf(best.e,best.s)}
root.L={moveInfo,route,moves,phases,pad,iso,day,addDays,DEFAULTS,CATALOG,CATS,LIVE,span,hours,slab,slabHrs,shifts,sysOf,price,totals,venueOf,order,groups,load,longest,overlap,allSlots,unitOk,clashes,demand,onDate,suggest,crewCalls,crewClashes,lastPlace};
})(typeof window==='undefined'?globalThis:window);
