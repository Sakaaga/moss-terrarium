'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const h=(t,a={},...k)=>{const e=document.createElement(t);for(const[n,v]of Object.entries(a))n in e?e[n]=v:e.setAttribute(n,v);e.append(...k);return e};
const G=96,CV=640,TS=192,PT=512,SPAN={s:8,m:12,l:16};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const hash=(x,y)=>(((x*73856093)^(y*19349663))>>>0)%1000/1000;
const rng=seed=>{let a=0;for(const c of String(seed))a=(a*31+c.charCodeAt(0))|0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const uid=()=>Math.random().toString(36).slice(2,10);
const b64=a=>{let s='';for(let i=0;i<a.length;i+=4096)s+=String.fromCharCode.apply(null,a.subarray(i,i+4096));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const inside=(shape,x,y)=>shape==='square'||Math.hypot(x+.5-G/2,y+.5-G/2)<=G/2-.5;

/* ---- 素材定義（追加しやすいよう配列で管理） ---- */
const CATS=[['moss','苔'],['stone','石'],['wood','流木'],['plant','植物'],['soil','砂・土']];
const MATS=[
 {id:1,cat:'moss',name:'ふわ苔',col:[74,128,58],h:.16},
 {id:2,cat:'moss',name:'ハイゴケ',col:[108,158,72],h:.12},
 {id:3,cat:'moss',name:'スナゴケ',col:[140,176,96],h:.09},
 {id:4,cat:'soil',name:'白い砂',col:[222,212,186],h:.04},
 {id:5,cat:'soil',name:'黒土',col:[74,58,48],h:.07},
 {id:6,cat:'soil',name:'赤玉土',col:[170,112,74],h:.06}];
const OBJS=[
 {id:'st1',cat:'stone',name:'丸い石',r:.9,col:'#9a9a94'},
 {id:'st2',cat:'stone',name:'黒い石',r:.7,col:'#4f5357'},
 {id:'st3',cat:'stone',name:'小石',r:.45,col:'#b9a98c'},
 {id:'wd1',cat:'wood',name:'まっすぐな流木',r:1.5,col:'#7a6350'},
 {id:'wd2',cat:'wood',name:'曲がった流木',r:1.2,col:'#8a7058'},
 {id:'pl1',cat:'plant',name:'シダ',r:.8,col:'#3f7a3a'},
 {id:'pl2',cat:'plant',name:'小さな木',r:.7,col:'#5b8a3c'},
 {id:'pl3',cat:'plant',name:'草',r:.55,col:'#7aa04a'}];
const OB=Object.fromEntries(OBJS.map(o=>[o.id,o]));

/* ---- 保存（ブラウザ内） ---- */
const store={
 idx(){try{return JSON.parse(localStorage.getItem('mt:idx')||'[]')}catch{return[]}},
 load(id){try{const d=JSON.parse(localStorage.getItem('mt:p:'+id));d.grid=unb64(d.g);delete d.g;return d}catch{return null}},
 put(p){const{grid,thumb,...rest}=p;localStorage.setItem('mt:p:'+p.id,JSON.stringify({...rest,g:b64(grid)}));
  const ix=this.idx().filter(m=>m.id!==p.id);ix.push({id:p.id,name:p.name,t:p.t,thumb});localStorage.setItem('mt:idx',JSON.stringify(ix))},
 del(id){localStorage.removeItem('mt:p:'+id);localStorage.setItem('mt:idx',JSON.stringify(this.idx().filter(m=>m.id!==id)))}
};
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,9000)}

/* ---- Tsukutta連携（ログイン・クラウド保存） ---- */
let cloudUser=null,cs='',cloudT=null,cidx=null,ls='saved';
const T=()=>window.Tsukutta;
const KI='terrariumindex',KP='terrarium'; // Tsukutta storageのキーは英数字のみにする（'/'は不正と判定された）
const isNF=e=>e&&(e.code==='not_found'||/not_found/.test(String(e.message||e)));
const rle=a=>{const o=[];for(let i=0;i<a.length;){let j=i;while(j<a.length&&a[j]===a[i]&&j-i<255)j++;o.push(a[i],j-i);i=j}return Uint8Array.from(o)};
const unrle=b=>{const o=new Uint8Array(G*G);let k=0;for(let i=0;i+1<b.length;i+=2)for(let c=0;c<b[i+1]&&k<o.length;c++)o[k++]=b[i];return o};
const ser=p=>{const{grid,thumb,...rest}=p;return JSON.stringify({...rest,r:b64(rle(grid))})};
function thumbOf(p){const keep=P;P=p;try{draw2D();return thumb()}finally{P=keep;if(P)draw2D()}}
function showStatus(){const e=$('#status');e.className=ls==='error'||cs==='同期エラー'?'err':'';
 e.textContent={saving:'保存中…',saved:'保存済み',error:'保存エラー（もう一度「保存」を押してください）'}[ls]+(cloudUser&&cs?`／${cs}`:'')}
function setStatus(s){ls=s;showStatus()}
function cloudErr(e){console.warn(e);toast((e&&e.code==='quota_exceeded'?'クラウドの保存容量または利用回数の上限に達しました。':'クラウドに保存できませんでした。ブラウザ内には保存されています。')+`（${e&&e.code||'unknown'}: ${e&&e.message||''}）`)}
async function getJSON(key){try{return JSON.parse(await T().storage.get(key))}catch(e){if(isNF(e))return null;throw e}}
async function cloudIdx(){return cidx||(cidx=(await getJSON(KI))||[])}
const upsert=(ix,p)=>{const m=ix.find(x=>x.id===p.id);m?(m.name=p.name,m.t=p.t):ix.push({id:p.id,name:p.name,t:p.t})};
async function cloudPush(p){if(!cloudUser||!T())return;cs='同期中';showStatus();
 try{const ix=await cloudIdx();await T().storage.set(KP+p.id,ser(p));upsert(ix,p);await T().storage.set(KI,JSON.stringify(ix));cs='同期済み'}
 catch(e){cs='同期エラー';cloudErr(e)}showStatus()}
async function cloudDel(id){if(!cloudUser||!T())return;
 try{cidx=(await cloudIdx()).filter(m=>m.id!==id);try{await T().storage.remove(KP+id)}catch(e){if(!isNF(e))throw e}await T().storage.set(KI,JSON.stringify(cidx))}catch(e){cloudErr(e)}}
function scheduleCloud(){if(!cloudUser)return;cs='同期待ち';showStatus();clearTimeout(cloudT);cloudT=setTimeout(flushCloud,10000)}
function flushCloud(){clearTimeout(cloudT);if(cloudUser&&P&&cs==='同期待ち')return cloudPush(P)}
async function syncCloud(){if(!cloudUser||!T())return;cs='同期中';showStatus();
 try{cidx=(await getJSON(KI))||[];const loc=store.idx(),ids=new Set([...loc.map(m=>m.id),...cidx.map(m=>m.id)]);let up=false;
  for(const id of ids){const l=loc.find(m=>m.id===id),c=cidx.find(m=>m.id===id);
   if(c&&(!l||c.t>l.t)){if(P&&P.id===id)continue;const raw=await getJSON(KP+id);if(raw&&(raw.r||raw.g)){raw.grid=raw.r?unrle(unb64(raw.r)):unb64(raw.g);delete raw.g;delete raw.r;raw.thumb=thumbOf(raw);store.put(raw)}}
   else if(l&&(!c||l.t>c.t)){const p=store.load(id);if(p){p.thumb=l.thumb;await T().storage.set(KP+id,ser(p));upsert(cidx,p);up=true}}}
  if(up)await T().storage.set(KI,JSON.stringify(cidx));cs='同期済み';if(!$('#home').hidden)renderHome()}
 catch(e){cs='同期エラー';cloudErr(e)}showStatus()}

/* ---- お知らせ（自前：notices.json＋端末ごとの既読管理。Tsukuttaのお知らせは月3件の制限があるため使わない） ---- */
let notices=[];
const readIds=()=>{try{return JSON.parse(localStorage.getItem('mt:read')||'[]')}catch{return[]}};
const unread=()=>notices.filter(n=>!readIds().includes(n.id));
function badge(){const n=unread().length,b=$('#nBadge');b.textContent=n;b.hidden=!n}
function markRead(){try{localStorage.setItem('mt:read',JSON.stringify([...new Set([...readIds(),...notices.map(n=>n.id)])]))}catch{}badge()}
function showNotices(onlyNew){const list=onlyNew?unread():notices;$('#nTitle').textContent=onlyNew?'新しいお知らせ':'お知らせ';
 $('#nBody').replaceChildren(...(list.length?list.map(n=>h('article',{className:'nt'},h('h3',{textContent:n.title}),h('small',{textContent:n.date}),h('p',{textContent:n.body}))):[h('p',{textContent:'お知らせはありません'})]));$('#notice').showModal()}
async function loadNotices(){try{const r=await fetch('notices.json',{cache:'no-cache'});notices=(await r.json()).sort((a,b)=>b.date.localeCompare(a.date))}catch{notices=[]}
 badge();if(unread().length)showNotices(true)}

/* ---- 状態 ---- */
let P=null,sel=null,view='2d',tool={k:'brush',mat:1},bs=5,mode='simple',dirty3=true;
const SP=()=>SPAN[P.size],selObj=()=>P.objs.find(o=>o.id===sel);
const H={u:[],r:[]};let pre=null,committed=true;
const snap=()=>JSON.stringify({g:b64(P.grid),o:P.objs});
const begin=()=>{pre=snap();committed=false};
const commit=()=>{if(!committed&&pre){H.u.push(pre);if(H.u.length>60)H.u.shift();H.r=[];committed=true}};
const act=fn=>{begin();commit();fn();changed()};
function restore(s){const d=JSON.parse(s);P.grid=unb64(d.g);P.objs=d.o;if(!selObj())sel=null;changed()}
function undo(){if(!H.u.length)return;H.r.push(snap());restore(H.u.pop())}
function redo(){if(!H.r.length)return;H.u.push(snap());restore(H.r.pop())}
function changed(){draw2D();dirty3=true;scheduleSave();updUI()}

/* ---- 作品の作成・保存 ---- */
function newProject(shape,size,base){const grid=new Uint8Array(G*G);
 if(base)for(let i=0;i<G*G;i++)if(inside(shape,i%G,(i/G)|0))grid[i]=5;
 return{id:uid(),name:'名称未設定',shape,size,grid,objs:[],t:Date.now()}}
let st=null;
function scheduleSave(){setStatus('saving');clearTimeout(st);st=setTimeout(()=>save(false),700)}
function thumb(){const c=h('canvas',{width:160,height:160});c.getContext('2d').drawImage(c2,0,0,160,160);return c.toDataURL('image/jpeg',.7)}
function save(manual){clearTimeout(st);if(!P)return;
 try{P.t=Date.now();P.thumb=thumb();store.put(P);setStatus('saved');if(manual)toast('保存しました');if(cloudUser){manual?(cs='同期待ち',flushCloud()):scheduleCloud()}}
 catch(e){setStatus('error');toast('保存できませんでした。ブラウザの保存容量が足りない可能性があります。不要な作品を削除してください。')}}

/* ---- ホーム ---- */
function renderHome(){const box=$('#cards');box.replaceChildren();const ix=store.idx().sort((a,b)=>b.t-a.t);
 if(!ix.length){box.append(h('p',{className:'empty',textContent:'まだ作品がありません。「新しく作る」から始めましょう。'}));return}
 for(const m of ix){
  const open=()=>{const p=store.load(m.id);p?openEditor(p):toast('作品を読み込めませんでした')};
  box.append(h('article',{className:'card'},
   h('button',{className:'open',onclick:open},h('img',{alt:'',src:m.thumb||''}),h('b',{textContent:m.name}),h('small',{textContent:new Date(m.t).toLocaleString('ja-JP',{dateStyle:'medium',timeStyle:'short'})})),
   h('div',{className:'acts'},
    h('button',{textContent:'名前変更',onclick:()=>{const n=prompt('作品名',m.name);if(n&&n.trim()){const p=store.load(m.id);p.name=n.trim().slice(0,40);p.t=Date.now();p.thumb=m.thumb;try{store.put(p);cloudPush(p)}catch{toast('保存できませんでした')}renderHome()}}}),
    h('button',{textContent:'複製',onclick:()=>{const p=store.load(m.id);if(!p)return;p.id=uid();p.name=m.name+' のコピー';p.t=Date.now();p.thumb=m.thumb;try{store.put(p);cloudPush(p)}catch{toast('保存容量が足りず複製できませんでした')}renderHome()}}),
    h('button',{textContent:'削除',onclick:()=>{if(confirm(`「${m.name}」を削除しますか？元に戻せません。`)){store.del(m.id);cloudDel(m.id);renderHome()}}}))))}}
const wz={n:0};
function wiz(n){wz.n=n;const opt=(t,s,fn)=>h('button',{className:'opt',onclick:fn},h('b',{textContent:t}),h('small',{textContent:s}));
 $('#wizTitle').textContent=`${n+1}/3 ${['容器を選ぶ','大きさを選ぶ','最初の状態を選ぶ'][n]}`;
 let o;
 if(n===0)o=[opt('四角いガラス容器','',()=>{wz.shape='square';wiz(1)}),opt('丸いガラス容器','',()=>{wz.shape='round';wiz(1)})];
 else if(n===1)o=[['s','小'],['m','中'],['l','大']].map(([k,t])=>opt(t,'',()=>{wz.size=k;wiz(2)}));
 else o=[opt('空','何も置かれていない状態から始めます',()=>start(false)),opt('基本の土台あり','黒土の層が敷かれた状態から始めます',()=>start(true))];
 $('#wizBody').replaceChildren(...o);$('#wizBack').hidden=n===0}
function start(base){$('#wiz').close();const p=newProject(wz.shape,wz.size,base);openEditor(p);save(false)}

/* ---- エディタ ---- */
function openEditor(p){P=p;H.u=[];H.r=[];sel=null;tool={k:'brush',mat:1};dirty3=true;
 $('#home').hidden=true;$('#editor').hidden=false;$('#title').value=P.name;setStatus('saved');buildLeft();setView('2d');draw2D();updUI()}
function closeEditor(){const p=P;save(false);if(cloudUser&&p){clearTimeout(cloudT);cloudPush(p)}P=null;$('#editor').hidden=true;$('#home').hidden=false;renderHome()}
let cat='moss';
const isActive=i=>(tool.k==='brush'&&i.k==='mat'&&tool.mat===i.id)||(tool.k==='place'&&tool.id===i.id);
function buildLeft(){
 $('#cats').replaceChildren(...CATS.map(([k,n])=>h('button',{className:k===cat?'on':'',textContent:n,onclick:()=>{cat=k;buildLeft()}})));
 const items=[...MATS.filter(m=>m.cat===cat).map(m=>({k:'mat',id:m.id,name:m.name,col:`rgb(${m.col})`})),...OBJS.filter(o=>o.cat===cat).map(o=>({k:'obj',id:o.id,name:o.name,col:o.col}))];
 $('#items').replaceChildren(...items.map(i=>h('button',{className:'item'+(isActive(i)?' on':''),onclick:()=>{tool=i.k==='mat'?{k:'brush',mat:i.id}:{k:'place',id:i.id};sel=null;$('#left').classList.remove('open');buildLeft();draw2D();updUI()}},
  h('span',{className:'sw '+(i.k==='obj'?cat:''),style:`background:${i.col}`}),i.name)))}
function updUI(){
 $('#bUndo').disabled=$('#dUndo').disabled=!H.u.length;$('#bRedo').disabled=$('#dRedo').disabled=!H.r.length;
 $('#tSel').classList.toggle('on',tool.k==='select');$('#tErase').classList.toggle('on',tool.k==='erase');
 $('#selp').hidden=!(sel&&selObj());$('#mSimple').classList.toggle('on',mode==='simple');$('#mDetail').classList.toggle('on',mode==='detail');
 $('#hint').textContent=view==='3d'?'ドラッグで回転、ホイール／ピンチで拡大・縮小':{brush:'ドラッグして塗ります',erase:'ドラッグして消します',place:'置きたい場所をタップします',select:'素材をタップして選び、ドラッグして動かします'}[tool.k];
 buildLeftActive()}
function buildLeftActive(){$$('#items .item').forEach((b,i)=>{})}

/* ---- 2D描画 ---- */
const c2=$('#c2'),x2=c2.getContext('2d');c2.width=c2.height=CV;
const paintCv=h('canvas',{width:PT,height:PT}),pcx=paintCv.getContext('2d'),tmp=h('canvas',{width:TS,height:TS}),tcx=tmp.getContext('2d');
function renderPaint(){const img=tcx.createImageData(TS,TS),d=img.data;
 for(let y=0;y<TS;y++)for(let x=0;x<TS;x++){const m=P.grid[((y*G/TS)|0)*G+((x*G/TS)|0)],i=(y*TS+x)*4;if(!m)continue;
  const c=MATS[m-1].col,n=(hash(x,y)*.6+hash(x>>2,y>>2)*.4-.5)*34;d[i]=c[0]+n;d[i+1]=c[1]+n;d[i+2]=c[2]+n;d[i+3]=255}
 tcx.putImageData(img,0,0);pcx.clearRect(0,0,PT,PT);pcx.imageSmoothingEnabled=true;pcx.drawImage(tmp,0,0,PT,PT)}
function drawObj(o){const d=OB[o.t],k=CV/SP(),r=d.r*o.s*k,R=rng(o.id);
 x2.save();x2.translate(o.x*CV,o.y*CV);x2.rotate(o.r);x2.fillStyle=d.col;x2.strokeStyle='rgba(0,0,0,.35)';x2.lineWidth=2;
 if(d.cat==='stone'){x2.beginPath();for(let i=0;i<12;i++){const a=i/12*6.283,rr=r*(.8+R()*.25),px=Math.cos(a)*rr,py=Math.sin(a)*rr*.85;i?x2.lineTo(px,py):x2.moveTo(px,py)}x2.closePath();x2.fill();x2.stroke()}
 else if(d.cat==='wood'){x2.lineCap='round';x2.strokeStyle=d.col;x2.lineWidth=Math.max(6,r*.2);x2.beginPath();x2.moveTo(-r,0);o.t==='wd2'?x2.quadraticCurveTo(0,-r*.5,r,0):x2.lineTo(r,0);x2.stroke()}
 else if(o.t==='pl1'){for(let i=0;i<9;i++){x2.save();x2.rotate(i/9*6.283);x2.beginPath();x2.ellipse(r*.5,0,r*.5,r*.12,0,0,7);x2.fill();x2.stroke();x2.restore()}}
 else if(o.t==='pl2'){x2.beginPath();x2.arc(0,0,r,0,7);x2.fill();x2.stroke();x2.fillStyle='rgba(255,255,255,.25)';x2.beginPath();x2.arc(-r*.2,-r*.2,r*.5,0,7);x2.fill()}
 else{x2.strokeStyle=d.col;x2.lineWidth=3;x2.lineCap='round';for(let i=0;i<14;i++){const a=R()*6.283,rr=R()*r*.5;x2.beginPath();x2.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);x2.lineTo(Math.cos(a)*(rr+r*.45),Math.sin(a)*(rr+r*.45));x2.stroke()}}
 x2.restore()}
function draw2D(){if(!P)return;renderPaint();x2.clearRect(0,0,CV,CV);x2.fillStyle='#f1f2ea';x2.fillRect(0,0,CV,CV);x2.drawImage(paintCv,0,0,CV,CV);
 P.objs.forEach(drawObj);
 if(P.shape==='round'){x2.beginPath();x2.rect(0,0,CV,CV);x2.arc(CV/2,CV/2,CV/2-1,0,7);x2.fillStyle='#faf9f6';x2.fill('evenodd');x2.beginPath();x2.arc(CV/2,CV/2,CV/2-2,0,7);x2.strokeStyle='#9fb5ad';x2.lineWidth=3;x2.stroke()}
 else{x2.strokeStyle='#9fb5ad';x2.lineWidth=4;x2.strokeRect(2,2,CV-4,CV-4)}
 const o=sel&&selObj();if(o){const r=OB[o.t].r*o.s*CV/SP();x2.save();x2.translate(o.x*CV,o.y*CV);x2.setLineDash([6,5]);x2.strokeStyle='#2f6b2c';x2.lineWidth=2;x2.beginPath();x2.arc(0,0,Math.max(r,14)+6,0,7);x2.stroke();x2.restore()}}
function fit(o){o.x=clamp(o.x,.02,.98);o.y=clamp(o.y,.02,.98);if(P.shape==='round'){const dx=o.x-.5,dy=o.y-.5,d=Math.hypot(dx,dy);if(d>.46){o.x=.5+dx/d*.46;o.y=.5+dy/d*.46}}}
function hit(x,y){for(let i=P.objs.length-1;i>=0;i--){const o=P.objs[i],d=OB[o.t],r=Math.max(d.r*o.s*CV/SP(),14),dx=x-o.x*CV,dy=y-o.y*CV;
 if(d.cat==='wood'){const c=Math.cos(-o.r),s=Math.sin(-o.r),lx=dx*c-dy*s,ly=dx*s+dy*c;if(Math.abs(lx)<=r&&Math.abs(ly)<=Math.max(r*.25,14))return o}
 else if(Math.hypot(dx,dy)<=r)return o}return null}
function paint(px,py,er){const cx=px/CV*G,cy=py/CV*G,r=bs,m=er?0:tool.mat;let ch=false;
 for(let y=Math.max(0,Math.floor(cy-r-1));y<=Math.min(G-1,cy+r+1);y++)for(let x=Math.max(0,Math.floor(cx-r-1));x<=Math.min(G-1,cx+r+1);x++){
  if(Math.hypot(x+.5-cx,y+.5-cy)>r*(.78+.22*hash(x,y))||!inside(P.shape,x,y))continue;
  const i=y*G+x;if(P.grid[i]!==m){commit();P.grid[i]=m;ch=true}}
 return ch}

/* ---- 2D入力（マウス・タッチ共通） ---- */
let stroke=false,last=null,drag=null;
const pt=e=>{const b=c2.getBoundingClientRect();return[(e.clientX-b.left)/b.width*CV,(e.clientY-b.top)/b.height*CV]};
c2.addEventListener('pointerdown',e=>{c2.setPointerCapture(e.pointerId);const[x,y]=pt(e);
 if(tool.k==='place'){act(()=>{const o={id:uid(),t:tool.id,x:x/CV,y:y/CV,r:0,s:1};fit(o);P.objs.push(o);sel=o.id;tool={k:'select'}});buildLeft();return}
 if(tool.k==='select'){const o=hit(x,y);sel=o?o.id:null;if(o){begin();drag={o,dx:o.x-x/CV,dy:o.y-y/CV}}draw2D();updUI();return}
 begin();stroke=true;last=[x,y];if(paint(x,y,tool.k==='erase'))draw2D()});
c2.addEventListener('pointermove',e=>{const[x,y]=pt(e);
 if(stroke){const[lx,ly]=last,n=Math.max(1,Math.ceil(Math.hypot(x-lx,y-ly)/(bs*CV/G*.5)));let ch=false;
  for(let i=1;i<=n;i++)ch=paint(lx+(x-lx)*i/n,ly+(y-ly)*i/n,tool.k==='erase')||ch;last=[x,y];if(ch)draw2D()}
 else if(drag){commit();drag.o.x=x/CV+drag.dx;drag.o.y=y/CV+drag.dy;fit(drag.o);draw2D()}});
const endPtr=()=>{if((stroke||drag)&&committed)changed();stroke=false;drag=null};
c2.addEventListener('pointerup',endPtr);c2.addEventListener('pointercancel',endPtr);

function edit(fn){const o=selObj();if(o)act(()=>{fn(o);fit(o)})}
const OPS={
 rl:o=>o.r-=Math.PI/12,rr:o=>o.r+=Math.PI/12,
 sm:o=>o.s=clamp(o.s/1.15,.4,3),sl:o=>o.s=clamp(o.s*1.15,.4,3),
 dup:o=>{const c={...o,id:uid(),x:o.x+.04,y:o.y+.04};P.objs.push(c);sel=c.id;fit(c)},
 del:o=>{P.objs=P.objs.filter(q=>q!==o);sel=null},
 front:o=>{P.objs=[...P.objs.filter(q=>q!==o),o]},back:o=>{P.objs=[o,...P.objs.filter(q=>q!==o)]},
 nl:o=>o.x-=.005,nr:o=>o.x+=.005,nu:o=>o.y-=.005,nd:o=>o.y+=.005};
$$('#selp [data-op]').forEach(b=>b.onclick=()=>edit(OPS[b.dataset.op]));
document.addEventListener('keydown',e=>{if(!P||e.target.tagName==='INPUT'||e.target.tagName==='SELECT')return;
 if((e.ctrlKey||e.metaKey)&&e.key==='z'){e.preventDefault();e.shiftKey?redo():undo()}
 else if(e.key==='Delete'||e.key==='Backspace')edit(OPS.del)});

/* ---- 3Dのリアル化用：手続き型テクスチャ・環境マップ・苔のふさ ---- */
function noiseCv(w,hh,sx,sy,oct,lo,hi){const c=h('canvas',{width:w,height:hh}),cx=c.getContext('2d'),im=cx.createImageData(w,hh);
 const vn=(px,py,pw,ph)=>{const ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),X=i=>((i%pw)+pw)%pw,Y=i=>((i%ph)+ph)%ph,
  a=hash(X(ix),Y(iy)),b=hash(X(ix+1),Y(iy)),c2=hash(X(ix),Y(iy+1)),d2=hash(X(ix+1),Y(iy+1));return a+(b-a)*u+(c2-a)*v+(a-b-c2+d2)*u*v};
 for(let y=0;y<hh;y++)for(let x=0;x<w;x++){let n=0,a=.5,f=1,s=0;for(let o=0;o<oct;o++){n+=a*vn(x/w*sx*f,y/hh*sy*f,sx*f,sy*f);s+=a;a/=2;f*=2}
  const g=lo+n/s*(hi-lo),i=(y*w+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=g;im.data[i+3]=255}
 cx.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}
const TX={};
const tex=k=>TX[k]||(TX[k]=k==='stone'?noiseCv(256,256,6,6,5,70,235):(()=>{const t=noiseCv(256,128,2,20,4,110,255);t.repeat.set(3,1);return t})());
const woodMat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.95,map:tex('wood'),bumpMap:tex('wood'),bumpScale:quality?3:0});
function makeEnv(r){const cv=h('canvas',{width:512,height:256}),cx=cv.getContext('2d'),g=cx.createLinearGradient(0,0,0,256);
 g.addColorStop(0,'#dce8f2');g.addColorStop(.5,'#ffffff');g.addColorStop(.52,'#b9b5a9');g.addColorStop(1,'#6e6a60');cx.fillStyle=g;cx.fillRect(0,0,512,256);
 cx.fillStyle='rgba(255,255,255,.95)';cx.fillRect(60,40,90,50);cx.fillRect(330,30,120,40);
 const t=new THREE.CanvasTexture(cv);t.mapping=THREE.EquirectangularReflectionMapping;const pm=new THREE.PMREMGenerator(r),env=pm.fromEquirectangular(t).texture;pm.dispose();t.dispose();return env}
function addTufts(){const q=quality;if(!q)return;const S=SP(),cells=[];
 for(let i=0;i<G*G;i++){const m=P.grid[i];if(m&&m<=3)cells.push(i)}
 const n=Math.min(cells.length*(q===2?7:3),q===2?9000:3500);if(!n)return;
 const im=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:1}),n),R=rng(P.id+'t'),d=new THREE.Object3D(),col=new THREE.Color();
 for(let k=0;k<n;k++){const i=cells[(R()*cells.length)|0],cx=(i%G+R())/G,cy=(((i/G)|0)+R())/G,m=MATS[P.grid[i]-1],s=S/G*(.9+R()*.9)*(m.id===1?1.3:1);
  d.position.set((cx-.5)*S,hAt(cx,cy)+s*.15,(cy-.5)*S);d.rotation.set(R()*3,R()*3,R()*3);d.scale.set(s,s*(.5+.3*R()),s);d.updateMatrix();im.setMatrixAt(k,d.matrix);
  col.setRGB(m.col[0]/255,m.col[1]/255,m.col[2]/255);col.offsetHSL((R()-.5)*.03,(R()-.5)*.1,(R()-.5)*.12);im.setColorAt(k,col)}
 im.instanceMatrix.needsUpdate=true;im.instanceColor.needsUpdate=true;im.receiveShadow=true;R3.tufts.add(im)}
/* ---- 3D ---- */
let R3=null,quality=1,look={night:false,light:'soft'},raf=0;
const cam={th:.7,ph:1,d:20};
function resetView(){cam.th=.7;cam.ph=1;cam.d=SP()*2.3;render()}
function render(){if(!R3||raf)return;raf=requestAnimationFrame(()=>{raf=0;placeCam();R3.renderer.render(R3.scene,R3.camera)})}
function placeCam(){const S=SP(),t=new THREE.Vector3(0,S*.2,0);
 R3.camera.position.set(cam.d*Math.sin(cam.ph)*Math.sin(cam.th),t.y+cam.d*Math.cos(cam.ph),cam.d*Math.sin(cam.ph)*Math.cos(cam.th));R3.camera.lookAt(t)}
function resize3D(){if(!R3)return;const b=$('#v3'),w=b.clientWidth,hh=b.clientHeight;if(!w||!hh)return;R3.renderer.setSize(w,hh);R3.camera.aspect=w/hh;R3.camera.updateProjectionMatrix()}
function init3D(){if(R3)return true;
 if(!window.THREE){toast('3D表示の読み込みに失敗しました。ネットワークを確認して再読み込みしてください。');return false}
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.shadowMap.type=THREE.PCFSoftShadowMap;$('#v3').append(renderer.domElement);
 R3={renderer,scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(35,1,.1,300),root:new THREE.Group(),objs:new THREE.Group()};R3.scene.add(R3.root);
 const el=renderer.domElement,ptr=new Map();let pd=0;
 const pinch=()=>{const a=[...ptr.values()];return a.length<2?0:Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])};
 const zoom=f=>{cam.d=clamp(cam.d*f,SP()*.9,SP()*4)};
 el.style.touchAction='none';
 el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);pd=pinch()});
 el.addEventListener('pointermove',e=>{const pv=ptr.get(e.pointerId);if(!pv)return;ptr.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptr.size===1){cam.th-=(e.clientX-pv[0])*.008;cam.ph=clamp(cam.ph-(e.clientY-pv[1])*.008,.15,1.5)}
  else if(ptr.size===2){const d=pinch();if(pd&&d)zoom(pd/d);pd=d}render()});
 const up=e=>{ptr.delete(e.pointerId);pd=pinch()};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
 el.addEventListener('wheel',e=>{e.preventDefault();zoom(1+Math.sign(e.deltaY)*.08);render()},{passive:false});
 new ResizeObserver(()=>{resize3D();render()}).observe($('#v3'));
 return true}
function rebuild3D(){build3D();sync3D();setLook();resize3D();render()}
function build3D(){const{root,renderer}=R3,S=SP(),Hh=S*.75,q=quality,seg=[24,48,64][q];
 root.traverse(o=>{o.geometry&&o.geometry.dispose()});root.clear();R3.pid=P.id;R3.N=[32,48,64][q];
 renderer.setPixelRatio([1,Math.min(devicePixelRatio,1.5),Math.min(devicePixelRatio,2)][q]);renderer.shadowMap.enabled=q>0;
 R3.env=R3.env||(q?makeEnv(renderer):null);const glass=q?new THREE.MeshPhysicalMaterial({color:0xeaf5f5,transparent:true,opacity:q===2?.2:.17,roughness:.02,clearcoat:1,envMap:R3.env,envMapIntensity:look.night?.2:1.4,side:THREE.DoubleSide,depthWrite:false}):new THREE.MeshLambertMaterial({color:0xcfe3e6,transparent:true,opacity:.12,side:THREE.DoubleSide,depthWrite:false});R3.glass=glass;
 const rimM=new THREE.LineBasicMaterial({color:0x8fa89f}),round=P.shape==='round',pts=[];
 const base=new THREE.Mesh(round?new THREE.CylinderGeometry(S/2+.5,S/2+.5,.4,seg):new THREE.BoxGeometry(S+1,.4,S+1),new THREE.MeshStandardMaterial({color:0xe4e2da,roughness:.8}));base.position.y=-.2;base.receiveShadow=true;root.add(base);
 if(q){const sh=new THREE.Mesh(new THREE.PlaneGeometry(S*5,S*5),new THREE.ShadowMaterial({opacity:.22}));sh.rotation.x=-Math.PI/2;sh.position.y=-.41;sh.receiveShadow=true;root.add(sh)}
 if(round){const w=new THREE.Mesh(new THREE.CylinderGeometry(S/2,S/2,Hh,seg,1,true),glass);w.position.y=Hh/2;root.add(w);for(let i=0;i<seg;i++){const a=i/seg*6.283;pts.push(new THREE.Vector3(Math.cos(a)*S/2,Hh,Math.sin(a)*S/2))}}
 else{[[0,1],[Math.PI/2,1],[Math.PI,1],[-Math.PI/2,1]].forEach(([a])=>{const w=new THREE.Mesh(new THREE.PlaneGeometry(S,Hh),glass);w.position.set(Math.sin(a)*S/2,Hh/2,Math.cos(a)*S/2);w.rotation.y=a;root.add(w)});
  [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([x,z])=>pts.push(new THREE.Vector3(x*S/2,Hh,z*S/2)))}
 root.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),rimM));
 const N=R3.N,gg=new THREE.PlaneGeometry(S,S,N,N);gg.rotateX(-Math.PI/2);R3.gg=gg;R3.hv=new Float32Array((N+1)*(N+1));
 R3.tex=new THREE.CanvasTexture(paintCv);R3.tex.anisotropy=4;
 const gm=new THREE.Mesh(gg,new THREE.MeshStandardMaterial({map:R3.tex,alphaTest:.5,roughness:1,bumpMap:R3.tex,bumpScale:q?3:0}));gm.castShadow=gm.receiveShadow=true;root.add(gm);R3.tufts=new THREE.Group();root.add(R3.objs,R3.tufts);
 const hemi=new THREE.HemisphereLight(0xffffff,0xb9b6a8,.8),sun=new THREE.DirectionalLight(0xffffff,1),lamp=new THREE.PointLight(0xffc98a,1,S*4);
 sun.castShadow=q>0;sun.shadow.mapSize.set(q===2?2048:1024,q===2?2048:1024);const sc=sun.shadow.camera;sc.left=sc.bottom=-S*1.4;sc.right=sc.top=S*1.4;sc.near=.5;sc.far=S*6;sun.shadow.bias=-.0005;
 R3.L={hemi,sun,lamp};root.add(hemi,sun,lamp)}
function sync3D(){if(!R3)return;renderPaint();R3.tex.needsUpdate=true;const N=R3.N,S=SP(),k=S/10,pos=R3.gg.attributes.position;
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){let s=0;const cx=Math.round(i*G/N),cy=Math.round(j*G/N);
  for(const dx of[-1,0])for(const dy of[-1,0]){const m=P.grid[clamp(cy+dy,0,G-1)*G+clamp(cx+dx,0,G-1)];if(m)s+=MATS[m-1].h}
  const y=s/4*k,idx=j*(N+1)+i;R3.hv[idx]=y;pos.setY(idx,y)}
 pos.needsUpdate=true;R3.gg.computeVertexNormals();R3.tufts.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});R3.tufts.clear();addTufts();R3.objs.clear();P.objs.forEach(o=>R3.objs.add(mesh3D(o)));dirty3=false}
function hAt(x,y){const N=R3.N,fx=clamp(x,0,1)*N,fy=clamp(y,0,1)*N,i=Math.min(N-1,fx|0),j=Math.min(N-1,fy|0),tx=fx-i,ty=fy-j,v=(a,b)=>R3.hv[b*(N+1)+a];
 return(v(i,j)*(1-tx)+v(i+1,j)*tx)*(1-ty)+(v(i,j+1)*(1-tx)+v(i+1,j+1)*tx)*ty}
function mesh3D(o){const d=OB[o.t],S=SP(),R=rng(o.id),g=new THREE.Group(),std=c=>new THREE.MeshStandardMaterial({color:c,roughness:.95});
 if(d.cat==='stone'){const geo=new THREE.IcosahedronGeometry(d.r,quality?3:2),p=geo.attributes.position,a=R()*9,b=R()*9,c=R()*9;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=1+.14*Math.sin(x*2.6+a)*Math.cos(y*2.2+b)+.1*Math.sin(z*3.3+c)+.04*Math.sin(x*8+c)*Math.sin(z*7+a);p.setXYZ(i,x*n,y*n*.62,z*n)}
  geo.computeVertexNormals();const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:d.col,roughness:.9,map:tex('stone'),bumpMap:tex('stone'),bumpScale:quality?4:0}));m.position.y=d.r*.3;g.add(m)}
 else if(d.cat==='wood'){const L=d.r,bd=o.t==='wd2'?.5:.08,cv=new THREE.CatmullRomCurve3([[-L,.12,0],[-L/3,.2+bd*.4,bd*.3],[L/3,.2+bd*.5,-bd*.3],[L,.1,0]].map(v=>new THREE.Vector3(...v)));
  const wm=woodMat(d.col);g.add(new THREE.Mesh(new THREE.TubeGeometry(cv,quality?28:18,.13,quality?10:7),wm));
  if(o.t==='wd2'){const br=new THREE.Mesh(new THREE.CylinderGeometry(.04,.08,.7,6),wm);br.position.set(0,.5,0);br.rotation.z=.9;g.add(br)}}
 else if(o.t==='pl1'){for(let i=0;i<9;i++){const l=new THREE.Mesh(new THREE.SphereGeometry(1,6,4),std(d.col)),a=i/9*6.283;l.scale.set(.09,.02,d.r*.7);l.rotation.order='YXZ';l.rotation.set(-.55,a,0);l.position.set(Math.sin(a)*d.r*.4,.3,Math.cos(a)*d.r*.4);g.add(l)}}
 else if(o.t==='pl2'){const t=new THREE.Mesh(new THREE.CylinderGeometry(.04,.07,.9,6),std('#6b5240'));t.position.y=.45;g.add(t);
  [[.9,.38],[1.15,.3],[.7,.28]].forEach(([y,r],i)=>{const f=new THREE.Mesh(new THREE.SphereGeometry(r,8,6),std(d.col));f.position.set((i-1)*.15,y,(i%2-.5)*.2);g.add(f)})}
 else{for(let i=0;i<14;i++){const c=new THREE.Mesh(new THREE.ConeGeometry(.04,.7,4),std(d.col)),a=R()*6.283,rr=R()*d.r*.6;c.position.set(Math.cos(a)*rr,.3,Math.sin(a)*rr);c.rotation.set((R()-.5)*.6,0,(R()-.5)*.6);g.add(c)}}
 g.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true});g.scale.setScalar(o.s);
 g.position.set((o.x-.5)*S,hAt(o.x,o.y),(o.y-.5)*S);g.rotation.y=-o.r;return g}
function setLook(){if(!R3)return;const{L}=R3,S=SP(),n=look.night,soft=look.light==='soft';
 R3.scene.background=null;$('#v3').classList.toggle('night',n);if(R3.glass)R3.glass.envMapIntensity=n?.2:1.4;
 L.hemi.intensity=n?.25:soft?1:.55;L.hemi.color.set(n?0x6d86b0:0xffffff);L.hemi.groundColor.set(n?0x1a1f24:0xb9b6a8);
 L.sun.intensity=n?.25:soft?.55:1.05;L.sun.color.set(n?0x9bb4e0:0xfff4e0);
 const p={top:[0,2.2,.15],side:[1.4,.9,.6],soft:[.7,1.5,1]}[look.light];L.sun.position.set(p[0]*S*1.2,p[1]*S*1.2,p[2]*S*1.2);
 L.lamp.visible=n;L.lamp.position.set(0,S*.9,0);$('#dayN').classList.toggle('on',!n);$('#nightN').classList.toggle('on',n);render()}
function shot(){if(!R3)return;const r=R3.renderer,pr=r.getPixelRatio();r.setPixelRatio(Math.max(2,devicePixelRatio));placeCam();R3.scene.background=new THREE.Color(look.night?0x0e1822:0xeef1ea);r.render(R3.scene,R3.camera);
 r.domElement.toBlob(b=>{r.setPixelRatio(pr);resize3D();render();if(!b){toast('画像を作成できませんでした');return}
  const a=h('a',{href:URL.createObjectURL(b),download:(P.name||'terrarium')+'.png'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)},'image/png');R3.scene.background=null}
function setView(v){view=v;$('#work').dataset.v=v;$('#right').dataset.v=v;$$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
 c2.hidden=v!=='2d';$('#v3').hidden=v!=='3d';$$('aside').forEach(a=>a.classList.remove('open'));
 if(v==='3d'&&init3D()){if(R3.pid!==P.id){resetView();rebuild3D()}else{if(dirty3)sync3D();resize3D();render()}}
 updUI()}

/* ---- イベント接続 ---- */
$('#btnNew').onclick=()=>{wiz(0);$('#wiz').showModal()};
$('#wizBack').onclick=()=>wiz(Math.max(0,wz.n-1));$('#wizClose').onclick=()=>$('#wiz').close();
$('#btnBack').onclick=closeEditor;$('#btnSave').onclick=()=>save(true);
$('#title').oninput=e=>{P.name=e.target.value.trim()||'名称未設定';scheduleSave()};
$$('.tabs button').forEach(b=>b.onclick=()=>setView(b.dataset.v));
$('#tSel').onclick=()=>{tool=tool.k==='select'?{k:'brush',mat:1}:{k:'select'};buildLeft();updUI()};
$('#tErase').onclick=()=>{tool=tool.k==='erase'?{k:'brush',mat:1}:{k:'erase'};sel=null;buildLeft();draw2D();updUI()};
$('#bs').oninput=e=>bs=+e.target.value;
$('#bUndo').onclick=$('#dUndo').onclick=undo;$('#bRedo').onclick=$('#dRedo').onclick=redo;
$('#mSimple').onclick=()=>{mode='simple';document.body.dataset.mode=mode;updUI()};$('#mDetail').onclick=()=>{mode='detail';document.body.dataset.mode=mode;updUI()};
$('#dMat').onclick=()=>{$('#right').classList.remove('open');$('#left').classList.toggle('open')};
$('#dSet').onclick=()=>{$('#left').classList.remove('open');$('#right').classList.toggle('open')};
$('#dayN').onclick=()=>{look.night=false;setLook()};$('#nightN').onclick=()=>{look.night=true;setLook()};
$('#lightSel').onchange=e=>{look.light=e.target.value;setLook()};
$('#qSel').onchange=e=>{quality=+e.target.value;if(R3)rebuild3D()};
$('#vReset').onclick=resetView;$('#vShot').onclick=shot;
addEventListener('beforeunload',()=>save(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden){save(false);flushCloud()}});
$('#btnNotice').onclick=()=>showNotices(false);$('#nClose').onclick=()=>$('#notice').close();$('#notice').addEventListener('close',markRead);
$('#btnList').onclick=()=>$('#cards').scrollIntoView({behavior:'smooth'});
document.body.dataset.mode=mode;renderHome();loadNotices();
if(T())T().onAuthChange(u=>{cloudUser=u;cidx=null;cs='';showStatus();if(u)syncCloud()});

