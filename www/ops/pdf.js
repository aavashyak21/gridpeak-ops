/* Draws the quotation, or a work order when q.work is set. q comes from qdata() or workData() in app.js. */
async function makeQuotePdf(q,c,inr){
 const doc=new jspdf.jsPDF({unit:'mm',format:'a4'});for(const[k,s]of[['R','normal'],['B','bold']]){doc.addFileToVFS(k+'.ttf',PDF_FONTS[k]);doc.addFont(k+'.ttf','Inter',s)}
 const X=15,W=180;let y=14;const pt=.3528;
 const font=(z,b,col=20)=>{doc.setFont('Inter',b?'bold':'normal');doc.setFontSize(z);doc.setTextColor(col)};
 const img=await(await fetch('logo.png')).blob();const url=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(img)});
 font(11.5,1);doc.text(c.property.toUpperCase(),72,y+8,{align:'center'});font(8,0,70);doc.text(c.city,72,y+12.5,{align:'center'});doc.setDrawColor(187);doc.line(98,y,98,y+17);doc.addImage(url,'PNG',106,y,58,16.8,undefined,'FAST');
 y+=21;doc.setDrawColor(20);doc.setLineWidth(.4);doc.line(X,y,X+W,y);y+=9;font(15,1);doc.text(q.work?'WORK ORDER':'BATTERY POWER QUOTATION',105,y,{align:'center'});y+=6;
 font(9,1);const a=doc.getTextWidth(q.title);font(9,0);const sl=doc.splitTextToSize(q.title+q.sub,W);if(sl.length===1){const b=doc.getTextWidth(q.sub),s=105-(a+b)/2;font(9,1);doc.text(q.title,s,y);font(9,0);doc.text(q.sub,s+a,y)}else{doc.text(sl,105,y,{align:'center'});y+=(sl.length-1)*4}y+=8;
 const room=h=>{if(y+h>284){doc.addPage();y=16}};
 const head=t=>{room(16);font(9.5,1);doc.text(t,X,y);y+=2.5};
 /* cell: array of {t,b} lines */
 function row(cells,ws,{fill,right=[],circ}={}){const z=9,lh=4.3;const w=cells.map((l,i)=>l.flatMap(o=>{font(z,o.b);return doc.splitTextToSize(o.t,ws[i]-5).map(t=>({t,b:o.b}))}));const h=Math.max(...w.map(l=>l.length))*lh+(circ?6:3.6);room(h);let x=X;doc.setLineWidth(.2);doc.setDrawColor(187);w.forEach((l,i)=>{if(fill){doc.setFillColor(...fill);doc.rect(x,y,ws[i],h,'FD')}else doc.rect(x,y,ws[i],h);const top=y+(h-l.length*lh)/2+3.2;l.forEach((o,j)=>{font(z,o.b);const r=right.includes(i);doc.text(o.t,r?x+ws[i]-(circ?6:2.5):x+2.5,top+j*lh,r?{align:'right'}:undefined);if(circ&&r){const tw=doc.getTextWidth(o.t);doc.setDrawColor(192,57,43);doc.setLineWidth(.6);doc.ellipse(x+ws[i]-6-tw/2,top-1.1,tw/2+4,4);doc.setLineWidth(.2);doc.setDrawColor(187)}});x+=ws[i]});y+=h}
 const L1=t=>[{t}],B1=t=>[{t,b:1}],G=[238,238,238],M=[227,241,236];
 if(q.work){for(const[i,d]of q.work.entries()){const wd=[34,146],top=()=>{head(d.date.toUpperCase());row([B1('Time'),B1('What to do')],wd,{fill:G})};room(40);top();for(const k of d.rows)row([[{t:k.time,b:1},...(k.time2?[{t:k.time2}]:[])],[{t:k.head,b:1},...k.lines.map(t=>({t}))]],wd,k.power?{fill:M}:{});y+=8}
  const list=(h,l)=>{room(10+l.length*5);head(h);y+=2.5;for(const t of l){font(9,0);for(const z of doc.splitTextToSize(t,W)){room(5);doc.text(z,X,y);y+=4.6}}y+=6};
  list('KEY CHECKS',q.checks.map(t=>'[  ]  '+t));if(q.notes.length)list('NOTES',q.notes);
  const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);font(8,0,110);doc.text(`${q.title} work order`,X,291);doc.text(`Page ${i} of ${n}`,X+W,291,{align:'right'})}return doc.output('blob')}
 head('1. EVENT DETAILS');let ws=[62,56,62];row([B1('Day'),B1('Timing'),B1('Battery systems')],ws,{fill:G});q.days.forEach(d=>row([[{t:d.label,b:1},{t:d.date},...(q.multi?[{t:d.venue}]:[])],[{t:d.time},{t:d.dur}],d.sys.map(t=>({t}))],ws));
 if(!q.multi){y+=4.5;font(8,0,70);doc.text(`Venue: ${q.venue||'to be confirmed'}, ${c.property}, ${c.city.split(',')[0]}.`,X,y)}y+=9;
 head('2. PRICE');ws=[140,40];const r={right:[1]};row([B1('Item'),B1('Amount')],ws,{fill:G,...r});q.price.forEach(p=>row([[{t:p.head,b:1},...p.lines.map(t=>({t}))],L1(p.amt)],ws,r));
 if(q.adj){row([B1('Subtotal'),L1(q.sub2)],ws,r);row([L1(q.adjL),L1(q.adj)],ws,r)}row([B1('Total to be quoted, exclusive of GST'),B1(q.total)],ws,{fill:M,circ:true,...r});
 y+=4.5;font(8,0,70);const f=doc.splitTextToSize(q.fine,W);room(f.length*3.8);doc.text(f,X,y);y+=f.length*3.8+6;
 if(q.slabs){const n=q.slabs.cols.length;room(48);head('3. SHIFT SLABS (PER BATTERY SYSTEM, PER DAY)');ws=[60,40,...q.slabs.cols.map(()=>80/n)];const rr={right:q.slabs.cols.map((_,i)=>i+2)};row([B1('Running hours'),B1('Slab'),...q.slabs.cols.map(k=>B1(n>1?k.n:'Rate'))],ws,{fill:G,...rr});q.slabs.rows.forEach(k=>row([L1(k[0]),L1(k[1]),...q.slabs.cols.map(z=>L1(inr(c.rates[z.r][k[2]])))],ws,rr))}
 return doc.output('blob')}
