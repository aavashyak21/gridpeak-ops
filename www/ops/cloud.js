/* Login, saving and the assistant, on GridPeak's own Supabase project. */
(()=>{
const C=window.GP_CONFIG||{},view=document.getElementById('view'),$=s=>document.querySelector(s);
const esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
if(!/^https?:/.test(C.url||'')||/YOUR-/.test(C.url+C.key)){view.innerHTML='<div class="login card"><h1>Almost there</h1><p>Add your Supabase address and publishable key to config.js, then upload the site again.</p></div>';return}
const sb=supabase.createClient(C.url,C.key);
const fail=(code,message='')=>Object.assign(new Error(message),{code});
async function rpc(n,a){const{data,error}=await sb.rpc(n,a);if(error){const m=error.message||'';throw fail(/not_allowed|not_found|bad_data|last_owner|check constraint/.test(m)||error.code==='42501'?(m.match(/not_allowed|last_owner/)?.[0]||'invalid_argument'):/jwt/i.test(m)?'session_expired':'unavailable',m)}return data}
async function call(fn,body,signal){const{data:{session}}=await sb.auth.getSession();if(!session)throw fail('session_expired');let r;try{r=await fetch(C.url+'/functions/v1/'+fn,{method:'POST',signal,headers:{Authorization:'Bearer '+session.access_token,apikey:C.key,'Content-Type':'application/json'},body:JSON.stringify(body)})}catch(e){throw e?.name==='AbortError'?fail('cancelled'):fail('failed','No connection')}
 const j=await r.json().catch(()=>({}));if(!r.ok)throw fail(j.error||'failed',j.message||'');return j}

/* ---- login ---- */
const mail=v=>{v=v.trim().toLowerCase();if(v.includes('@'))return v;return'm'+v.replace(/\D/g,'').replace(/^(0|91)(?=\d{10}$)/,'')+'@login.gridpeak.in'};
function form(html,go){view.innerHTML=`<form class="login card">${html}<p class="res b" id="lerr" role="alert" hidden></p></form>`;const f=view.querySelector('form'),b=f.querySelector('button');f.onsubmit=async e=>{e.preventDefault();const t=b.textContent;b.disabled=true;b.textContent='One moment…';$('#lerr').hidden=true;try{await go(Object.fromEntries(new FormData(f)))}catch(x){const p=$('#lerr');if(p){p.hidden=false;p.textContent=x.say||'No connection. Check your internet and try again.';b.disabled=false;b.textContent=t}}};f.querySelector('input').focus()}
const say=t=>Object.assign(new Error(t),{say:t});
function signIn(note=''){document.body.className='out';form(`<h1>Sign in</h1><p class="mut">${esc(note||'GridPeak team only')}</p><label class="fl">Email or mobile number<input name="u" autocomplete="username" autocapitalize="off" spellcheck="false" required></label><label class="fl">Password<input name="p" type="password" autocomplete="current-password" required></label><button class="btn g w">Sign in</button><p class="hint">Forgot it? Ask the owner for a new password.</p>`,async d=>{const{error}=await sb.auth.signInWithPassword({email:mail(d.u),password:d.p.trim()});if(error)throw say(error.status===429?'Too many tries. Wait a few minutes.':error.status>=400&&error.status<500?'That login or password is not right.':'No connection. Check your internet and try again.');await start()})}
function setOwn(){document.body.className='out';form(`<h1>Set your own password</h1><p class="mut">You only do this once. Use 10 letters or more.</p><label class="fl">New password<input name="a" type="password" minlength="10" autocomplete="new-password" required></label><label class="fl">Type it again<input name="b" type="password" minlength="10" autocomplete="new-password" required></label><button class="btn g w">Save and open</button>`,async d=>{if(d.a!==d.b)throw say('The two passwords do not match.');await newPassword(d.a).catch(e=>{throw say(e.message||'That did not go through. Try again.')});await start()})}
async function newPassword(p){const{error}=await sb.auth.updateUser({password:p});if(error)throw fail('failed',/different/i.test(error.message)?'Use a password you have not used here before.':error.message);await rpc('password_changed')}

/* ---- data: each list is fetched whole, and again whenever someone changes it ---- */
const subs=[],cache={};let writes=0,gen=0;
const snapDoc=d=>({id:d.id,exists:true,data:()=>d.data}),pull={};
async function refresh(c){if(pull[c]){pull[c]=2;return}pull[c]=1;try{let w;do{pull[c]=1;w=gen;cache[c]=await rpc('read_docs',{c})}while(writes||w!==gen||pull[c]===2?(await new Promise(z=>setTimeout(z,150)),true):false);for(const s of subs)if(s.c===c)s.f()}catch(e){if(e.code==='not_allowed'||e.code==='session_expired'){location.reload();return}if(!cache[c])for(const s of subs)if(s.c===c)s.e?.(e)}finally{pull[c]=0}}
const write=async f=>{writes++;gen++;try{return await f()}finally{writes--;gen++}};
const mine=()=>({async get(){return{docs:(await rpc('my_docs_read')).map(snapDoc)}},onSnapshot(f,e){this.get().then(f,e)},doc:id=>({set:d=>rpc('my_docs_write',{i:id,d}),delete:()=>rpc('my_docs_write',{i:id,d:null})})});
const db={collection(c){if(c.startsWith('data/users/'))return mine();return{doc:id=>db.doc(c+'/'+id),onSnapshot(f,e){subs.push({c,e,f:()=>f({docs:cache[c].map(snapDoc),metadata:{fromCache:false}})});refresh(c)}}},
 doc(p){const[c,i]=p.split('/');return{set:d=>write(()=>rpc('set_doc',{c,i,d})),update:f=>write(()=>rpc('merge_doc',{c,i,f})),delete:()=>write(()=>rpc('delete_doc',{c,i})),onSnapshot(f,e){subs.push({c,e,f:()=>{const d=cache[c].find(x=>x.id===i);f(d?snapDoc(d):{exists:false,data:()=>undefined})}});refresh(c)}}},
 power:(i,slot_ids,field,at)=>write(()=>rpc('mark_power',{i,slot_ids,field,at}))};
const ALL=['events','units','people','config'];const seen={};
async function check(){if(document.hidden)return;const{data}=await sb.from('changes').select('coll,n');for(const x of data||[])if(seen[x.coll]!==x.n){const first=seen[x.coll]===undefined;seen[x.coll]=x.n;if(!first)refresh(x.coll)}}
function live(){check();sb.channel('ops').on('postgres_changes',{event:'UPDATE',schema:'public',table:'changes'},p=>{const x=p.new;if(ALL.includes(x?.coll)&&seen[x.coll]!==x.n){seen[x.coll]=x.n;refresh(x.coll)}}).subscribe();setInterval(check,20000);document.addEventListener('visibilitychange',check);addEventListener('online',check)}

/* ---- assistant: same calls as before, answered by your own server function ---- */
const b64=b=>new Promise((y,n)=>{const r=new FileReader();r.onload=()=>y(String(r.result).split(',')[1]);r.onerror=n;r.readAsDataURL(b)});
async function sample(input,o={}){const msgs=(typeof input==='string'?[{role:'user',content:input}]:input).map(m=>({...m}));const ph=[o.images||[]].flat();
 if(ph.length){const l=msgs[msgs.length-1];l.content=[...await Promise.all(ph.map(async b=>({type:'image',source:{type:'base64',media_type:b.type||'image/jpeg',data:await b64(b)}}))),{type:'text',text:l.content}]}
 const tools=(o.tools||[]).map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema}));
 for(let i=0;i<7;i++){const r=await call('ask',{messages:msgs,tier:o.modelTier||'default',...(tools.length?{tools}:{})},o.signal);const text=(r.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('');
  if(r.stop_reason==='refusal')throw fail('refused');if(r.stop_reason!=='tool_use'){o.onText?.({text,delta:text});return{text,truncated:r.stop_reason==='max_tokens'}}
  msgs.push({role:'assistant',content:r.content});const res=[];for(const u of r.content.filter(x=>x.type==='tool_use')){let c,bad=false;try{const t=o.tools.find(t=>t.name===u.name);if(!t)throw Error('No such tool');c=JSON.stringify(await t.execute(u.input))}catch(e){bad=true;c=String(e?.message||e)}res.push({type:'tool_result',tool_use_id:u.id,content:c,...(bad?{is_error:true}:{})})}msgs.push({role:'user',content:res})}
 throw fail('failed','It took too many steps')}
sample.json=async(i,o)=>{const{text}=await sample(i,o),a=text.indexOf('{'),z=text.lastIndexOf('}');try{return JSON.parse(text.slice(a,z+1))}catch{throw fail('invalid_json')}};
sample.limits=async()=>({tools:{maxCount:4},images:{maxCount:4,mediaTypes:['image/png','image/jpeg','image/webp']}});

/* ---- open the app ---- */
const script=s=>new Promise((y,n)=>{const e=document.createElement('script');e.src=s;e.onload=y;e.onerror=n;document.body.append(e)});
let on=false;
async function start(){let me;try{me=await rpc('my_profile')}catch(e){if(e.code==='session_expired'){await sb.auth.signOut({scope:'local'});return signIn('Please sign in again')}throw e}
 if(!me){await sb.auth.signOut({scope:'local'});return signIn('That login has no access any more. Ask the owner.')}
 if(me.must_change)return setOwn();if(on)return;on=true;
 window.GP={id:me.user_id,name:me.name,role:me.role,newPassword,team:()=>rpc('list_team'),setRole:(u,r)=>rpc('set_role',{u,r}),addPerson:(name,login,role)=>call('team',{action:'add',name,login,role}),resetPerson:user_id=>call('team',{action:'reset',user_id}),removePerson:user_id=>call('team',{action:'remove',user_id}),
  async signOut(){try{localStorage.removeItem('gp-chat-'+me.user_id)}catch{}await sb.auth.signOut({scope:'local'});location.hash='';location.reload()}};
 window.claude={use:async n=>({db,sample,user:{id:async()=>me.user_id,can:async()=>true},downloads:{async save({filename,data}){const u=URL.createObjectURL(data),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}}}[n]||null)};
 document.body.className='role-'+me.role;view.innerHTML='<p class="empty">Loading the plan…</p>';await script('logic.js');await script('app.js');live()}
(async()=>{const{data:{session}}=await sb.auth.getSession();if(!session)return signIn();view.innerHTML='<p class="empty">Loading the plan…</p>';try{await start()}catch{view.innerHTML='<div class="empty"><p>No connection. Check your internet.</p><button class="btn" id="again">Try again</button></div>';$('#again').onclick=()=>location.reload()}})();
})();
