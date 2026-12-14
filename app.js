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
 {id:6,cat:'soil',name:'赤玉土',col:[170,112,74],h:.06},
 {id:7,cat:'moss',name:'スギゴケ',col:[58,118,48],h:.14}];
const OBJS=[
 {id:'st1',cat:'stone',name:'丸い石',r:.9,col:'#9a9a94'},
 {id:'st2',cat:'stone',name:'黒い石',r:.7,col:'#4f5357'},
 {id:'st3',cat:'stone',name:'小石',r:.45,col:'#b9a98c'},
 {id:'wd1',cat:'wood',name:'まっすぐな流木',r:1.5,col:'#7a6350'},
 {id:'wd2',cat:'wood',name:'曲がった流木',r:1.2,col:'#8a7058'},
 {id:'wd3',cat:'wood',name:'大きな流木',r:2.4,col:'#3d3029'},
 {id:'pl1',cat:'plant',name:'シダ',r:.8,col:'#3f7a3a'},
 {id:'pl2',cat:'plant',name:'小さな木',r:.7,col:'#5b8a3c'},
 {id:'pl3',cat:'plant',name:'草',r:.55,col:'#7aa04a'}];
const OB=Object.fromEntries(OBJS.map(o=>[o.id,o]));

/* ---- 保存（ブラウザ内） ---- */
const store={
 idx(){try{return JSON.parse(localStorage.getItem('mt:idx')||'[]')}catch{return[]}},
 load(id){try{const d=JSON.parse(localStorage.getItem('mt:p:'+id));d.grid=unb64(d.g);delete d.g;d.hgt=d.hg?unb64(d.hg):new Uint8Array(G*G);delete d.hg;if(!d.hv){d.hgt=d.hgt.map(v=>Math.min(120,v*3));d.hv=2}return d}catch{return null}},
 put(p){const{grid,hgt,thumb,...rest}=p;localStorage.setItem('mt:p:'+p.id,JSON.stringify({...rest,g:b64(grid),hg:b64(hgt)}));
  const ix=this.idx().filter(m=>m.id!==p.id);ix.push({id:p.id,name:p.name,t:p.t,thumb});localStorage.setItem('mt:idx',JSON.stringify(ix))},
 del(id){localStorage.removeItem('mt:p:'+id);localStorage.setItem('mt:idx',JSON.stringify(this.idx().filter(m=>m.id!==id)))}
};
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,9000)}

/* ---- Tsukutta連携（ログイン）＋自前クラウド保存（/api：Cloudflare Pages Functions + D1） ---- */
let cloudUser=null,cs='',cloudT=null,cidx=null,ls='saved';
const T=()=>window.Tsukutta;
const isNF=e=>e&&(e.code==='not_found'||/not_found/.test(String(e.message||e)));
const KI='terrariumindex',KP='terrarium'; // 旧：Tsukutta storageのキー（移行用）
const rle=a=>{const o=[];for(let i=0;i<a.length;){let j=i;while(j<a.length&&a[j]===a[i]&&j-i<255)j++;o.push(a[i],j-i);i=j}return Uint8Array.from(o)};
const unrle=b=>{const o=new Uint8Array(G*G);let k=0;for(let i=0;i+1<b.length;i+=2)for(let c=0;c<b[i+1]&&k<o.length;c++)o[k++]=b[i];return o};
const ser=p=>{const{grid,hgt,thumb,...rest}=p;return JSON.stringify({...rest,thumb,r:b64(rle(grid)),hr:b64(rle(hgt))})};
function thumbOf(p){const keep=P;P=p;try{draw2D();return thumb()}finally{P=keep;if(P)draw2D()}}
function showStatus(){const e=$('#status');e.className=ls==='error'||cs==='同期エラー'?'err':'';
 e.textContent={saving:'保存中…',saved:'保存済み',error:'保存エラー（もう一度「保存」を押してください）'}[ls]+(cloudUser&&cs?`／${cs}`:'')}
function setStatus(s){ls=s;showStatus()}
function cloudErr(e){console.warn(e);const c=e&&e.code,m={too_large:'この作品はクラウドに保存できる大きさを超えています。',limit:'クラウドに保存できる作品数の上限に達しました。不要な作品を削除してください。',unauthorized:'ログインの確認に失敗しました。いったんログアウトして、もう一度ログインしてください。',no_db:'クラウド保存の設定（データベース）がまだ完了していません。',http_404:'クラウド保存の設定がまだ完了していません。',network:'クラウド保存のサーバーに接続できませんでした。'}[c];
 toast((m||'クラウドに保存できませんでした。')+'ブラウザ内には保存されています。'+(m?'':`（${c||'unknown'}）`))}
const API_BASE=((document.querySelector('meta[name="api-base"]')||{}).content||'').replace(/\/$/,'');
async function api(path,opt={}){const tk=T()&&T().token;if(!tk)throw Object.assign(new Error('no token'),{code:'unauthorized'});
 const r=await fetch(API_BASE+'/api/projects'+path,{...opt,headers:{'Content-Type':'application/json',Authorization:'Bearer '+tk}}).catch(()=>{throw Object.assign(new Error('network'),{code:'network'})});
 if(!r.ok){const j=await r.json().catch(()=>({}));throw Object.assign(new Error(j.error||'HTTP '+r.status),{code:j.code||'http_'+r.status})}
 return r.json()}
async function cloudIdx(){return cidx||(cidx=(await api('')).projects)}
const upsert=(ix,p)=>{const m=ix.find(x=>x.id===p.id);m?(m.name=p.name,m.t=p.t):ix.push({id:p.id,name:p.name,t:p.t})};
const putBody=p=>JSON.stringify({name:p.name,t:p.t,data:ser(p)});
async function cloudPush(p){if(!cloudUser||!T())return;cs='同期中';showStatus();
 try{const ix=await cloudIdx();await api('/'+p.id,{method:'PUT',body:putBody(p)});upsert(ix,p);cs='同期済み'}
 catch(e){cs='同期エラー';cloudErr(e)}showStatus()}
async function cloudDel(id){if(!cloudUser||!T())return;
 try{await api('/'+id,{method:'DELETE'});if(cidx)cidx=cidx.filter(m=>m.id!==id)}catch(e){cloudErr(e)}}
function scheduleCloud(){if(!cloudUser)return;cs='同期待ち';showStatus();clearTimeout(cloudT);cloudT=setTimeout(flushCloud,10000)}
function flushCloud(){clearTimeout(cloudT);if(cloudUser&&P&&cs==='同期待ち')return cloudPush(P)}
function fromCloud(raw){raw.grid=raw.r?unrle(unb64(raw.r)):unb64(raw.g);delete raw.g;delete raw.r;
 raw.hgt=raw.hr?unrle(unb64(raw.hr)):new Uint8Array(G*G);delete raw.hr;if(!raw.hv){raw.hgt=raw.hgt.map(v=>Math.min(120,v*3));raw.hv=2}
 if(!raw.thumb)raw.thumb=thumbOf(raw);return raw}
async function getJSON(key){try{return JSON.parse(await T().storage.get(key))}catch(e){if(isNF(e))return null;throw e}}
// 旧Tsukutta storageに保存済みの作品を、この端末へ一度だけ取り込む（その後は通常の同期で新しい保存先へ上がる）
async function migrateOld(){if(!cloudUser||!T())return;const flag='mt:mig:'+cloudUser.id;
 try{if(localStorage.getItem(flag))return;const old=await getJSON(KI);
  for(const m of old||[]){const l=store.idx().find(x=>x.id===m.id);if(l&&l.t>=m.t)continue;if(P&&P.id===m.id)continue;const raw=await getJSON(KP+m.id);if(raw&&(raw.r||raw.g))store.put(fromCloud(raw))}
  localStorage.setItem(flag,'1')}catch(e){console.warn('migrate',e)}}
async function syncCloud(){if(!cloudUser||!T())return;cs='同期中';showStatus();
 try{cidx=null;const ix=await cloudIdx(),loc=store.idx(),ids=new Set([...loc.map(m=>m.id),...ix.map(m=>m.id)]);
  for(const id of ids){const l=loc.find(m=>m.id===id),c=ix.find(m=>m.id===id);
   if(c&&(!l||c.t>l.t)){if(P&&P.id===id)continue;const r=await api('/'+id);store.put(fromCloud(JSON.parse(r.data)))}
   else if(l&&(!c||l.t>c.t)){const p=store.load(id);if(p){p.thumb=l.thumb;await api('/'+id,{method:'PUT',body:putBody(p)});upsert(ix,p)}}}
  cs='同期済み';if(!$('#home').hidden)renderHome()}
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
let P=null,sel=[],clip=[],view='2d',tool={k:'select'},bs=5,mode='simple',dirty3=true;
const SP=()=>SPAN[P.size],selOs=()=>P.objs.filter(o=>sel.includes(o.id)),one=()=>sel.length===1?P.objs.find(o=>o.id===sel[0]):null;
const H={u:[],r:[]};let pre=null,committed=true;
const snap=()=>JSON.stringify({g:b64(P.grid),h:b64(P.hgt),o:P.objs});
const begin=()=>{pre=snap();committed=false};
const commit=()=>{if(!committed&&pre){H.u.push(pre);if(H.u.length>60)H.u.shift();H.r=[];committed=true}};
const act=fn=>{begin();commit();fn();changed()};
function restore(s){const d=JSON.parse(s);P.grid=unb64(d.g);P.hgt=d.h?unb64(d.h):new Uint8Array(G*G);P.objs=d.o;sel=sel.filter(i=>P.objs.some(o=>o.id===i));changed()}
function undo(){if(!H.u.length)return;H.r.push(snap());restore(H.u.pop())}
function redo(){if(!H.r.length)return;H.u.push(snap());restore(H.r.pop())}
function changed(){draw2D();dirty3=true;scheduleSave();updUI()}

/* ---- 作品の作成・保存 ---- */
function newProject(shape,size,base){const grid=new Uint8Array(G*G);
 if(base)for(let i=0;i<G*G;i++)if(inside(shape,i%G,(i/G)|0))grid[i]=5;
 return{id:uid(),name:'名称未設定',shape,size,grid,hgt:new Uint8Array(G*G),hv:2,layer:2,gravel:'black',objs:[],t:Date.now()}}
let st=null;
function scheduleSave(){setStatus('saving');clearTimeout(st);st=setTimeout(()=>save(false),700)}
function thumb(){draw2D(true);const c=h('canvas',{width:160,height:160});c.getContext('2d').drawImage(c2,0,0,160,160);const r=c.toDataURL('image/jpeg',.7);draw2D();return r}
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
 if(n===0)o=[opt('四角いガラス容器','',()=>{wz.shape='square';wiz(1)}),opt('丸いガラス容器','',()=>{wz.shape='round';wiz(1)}),opt('ボウル型ガラス容器','金魚鉢のような丸みのある容器',()=>{wz.shape='bowl';wiz(1)})];
 else if(n===1)o=[['s','小'],['m','中'],['l','大']].map(([k,t])=>opt(t,'',()=>{wz.size=k;wiz(2)}));
 else o=[opt('空','何も置かれていない状態から始めます',()=>start(false)),opt('基本の土台あり','黒土の層が敷かれた状態から始めます',()=>start(true))];
 $('#wizBody').replaceChildren(...o);$('#wizBack').hidden=n===0}
function start(base){$('#wiz').close();const p=newProject(wz.shape,wz.size,base);openEditor(p);save(false)}

/* ---- エディタ ---- */
function openEditor(p){P=p;H.u=[];H.r=[];sel=[];tool={k:'select'};dirty3=true;
 $('#home').hidden=true;$('#editor').hidden=false;$('#title').value=P.name;$('#layerSel').value=String(P.layer|0);$('#gravSel').value=P.gravel||'black';setStatus('saved');buildLeft();setView('2d');draw2D();updUI();try{if(!localStorage.getItem('mt:tut'))setTimeout(showTut,400)}catch{}}
function closeEditor(){const p=P;save(false);if(cloudUser&&p){clearTimeout(cloudT);cloudPush(p)}P=null;sel=[];$('#editor').hidden=true;$('#home').hidden=false;renderHome()}
let cat='moss';
const isActive=i=>tool.k==='brush'&&i.k==='mat'&&tool.mat===i.id;
function buildLeft(){
 $('#cats').replaceChildren(...CATS.map(([k,n])=>h('button',{className:k===cat?'on':'',textContent:n,onclick:()=>{cat=k;buildLeft()}})));
 const items=[...MATS.filter(m=>m.cat===cat).map(m=>({k:'mat',id:m.id,name:m.name,col:`rgb(${m.col})`})),...OBJS.filter(o=>o.cat===cat).map(o=>({k:'obj',id:o.id,name:o.name,col:o.col}))];
 $('#items').replaceChildren(...items.map(i=>h('button',{className:'item'+(isActive(i)?' on':''),draggable:i.k==='obj',ondragstart:e=>e.dataTransfer.setData('text/plain',i.id),onclick:()=>{$('#left').classList.remove('open');if(i.k==='mat'){tool={k:'brush',mat:i.id};sel=[];buildLeft();draw2D();updUI()}else{const n=P.objs.length%5;addObj(i.id,.5+n*.03,.5+n*.03)}}},
  h('span',{className:'sw '+(i.k==='obj'?cat:''),style:`background:${i.col}`}),i.name)))}
function updUI(){
 $('#bUndo').disabled=$('#dUndo').disabled=!H.u.length;$('#bRedo').disabled=$('#dRedo').disabled=!H.r.length;
 $('#tSel').classList.toggle('on',tool.k==='select');$('#tErase').classList.toggle('on',tool.k==='erase');
 $('#tHeight').classList.toggle('on',tool.k==='height');$('#tSmooth').classList.toggle('on',tool.k==='smooth');
 $('#selp').hidden=!sel.length;$('#mSimple').classList.toggle('on',mode==='simple');$('#mDetail').classList.toggle('on',mode==='detail');
 $('#hint').textContent=view==='3d'?'ドラッグで回転、ホイール／ピンチで拡大・縮小':{select:'素材をタップ／ドラッグ。角で拡大縮小、上の丸で回転。空白をドラッグで範囲選択',brush:'ドラッグして塗ります',erase:'ドラッグして消します',height:'スライダーの高さに塗ります（0で平ら）。土台のある所だけ変わります',smooth:'ドラッグで盛り上がりをなだらかにします'}[tool.k]}

/* ---- 2D描画 ---- */
const c2=$('#c2'),x2=c2.getContext('2d');c2.width=c2.height=CV;
const paintCv=h('canvas',{width:PT,height:PT}),pcx=paintCv.getContext('2d'),tmp=h('canvas',{width:TS,height:TS}),tcx=tmp.getContext('2d'),bumpCv=h('canvas',{width:PT,height:PT}),bcx=bumpCv.getContext('2d'),btmp=h('canvas',{width:TS,height:TS}),btcx=btmp.getContext('2d');
const NR=[17,15,13,6,19,22,20];
function nz(m,x,y){const a=hash(x,y),b=hash(x>>2,y>>2);
 if(m===1)return(a*.4+b*.6-.5)*2;
 if(m===2)return(hash(x>>3,y)*.7+a*.3-.5)*2;
 if(m===3)return(a-.5)*1.2;
 if(m===4)return(a-.5)*.6;
 if(m===5)return(a*.5+hash(x>>1,y>>1)*.5-.5)*2;
 if(m===6){const px=(x%7)-3,py=(y%7)-3;return Math.hypot(px,py)<2.6?.5+(a-.5)*.4:-.7}
 return(a*.5+b*.5-.5)*2}
function renderPaint(){const img=tcx.createImageData(TS,TS),d=img.data,bimg=btcx.createImageData(TS,TS),bd=bimg.data,hg=(gx,gy)=>P.hgt[clamp(gy,0,G-1)*G+clamp(gx,0,G-1)],
 hb=(fx,fy)=>{const x0=Math.floor(fx),y0=Math.floor(fy),tx=fx-x0,ty=fy-y0;return(hg(x0,y0)*(1-tx)+hg(x0+1,y0)*tx)*(1-ty)+(hg(x0,y0+1)*(1-tx)+hg(x0+1,y0+1)*tx)*ty};
 for(let y=0;y<TS;y++)for(let x=0;x<TS;x++){const gx=(x*G/TS)|0,gy=(y*G/TS)|0,m=P.grid[gy*G+gx],i=(y*TS+x)*4;bd[i]=bd[i+1]=bd[i+2]=128;bd[i+3]=255;if(!m)continue;
  const c=MATS[m-1].col,n=nz(m,x,y)*NR[m-1],fx=x*G/TS-.5,fy=y*G/TS-.5,hv=hb(fx,fy),b=(1+hv*.004+(hb(fx+1,fy+1)-hb(fx-1,fy-1))*.012)*(hv>3&&Math.floor(hv/12)!==Math.floor(hb(fx+.8,fy+.8)/12)?.86:1);
  d[i]=(c[0]+n)*b;d[i+1]=(c[1]+n)*b;d[i+2]=(c[2]+n)*b;d[i+3]=255;bd[i]=bd[i+1]=bd[i+2]=128+nz(m,x,y)*55*[1,1,1,0,.25,1,1][m-1]}
 tcx.putImageData(img,0,0);pcx.clearRect(0,0,PT,PT);pcx.imageSmoothingEnabled=true;pcx.drawImage(tmp,0,0,PT,PT);btcx.putImageData(bimg,0,0);bcx.drawImage(btmp,0,0,PT,PT)}
function drawObj(o){const d=OB[o.t],k=CV/SP(),r=d.r*o.s*k,R=rng(o.id);
 x2.save();x2.translate(o.x*CV,o.y*CV);x2.rotate(o.r);x2.fillStyle=d.col;x2.strokeStyle='rgba(0,0,0,.35)';x2.lineWidth=2;
 if(d.cat==='stone'){x2.beginPath();for(let i=0;i<12;i++){const a=i/12*6.283,rr=r*(.8+R()*.25),px=Math.cos(a)*rr,py=Math.sin(a)*rr*.85;i?x2.lineTo(px,py):x2.moveTo(px,py)}x2.closePath();x2.fill();x2.stroke()}
 else if(d.cat==='wood'){x2.lineCap='round';x2.strokeStyle=d.col;x2.lineWidth=Math.max(6,r*.2);x2.beginPath();x2.moveTo(-r,0);o.t==='wd2'?x2.quadraticCurveTo(0,-r*.5,r,0):o.t==='wd3'?x2.quadraticCurveTo(-r*.2,-r*.4,r,-r*.1):x2.lineTo(r,0);x2.stroke();if(o.t==='wd3'){x2.lineWidth=Math.max(4,r*.1);x2.beginPath();x2.moveTo(-r*.3,-r*.18);x2.lineTo(-r*.5,-r*.5);x2.moveTo(r*.3,-r*.18);x2.lineTo(r*.15,r*.28);x2.stroke()}}
 else if(o.t==='pl1'){for(let i=0;i<9;i++){x2.save();x2.rotate(i/9*6.283);x2.beginPath();x2.ellipse(r*.5,0,r*.5,r*.12,0,0,7);x2.fill();x2.stroke();x2.restore()}}
 else if(o.t==='pl2'){x2.beginPath();x2.arc(0,0,r,0,7);x2.fill();x2.stroke();x2.fillStyle='rgba(255,255,255,.25)';x2.beginPath();x2.arc(-r*.2,-r*.2,r*.5,0,7);x2.fill()}
 else{x2.strokeStyle=d.col;x2.lineWidth=3;x2.lineCap='round';for(let i=0;i<14;i++){const a=R()*6.283,rr=R()*r*.5;x2.beginPath();x2.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);x2.lineTo(Math.cos(a)*(rr+r*.45),Math.sin(a)*(rr+r*.45));x2.stroke()}}
 x2.restore()}
function draw2D(clean){if(!P)return;renderPaint();x2.clearRect(0,0,CV,CV);x2.fillStyle='#f1f2ea';x2.fillRect(0,0,CV,CV);x2.drawImage(paintCv,0,0,CV,CV);
 P.objs.forEach(drawObj);
 if(P.shape!=='square'){x2.beginPath();x2.rect(0,0,CV,CV);x2.arc(CV/2,CV/2,CV/2-1,0,7);x2.fillStyle='#faf9f6';x2.fill('evenodd');x2.beginPath();x2.arc(CV/2,CV/2,CV/2-2,0,7);x2.strokeStyle='#9fb5ad';x2.lineWidth=3;x2.stroke()}
 else{x2.strokeStyle='#9fb5ad';x2.lineWidth=4;x2.strokeRect(2,2,CV-4,CV-4)}
 if(!clean)drawSel()}
function fit(o){o.x=clamp(o.x,.02,.98);o.y=clamp(o.y,.02,.98);if(P.shape!=='square'){const dx=o.x-.5,dy=o.y-.5,d=Math.hypot(dx,dy);if(d>.46){o.x=.5+dx/d*.46;o.y=.5+dy/d*.46}}}
let hsv=30;
function paint(px,py){const cx=px/CV*G,cy=py/CV*G,r=bs,k=tool.k,m=k==='erase'?0:tool.mat,g=(a,b)=>P.hgt[clamp(b,0,G-1)*G+clamp(a,0,G-1)];let ch=false;
 for(let y=Math.max(0,Math.floor(cy-r-1));y<=Math.min(G-1,cy+r+1);y++)for(let x=Math.max(0,Math.floor(cx-r-1));x<=Math.min(G-1,cx+r+1);x++){
  const lim=r*(.78+.22*hash(x,y)),dd=Math.hypot(x+.5-cx,y+.5-cy);if(dd>lim||!inside(P.shape,x,y))continue;
  const i=y*G+x,f=1-dd/lim;
  if(k==='height'||k==='smooth'){if(!P.grid[i])continue;const cur=P.hgt[i];let nv;
   if(k==='height')nv=Math.round(cur+(hsv-cur)*clamp(f*2,0,1));
   else{const av=(g(x-1,y)+g(x+1,y)+g(x,y-1)+g(x,y+1)+cur*2)/6;nv=Math.round(cur+(av-cur)*clamp(f*1.5,0,1))}
   if(nv!==cur){commit();P.hgt[i]=nv;ch=true}}
  else if(P.grid[i]!==m){commit();P.grid[i]=m;if(!m)P.hgt[i]=0;ch=true}}
 return ch}

/* ---- 2D入力（Googleスライド風：選択ボックス・ハンドル・複数選択） ---- */
let stroke=false,last=null,drag=null;const guide={v:false,h:false};
const pt=e=>{const b=c2.getBoundingClientRect();return[(e.clientX-b.left)/b.width*CV,(e.clientY-b.top)/b.height*CV]};
const upx=()=>{const w=c2.getBoundingClientRect().width;return w?CV/w:1.5};
function box(o){const d=OB[o.t],r=d.r*o.s*CV/SP();return d.cat==='wood'?{cx:o.x*CV,cy:o.y*CV,hw:r,hh:Math.max(r*(o.t==='wd3'?.45:.22),8)}:{cx:o.x*CV,cy:o.y*CV,hw:Math.max(r,10),hh:Math.max(r,10)}}
function handles(o){const b=box(o),c=Math.cos(o.r),s=Math.sin(o.r),pad=4*upx(),W=(lx,ly)=>({x:b.cx+lx*c-ly*s,y:b.cy+lx*s+ly*c});
 return{corners:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>W(sx*(b.hw+pad),sy*(b.hh+pad))),rot:W(0,-(b.hh+pad)-26*upx())}}
function hitHandle(x,y){const o=one();if(!o)return null;const H_=handles(o),R=16*upx();
 if(Math.hypot(x-H_.rot.x,y-H_.rot.y)<=R)return'rot';
 for(const c of H_.corners)if(Math.hypot(x-c.x,y-c.y)<=R)return'scale';return null}
function hit(x,y){const m=12*upx();for(let i=P.objs.length-1;i>=0;i--){const o=P.objs[i],b=box(o),dx=x-b.cx,dy=y-b.cy,c=Math.cos(-o.r),s=Math.sin(-o.r),lx=dx*c-dy*s,ly=dx*s+dy*c;
 if(Math.abs(lx)<=Math.max(b.hw,m)&&Math.abs(ly)<=Math.max(b.hh,m))return o}return null}
function drawSel(){const os=selOs();if(!os.length&&!(drag&&drag.m==='marq')&&!guide.v&&!guide.h)return;const k=upx();
 x2.save();x2.lineWidth=1.5*k;x2.strokeStyle='#2f6b2c';x2.fillStyle='#fff';
 const poly=c=>{x2.beginPath();c.forEach((p,i)=>i?x2.lineTo(p.x,p.y):x2.moveTo(p.x,p.y));x2.closePath();x2.stroke()};
 if(os.length===1){const H_=handles(os[0]),c=H_.corners;poly(c);x2.beginPath();x2.moveTo((c[0].x+c[1].x)/2,(c[0].y+c[1].y)/2);x2.lineTo(H_.rot.x,H_.rot.y);x2.stroke();
  for(const p of c){x2.beginPath();x2.rect(p.x-5*k,p.y-5*k,10*k,10*k);x2.fill();x2.stroke()}
  x2.beginPath();x2.arc(H_.rot.x,H_.rot.y,6*k,0,7);x2.fill();x2.stroke()}
 else{x2.setLineDash([5*k,4*k]);os.forEach(o=>poly(handles(o).corners))}
 x2.setLineDash([5*k,4*k]);x2.strokeStyle='#d6336c';
 if(guide.v){x2.beginPath();x2.moveTo(CV/2,0);x2.lineTo(CV/2,CV);x2.stroke()}
 if(guide.h){x2.beginPath();x2.moveTo(0,CV/2);x2.lineTo(CV,CV/2);x2.stroke()}
 if(drag&&drag.m==='marq'){x2.strokeStyle='#2f6b2c';x2.fillStyle='rgba(77,122,74,.12)';const rx=Math.min(drag.x0,drag.x1),ry=Math.min(drag.y0,drag.y1),rw=Math.abs(drag.x1-drag.x0),rh=Math.abs(drag.y1-drag.y0);x2.fillRect(rx,ry,rw,rh);x2.strokeRect(rx,ry,rw,rh)}
 x2.restore()}
function addObj(t,x,y){act(()=>{const o={id:uid(),t,x,y,r:0,s:1};fit(o);P.objs.push(o);sel=[o.id];tool={k:'select'}});buildLeft()}
c2.addEventListener('pointerdown',e=>{c2.setPointerCapture(e.pointerId);const[x,y]=pt(e);
 if(tool.k==='select'){
  const hh=hitHandle(x,y),o1=one();
  if(hh==='scale'){begin();drag={m:'scale',o:o1,s0:o1.s,d0:Math.hypot(x-o1.x*CV,y-o1.y*CV)||1};return}
  if(hh==='rot'){begin();drag={m:'rot',o:o1};return}
  const o=hit(x,y);
  if(o){if(e.shiftKey)sel=sel.includes(o.id)?sel.filter(i=>i!==o.id):[...sel,o.id];else if(!sel.includes(o.id))sel=[o.id];
   begin();drag={m:'move',x0:x,y0:y,moved:false,orig:selOs().map(q=>[q,q.x,q.y])}}
  else{if(!e.shiftKey)sel=[];drag={m:'marq',x0:x,y0:y,x1:x,y1:y,base:[...sel]}}
  draw2D();updUI();return}
 begin();stroke=true;last=[x,y];if(paint(x,y))draw2D()});
c2.addEventListener('pointermove',e=>{const[x,y]=pt(e);
 if(stroke){const[lx,ly]=last,n=Math.max(1,Math.ceil(Math.hypot(x-lx,y-ly)/(bs*CV/G*.5)));let ch=false;
  for(let i=1;i<=n;i++)ch=paint(lx+(x-lx)*i/n,ly+(y-ly)*i/n)||ch;last=[x,y];if(ch)draw2D()}
 else if(drag){
  if(drag.m==='move'){if(!drag.moved&&Math.hypot(x-drag.x0,y-drag.y0)<4*upx())return;drag.moved=true;commit();
   const dx=(x-drag.x0)/CV,dy=(y-drag.y0)/CV;drag.orig.forEach(([q,ox,oy])=>{q.x=ox+dx;q.y=oy+dy;fit(q)});guide.v=guide.h=false;
   if(drag.orig.length===1){const q=drag.orig[0][0],t=8*upx();if(Math.abs(q.x*CV-CV/2)<t){q.x=.5;guide.v=true}if(Math.abs(q.y*CV-CV/2)<t){q.y=.5;guide.h=true}}}
  else if(drag.m==='scale'){commit();drag.o.s=clamp(drag.s0*Math.hypot(x-drag.o.x*CV,y-drag.o.y*CV)/drag.d0,.3,4)}
  else if(drag.m==='rot'){commit();let a=Math.atan2(x-drag.o.x*CV,-(y-drag.o.y*CV));const st=Math.PI/12,sn=Math.round(a/st)*st;if(e.shiftKey||Math.abs(a-sn)<.05)a=sn;drag.o.r=a}
  else if(drag.m==='marq'){drag.x1=x;drag.y1=y;const x0=Math.min(drag.x0,x),x1=Math.max(drag.x0,x),y0=Math.min(drag.y0,y),y1=Math.max(drag.y0,y);
   sel=[...new Set([...drag.base,...P.objs.filter(o=>o.x*CV>=x0&&o.x*CV<=x1&&o.y*CV>=y0&&o.y*CV<=y1).map(o=>o.id)])]}
  draw2D()}
 else if(tool.k==='select'){const hh=hitHandle(x,y);c2.style.cursor=hh==='scale'?'nwse-resize':hh==='rot'?'crosshair':hit(x,y)?'move':'default'}
 else c2.style.cursor='crosshair'});
const endPtr=()=>{if((stroke||(drag&&drag.m!=='marq'))&&committed)changed();guide.v=guide.h=false;stroke=false;drag=null;draw2D();updUI()};
c2.addEventListener('pointerup',endPtr);c2.addEventListener('pointercancel',endPtr);
c2.addEventListener('dragover',e=>e.preventDefault());
c2.addEventListener('drop',e=>{e.preventDefault();const t=e.dataTransfer.getData('text/plain');if(OB[t]){const[x,y]=pt(e);addObj(t,x/CV,y/CV)}});

const each=fn=>{const os=selOs();if(os.length)act(()=>os.forEach(o=>{fn(o);fit(o)}))};
const reorder=front=>{if(!sel.length)return;act(()=>{const s=new Set(sel),a=P.objs.filter(o=>s.has(o.id)),b=P.objs.filter(o=>!s.has(o.id));P.objs=front?[...b,...a]:[...a,...b]})};
function copy(){clip=selOs().map(o=>({...o}))}
function paste(){if(!clip.length)return;act(()=>{const ns=clip.map(o=>({...o,id:uid(),x:o.x+.04,y:o.y+.04}));ns.forEach(fit);P.objs.push(...ns);sel=ns.map(n=>n.id);clip=ns.map(o=>({...o}))})}
const OPS={
 rl:()=>each(o=>o.r-=Math.PI/12),rr:()=>each(o=>o.r+=Math.PI/12),
 sm:()=>each(o=>o.s=clamp(o.s/1.15,.3,4)),sl:()=>each(o=>o.s=clamp(o.s*1.15,.3,4)),
 dup:()=>{if(sel.length){copy();paste()}},
 del:()=>{if(sel.length)act(()=>{const s=new Set(sel);P.objs=P.objs.filter(o=>!s.has(o.id));sel=[]})},
 front:()=>reorder(true),back:()=>reorder(false),
 nl:()=>each(o=>o.x-=.005),nr:()=>each(o=>o.x+=.005),nu:()=>each(o=>o.y-=.005),nd:()=>each(o=>o.y+=.005)};
$$('#selp [data-op]').forEach(b=>b.onclick=()=>OPS[b.dataset.op]());
document.addEventListener('keydown',e=>{if(!P||$('#editor').hidden||view!=='2d'||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||document.querySelector('dialog[open]'))return;
 const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
 if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo()}
 else if(mod&&k==='y'){e.preventDefault();redo()}
 else if(mod&&k==='c')copy();
 else if(mod&&k==='v'){e.preventDefault();paste()}
 else if(mod&&k==='d'){e.preventDefault();OPS.dup()}
 else if(mod&&k==='a'){e.preventDefault();sel=P.objs.map(o=>o.id);draw2D();updUI()}
 else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();OPS.del()}
 else if(e.key==='Escape'){sel=[];tool={k:'select'};buildLeft();draw2D();updUI()}
 else if(e.key.startsWith('Arrow')&&sel.length){e.preventDefault();const st=e.shiftKey?.02:.005,[dx,dy]={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];each(o=>{o.x+=dx*st;o.y+=dy*st})}});

/* ---- 3Dのリアル化用：手続き型テクスチャ・環境マップ・苔のふさ ---- */
function noiseCv(w,hh,sx,sy,oct,lo,hi){const c=h('canvas',{width:w,height:hh}),cx=c.getContext('2d'),im=cx.createImageData(w,hh);
 const vn=(px,py,pw,ph)=>{const ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),X=i=>((i%pw)+pw)%pw,Y=i=>((i%ph)+ph)%ph,
  a=hash(X(ix),Y(iy)),b=hash(X(ix+1),Y(iy)),c2=hash(X(ix),Y(iy+1)),d2=hash(X(ix+1),Y(iy+1));return a+(b-a)*u+(c2-a)*v+(a-b-c2+d2)*u*v};
 for(let y=0;y<hh;y++)for(let x=0;x<w;x++){let n=0,a=.5,f=1,s=0;for(let o=0;o<oct;o++){n+=a*vn(x/w*sx*f,y/hh*sy*f,sx*f,sy*f);s+=a;a/=2;f*=2}
  const g=lo+n/s*(hi-lo),i=(y*w+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=g;im.data[i+3]=255}
 cx.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}
const TX={};
const blobTex=()=>TX.blob||(TX.blob=(()=>{const c=h('canvas',{width:64,height:64}),x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(0,0,0,.7)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})());
const tex=k=>TX[k]||(TX[k]=k==='stone'?noiseCv(256,256,6,6,5,70,235):k==='soil'?noiseCv(256,256,14,14,4,70,170):(()=>{const t=noiseCv(256,128,2,20,4,110,255);t.repeat.set(3,1);return t})());
const woodMat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.95,map:tex('wood'),bumpMap:tex('wood'),bumpScale:quality?3:0});
function makeEnv(r){const cv=h('canvas',{width:512,height:256}),cx=cv.getContext('2d'),g=cx.createLinearGradient(0,0,0,256);
 g.addColorStop(0,'#dce8f2');g.addColorStop(.5,'#ffffff');g.addColorStop(.52,'#b9b5a9');g.addColorStop(1,'#6e6a60');cx.fillStyle=g;cx.fillRect(0,0,512,256);
 cx.fillStyle='rgba(255,255,255,.95)';cx.fillRect(60,40,90,50);cx.fillRect(330,30,120,40);
 const t=new THREE.CanvasTexture(cv);t.mapping=THREE.EquirectangularReflectionMapping;const pm=new THREE.PMREMGenerator(r),env=pm.fromEquirectangular(t).texture;pm.dispose();t.dispose();return env}
const TUFT={1:{per:[3,7],s:1.5,y:.95},2:{per:[3,6],s:1.1,y:.28,stretch:2.4},3:{per:[5,12],s:.6,y:.5},5:{per:[2,4],s:.55,y:.8},6:{per:[3,6],s:.55,y:1,sph:1},7:{per:[3,6],s:1,y:10,cone:1}};
function addTufts(){const q=quality;if(!q)return;const S=SP(),by={},R0=rng(P.id+'w'),gh=(a,b)=>P.hgt[clamp(b,0,G-1)*G+clamp(a,0,G-1)];
 for(let i=0;i<G*G;i++){const m=P.grid[i];if(m&&TUFT[m]){const x=i%G,y=(i/G)|0,gx=(gh(x+1,y)-gh(x-1,y))*G/600,gy=(gh(x,y+1)-gh(x,y-1))*G/600,a=Math.sqrt(1+gx*gx+gy*gy),c=Math.floor(a)+(R0()<a%1?1:0);for(let t=0;t<c;t++)(by[m]=by[m]||[]).push(i)}}
 for(const m in by){const T_=TUFT[m],cells=by[m],n=Math.min(Math.round(cells.length*T_.per[q-1]),q===2?10000:4500),mt=MATS[m-1];
  const im=new THREE.InstancedMesh(T_.cone?new THREE.ConeGeometry(.8,1,5):T_.sph?new THREE.SphereGeometry(1,6,5):new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:T_.sph?.6:1}),n),R=rng(P.id+'t'+m),d=new THREE.Object3D(),col=new THREE.Color();
  for(let k=0;k<n;k++){const i=cells[(R()*cells.length)|0],cx=(i%G+R())/G,cy=(((i/G)|0)+R())/G,s=S/G*T_.s*(.8+R()*.6);
   d.position.set((cx-.5)*S,hAt(cx,cy)+s*T_.y*(T_.cone?.45:.3),(cy-.5)*S);
   if(T_.stretch)d.rotation.set(0,R()*6.28,0);else if(T_.cone)d.rotation.set((R()-.5)*.5,R()*6.28,(R()-.5)*.5);else d.rotation.set(R()*3,R()*3,R()*3);
   d.scale.set(s*(T_.stretch||1),s*T_.y*(.7+.5*R()),s);d.updateMatrix();im.setMatrixAt(k,d.matrix);
   col.setRGB(mt.col[0]/255,mt.col[1]/255,mt.col[2]/255);col.offsetHSL((R()-.5)*.03,(R()-.5)*.1,(R()-.5)*.12);im.setColorAt(k,col)}
  im.instanceMatrix.needsUpdate=true;im.instanceColor.needsUpdate=true;im.receiveShadow=true;R3.tufts.add(im)}}
/* ---- 3D ---- */
let R3=null,quality=1,look={night:false,az:40,el:55},raf=0;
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
const lk=()=>[P.shape,P.size,P.layer|0,P.gravel||'black'].join();
const BP=[[.62,0],[.8,.04],[.93,.08],[1,.12],[1.08,.28],[1.12,.45],[1.08,.65],[.95,.82],[.82,1]];
function bowlGeom(S){const R=S/2,H=S*.85,c=new THREE.CatmullRomCurve3(BP.map(([r,t])=>new THREE.Vector3(R*r,H*t,0)));return{H,pts:c.getPoints(48).map(v=>new THREE.Vector2(v.x,v.y))}}
const bowlR=(pts,y)=>{for(let i=1;i<pts.length;i++)if(y<=pts[i].y){const a=pts[i-1],b=pts[i];return a.x+(b.x-a.x)*(y-a.y)/((b.y-a.y)||1)}return pts[pts.length-1].x};
const GC={black:[34,34,38],brown:[112,86,62],white:[224,220,208]};
function pebbleTex(rgb){const key='pb'+rgb;if(TX[key])return TX[key];const c=h('canvas',{width:256,height:256}),x=c.getContext('2d'),R_=rng(key);x.fillStyle=`rgb(${rgb})`;x.fillRect(0,0,256,256);
 for(let i=0;i<1400;i++){const l=(R_()-.5)*90,px=R_()*256,py=R_()*256,r=2+R_()*4;x.fillStyle=`rgb(${rgb.map(v=>clamp(v+l,0,255)|0)})`;x.beginPath();x.ellipse(px,py,r,r*.8,R_()*3,0,7);x.fill();x.strokeStyle='rgba(0,0,0,.25)';x.stroke()}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return TX[key]=t}
function layerMesh(S,shape,bp,y1,y2,mat,seg,cap){let m;const hh=y2-y1;
 if(shape==='square'){m=new THREE.Mesh(new THREE.BoxGeometry(S-.02,hh,S-.02),mat);m.position.y=y1+hh/2}
 else if(shape==='round'){m=new THREE.Mesh(new THREE.CylinderGeometry(S/2-.01,S/2-.01,hh,seg),mat);m.position.y=y1+hh/2}
 else{const p=[];for(let k=0;k<=6;k++){const y=y1+hh*k/6;p.push(new THREE.Vector2(bowlR(bp.pts,y)*.995,y))}m=new THREE.Group();m.add(new THREE.Mesh(new THREE.LatheGeometry(p,seg),mat));
  if(cap){const c=new THREE.Mesh(new THREE.CircleGeometry(p[p.length-1].x,seg),mat);c.rotation.x=-Math.PI/2;c.position.y=y2;m.add(c)}}
 m.traverse(o=>{if(o.isMesh)o.receiveShadow=true});return m}
function build3D(){const{root,renderer}=R3,S=SP(),q=quality,seg=[24,48,64][q],shape=P.shape,bowl=shape==='bowl',bp=bowl?bowlGeom(S):null,Hh=bowl?bp.H:S*.75;
 root.traverse(o=>{o.geometry&&o.geometry.dispose()});root.clear();R3.pid=P.id;R3.lk=lk();R3.N=[32,48,64][q];
 renderer.setPixelRatio([1,Math.min(devicePixelRatio,1.5),Math.min(devicePixelRatio,2)][q]);renderer.shadowMap.enabled=q>0;
 R3.env=R3.env||(q?makeEnv(renderer):null);
 const glass=q?new THREE.MeshPhysicalMaterial({color:0xeaf5f5,transparent:true,opacity:q===2?.2:.17,roughness:.02,clearcoat:1,envMap:R3.env,envMapIntensity:look.night?.2:1,side:THREE.DoubleSide,depthWrite:false}):new THREE.MeshLambertMaterial({color:0xcfe3e6,transparent:true,opacity:.12,side:THREE.DoubleSide,depthWrite:false});R3.glass=glass;
 const rimM=new THREE.LineBasicMaterial({color:0x8fa89f}),pts=[],bRad=bowl?bp.pts[0].x:S/2;
 const base=new THREE.Mesh(shape==='square'?new THREE.BoxGeometry(S+1,.4,S+1):new THREE.CylinderGeometry(bRad+.5,bRad+.5,.4,seg),new THREE.MeshStandardMaterial({color:0xe4e2da,roughness:.8}));base.position.y=-.2;base.receiveShadow=true;root.add(base);
 if(q){const sh=new THREE.Mesh(new THREE.PlaneGeometry(S*5,S*5),new THREE.ShadowMaterial({opacity:.22}));sh.rotation.x=-Math.PI/2;sh.position.y=-.41;sh.receiveShadow=true;root.add(sh);R3.catcher=sh}else R3.catcher=null;
 if(bowl){root.add(new THREE.Mesh(new THREE.LatheGeometry(bp.pts,seg),glass));const rt=bp.pts[bp.pts.length-1].x;for(let i=0;i<seg;i++){const a=i/seg*6.283;pts.push(new THREE.Vector3(Math.cos(a)*rt,Hh,Math.sin(a)*rt))}}
 else if(shape==='round'){const w=new THREE.Mesh(new THREE.CylinderGeometry(S/2,S/2,Hh,seg,1,true),glass);w.position.y=Hh/2;root.add(w);for(let i=0;i<seg;i++){const a=i/seg*6.283;pts.push(new THREE.Vector3(Math.cos(a)*S/2,Hh,Math.sin(a)*S/2))}}
 else{[0,Math.PI/2,Math.PI,-Math.PI/2].forEach(a=>{const w=new THREE.Mesh(new THREE.PlaneGeometry(S,Hh),glass);w.position.set(Math.sin(a)*S/2,Hh/2,Math.cos(a)*S/2);w.rotation.y=a;root.add(w)});
  [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([x,z])=>pts.push(new THREE.Vector3(x*S/2,Hh,z*S/2)))}
 root.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),rimM));
 const T=[0,.06,.1,.16][P.layer|0]*S;
 if(q){const nd=q===2?260:120,im=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshPhysicalMaterial({color:0xffffff,transparent:true,opacity:.3,roughness:0,envMap:R3.env,envMapIntensity:1.2,depthWrite:false}),nd),R=rng(P.id+'d'),dm=new THREE.Object3D();
  for(let k=0;k<nd;k++){const y=T+.4+R()*Math.max(.1,Hh*.88-T-.4),a=R()*6.283;let x,z;
   if(bowl){const rr=bowlR(bp.pts,y)*.996;x=Math.cos(a)*rr;z=Math.sin(a)*rr}
   else if(shape==='round'){x=Math.cos(a)*S/2*.996;z=Math.sin(a)*S/2*.996}
   else{const side=(R()*4)|0,w=(R()-.5)*S*.96;x=side<2?w:(side===2?1:-1)*S/2*.996;z=side<2?(side?1:-1)*S/2*.996:w}
   const s=S/12*(.03+R()*.07);dm.position.set(x,y,z);dm.lookAt(0,y,0);dm.scale.set(s,s*(1+R()*.6),s*.45);dm.updateMatrix();im.setMatrixAt(k,dm.matrix)}
  im.instanceMatrix.needsUpdate=true;root.add(im)}
 if(T>0){const gh=T*.55,rep=Math.max(2,Math.round(S/2)),gt=pebbleTex(GC[P.gravel||'black']).clone(),st=tex('soil').clone();gt.needsUpdate=st.needsUpdate=true;gt.repeat.set(rep,1);st.repeat.set(rep,1);
  const gmt=new THREE.MeshStandardMaterial({map:gt,bumpMap:gt,bumpScale:q?3:0,roughness:.9,side:THREE.DoubleSide}),smt=new THREE.MeshStandardMaterial({color:0x6b5646,map:st,bumpMap:st,bumpScale:q?2:0,roughness:1,side:THREE.DoubleSide});
  root.add(layerMesh(S,shape,bp,0,gh,gmt,seg,false),layerMesh(S,shape,bp,gh,T,smt,seg,true))}
 const f=bowl?bowlR(bp.pts,T)/(S/2):1,land=new THREE.Group();land.position.y=T+.003;land.scale.set(f,1,f);R3.land=land;R3.skirt=null;root.add(land);
 const N=R3.N,gg=new THREE.PlaneGeometry(S,S,N,N);gg.rotateX(-Math.PI/2);R3.gg=gg;R3.hv=new Float32Array((N+1)*(N+1));
 R3.tex=new THREE.CanvasTexture(paintCv);R3.tex.anisotropy=4;R3.bumpTex=new THREE.CanvasTexture(bumpCv);
 const gm=new THREE.Mesh(gg,new THREE.MeshStandardMaterial({map:R3.tex,alphaTest:.5,roughness:1,bumpMap:R3.bumpTex,bumpScale:q?3:0}));gm.castShadow=gm.receiveShadow=true;land.add(gm);
 R3.tufts=new THREE.Group();land.add(R3.objs,R3.tufts);
 const hemi=new THREE.HemisphereLight(0xffffff,0xb9b6a8,.8),sun=new THREE.DirectionalLight(0xffffff,1),lamp=new THREE.PointLight(0xffc98a,1,S*4);
 sun.castShadow=q>0;sun.shadow.mapSize.set(q===2?2048:1024,q===2?2048:1024);const sc=sun.shadow.camera;sc.left=sc.bottom=-S*1.4;sc.right=sc.top=S*1.4;sc.near=.5;sc.far=S*6;sun.shadow.bias=-.0005;
 R3.L={hemi,sun,lamp};root.add(hemi,sun,lamp)}
function sync3D(){if(!R3)return;renderPaint();R3.tex.needsUpdate=true;R3.bumpTex.needsUpdate=true;const N=R3.N,W=N+1,S=SP(),k=S/10,pos=R3.gg.attributes.position,hv=R3.hv;
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){let s=0;const cx=Math.round(i*G/N),cy=Math.round(j*G/N);
  for(const dx of[-1,0])for(const dy of[-1,0]){const ci=clamp(cy+dy,0,G-1)*G+clamp(cx+dx,0,G-1),m=P.grid[ci];if(m)s+=MATS[m-1].h*k+P.hgt[ci]*S/300}
  hv[j*W+i]=s/4}
 for(let p=0;p<(quality?2:1);p++){const c=hv.slice();for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)hv[j*W+i]=(c[j*W+i]*4+c[j*W+Math.max(i-1,0)]+c[j*W+Math.min(i+1,N)]+c[Math.max(j-1,0)*W+i]+c[Math.min(j+1,N)*W+i])/8}
 for(let n=0;n<hv.length;n++)pos.setY(n,hv[n]);
 pos.needsUpdate=true;R3.gg.computeVertexNormals();buildSkirt();
 R3.tufts.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});R3.tufts.clear();addTufts();R3.objs.clear();P.objs.forEach(o=>R3.objs.add(mesh3D(o)));dirty3=false}
function buildSkirt(){if(R3.skirt){R3.land.remove(R3.skirt);R3.skirt.geometry.dispose();R3.skirt.material.dispose()}
 const S=SP(),sq=P.shape==='square',M=sq?160:96,pos=[],col=[],uv=[],idx=[];
 for(let i=0;i<M;i++){let x,z;if(sq){const t=i/M*4,e=Math.floor(t),a=(t-e-.5)*S*.995,b=S/2*.995;[x,z]=[[a,-b],[b,a],[-a,b],[-b,-a]][e]}else{const a=i/M*6.283;x=Math.cos(a)*S/2*.995;z=Math.sin(a)*S/2*.995}
  const u=x/S+.5,v=z/S+.5,m=P.grid[clamp((v*G)|0,0,G-1)*G+clamp((u*G)|0,0,G-1)],hh=m?Math.max(hAt(u,v),0):0,c=m===4?[1,.95,.85]:m===6?[.9,.6,.4]:m===5?[.55,.45,.4]:[.78,.6,.48];
  pos.push(x,-.02,z,x,hh,z);col.push(...c,...c);uv.push(i/M*S*.5,0,i/M*S*.5,Math.max(hh,.01)*.5)}
 for(let i=0;i<M;i++){const a=i*2,b=((i+1)%M)*2;idx.push(a,b,a+1,b,b+1,a+1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const t=tex('soil').clone();t.needsUpdate=true;
 R3.skirt=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:t,vertexColors:true,roughness:1,side:THREE.DoubleSide}));R3.skirt.receiveShadow=true;R3.land.add(R3.skirt)}
function hAt(x,y){const N=R3.N,fx=clamp(x,0,1)*N,fy=clamp(y,0,1)*N,i=Math.min(N-1,fx|0),j=Math.min(N-1,fy|0),tx=fx-i,ty=fy-j,v=(a,b)=>R3.hv[b*(N+1)+a];
 return(v(i,j)*(1-tx)+v(i+1,j)*tx)*(1-ty)+(v(i,j+1)*(1-tx)+v(i+1,j+1)*tx)*ty}
function mesh3D(o){const d=OB[o.t],S=SP(),R=rng(o.id),g=new THREE.Group(),std=c=>new THREE.MeshStandardMaterial({color:c,roughness:.95});
 if(d.cat==='stone'){const geo=new THREE.IcosahedronGeometry(d.r,quality?3:2),p=geo.attributes.position,a=R()*9,b=R()*9,c=R()*9;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=1+.14*Math.sin(x*2.6+a)*Math.cos(y*2.2+b)+.1*Math.sin(z*3.3+c)+.04*Math.sin(x*8+c)*Math.sin(z*7+a);p.setXYZ(i,x*n,y*n*.62,z*n)}
  const cl=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const kk=1-.55*clamp((-.02-p.getY(i)/d.r)/.3,0,1);cl[i*3]=kk*.95;cl[i*3+1]=kk;cl[i*3+2]=kk*.85}geo.setAttribute('color',new THREE.BufferAttribute(cl,3));geo.computeVertexNormals();const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:d.col,vertexColors:true,roughness:.9,map:tex('stone'),bumpMap:tex('stone'),bumpScale:quality?4:0}));m.position.y=d.r*.3;g.add(m)}
 else if(o.t==='wd3'){const L=d.r,wm=woodMat(d.col),mk=(p,rad)=>new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(v=>new THREE.Vector3(...v))),quality?32:20,rad,quality?10:7),wm);
  g.add(mk([[-L,.25,0],[-L*.5,1,.2],[-L*.1,2,-.1],[L*.45,3.2,.1],[L,4.2,0]],.32),mk([[-L*.55,.9,.2],[-L*.8,1.8,.5],[-L*.9,2.6,.4]],.17),mk([[-L*.1,2,-.1],[L*.2,2.3,-.7],[L*.45,2.1,-1.2]],.14),mk([[L*.45,3.2,.1],[L*.3,4,.3]],.1))}
 else if(d.cat==='wood'){const L=d.r,bd=o.t==='wd2'?.5:.08,cv=new THREE.CatmullRomCurve3([[-L,.12,0],[-L/3,.2+bd*.4,bd*.3],[L/3,.2+bd*.5,-bd*.3],[L,.1,0]].map(v=>new THREE.Vector3(...v)));
  const wm=woodMat(d.col);g.add(new THREE.Mesh(new THREE.TubeGeometry(cv,quality?28:18,.13,quality?10:7),wm));
  if(o.t==='wd2'){const br=new THREE.Mesh(new THREE.CylinderGeometry(.04,.08,.7,6),wm);br.position.set(0,.5,0);br.rotation.z=.9;g.add(br)}}
 else if(o.t==='pl1'){const nf=quality?8:5,nl=quality?14:8,im=new THREE.InstancedMesh(new THREE.SphereGeometry(1,5,4),std(d.col),nf*nl*2),dm=new THREE.Object3D();let k=0;im.material.side=THREE.DoubleSide;
  for(let f=0;f<nf;f++){const a=f/nf*6.283+R()*.3,L=d.r*(.8+R()*.4),ca=Math.cos(a),sa=Math.sin(a);
   for(let j=1;j<=nl;j++){const t=j/nl,dist=L*t,y=.3+L*(1.1*t-.9*t*t),ll=(1-t*.75)*.22*d.r/.8;
    for(const sg of[-1,1]){dm.position.set(sa*dist+ca*sg*ll,y,ca*dist-sa*sg*ll);dm.rotation.set(0,a,-sg*.25);dm.scale.set(ll,.012,.04);dm.updateMatrix();im.setMatrixAt(k++,dm.matrix)}}}
  im.instanceMatrix.needsUpdate=true;g.add(im)}
 else if(o.t==='pl2'){const t=new THREE.Mesh(new THREE.CylinderGeometry(.04,.07,.9,6),std('#6b5240'));t.position.y=.45;g.add(t);
  [[.9,.38],[1.15,.3],[.7,.28]].forEach(([y,r],i)=>{const f=new THREE.Mesh(new THREE.SphereGeometry(r,8,6),std(d.col));f.position.set((i-1)*.15,y,(i%2-.5)*.2);g.add(f)})}
 else{for(let i=0;i<14;i++){const c=new THREE.Mesh(new THREE.ConeGeometry(.04,.7,4),std(d.col)),a=R()*6.283,rr=R()*d.r*.6;c.position.set(Math.cos(a)*rr,.3,Math.sin(a)*rr);c.rotation.set((R()-.5)*.6,0,(R()-.5)*.6);g.add(c)}}
 g.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true});if(o.t==='pl1'||o.t==='pl3')g.traverse(m=>{m.castShadow=false});
 const wd=d.cat==='wood',bl=new THREE.Mesh(new THREE.PlaneGeometry(d.r*(wd?(o.t==='wd3'?2.4:4.2):2.8),d.r*(wd?1.6:2.8)),new THREE.MeshBasicMaterial({map:blobTex(),transparent:true,depthWrite:false,opacity:d.cat==='plant'?.28:.5}));bl.rotation.x=-Math.PI/2;bl.position.y=.02;bl.renderOrder=1;g.add(bl);g.scale.setScalar(o.s);
 g.position.set((o.x-.5)*S,hAt(o.x,o.y),(o.y-.5)*S);g.rotation.y=-o.r;return g}
function setLook(){if(!R3)return;const{L}=R3,S=SP(),n=look.night;
 R3.scene.background=null;$('#v3').classList.toggle('night',n);if(R3.glass)R3.glass.envMapIntensity=n?.2:1;
 L.hemi.intensity=n?.6:.75;L.hemi.color.set(n?0x8aa0c8:0xffffff);L.hemi.groundColor.set(n?0x2b323a:0xb9b6a8);
 L.sun.intensity=n?.12:.4;L.sun.color.set(n?0x9bb4e0:0xfff4e0);
 const az=look.az*Math.PI/180,el=look.el*Math.PI/180,D=S*1.8;L.sun.position.set(D*Math.cos(el)*Math.sin(az),D*Math.sin(el),D*Math.cos(el)*Math.cos(az));
 L.lamp.visible=n;L.lamp.position.set(0,S*.9,0);if(R3.catcher)R3.catcher.material.opacity=n?.07:.22;
 $('#dayN').classList.toggle('on',!n);$('#nightN').classList.toggle('on',n);render()}
function shot(){if(!R3)return;const r=R3.renderer,pr=r.getPixelRatio();r.setPixelRatio(Math.max(2,devicePixelRatio));placeCam();R3.scene.background=new THREE.Color(look.night?0x0e1822:0xeef1ea);r.render(R3.scene,R3.camera);
 r.domElement.toBlob(b=>{r.setPixelRatio(pr);resize3D();render();if(!b){toast('画像を作成できませんでした');return}
  const a=h('a',{href:URL.createObjectURL(b),download:(P.name||'terrarium')+'.png'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)},'image/png');R3.scene.background=null}
function setView(v){view=v;$('#work').dataset.v=v;$('#right').dataset.v=v;$$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
 c2.hidden=v!=='2d';$('#v3').hidden=v!=='3d';$$('aside').forEach(a=>a.classList.remove('open'));
 if(v==='3d'&&init3D()){if(R3.pid!==P.id||R3.lk!==lk()){resetView();rebuild3D()}else{if(dirty3)sync3D();resize3D();render()}}
 updUI()}

/* ---- イベント接続 ---- */
$('#btnNew').onclick=()=>{wiz(0);$('#wiz').showModal()};
$('#wizBack').onclick=()=>wiz(Math.max(0,wz.n-1));$('#wizClose').onclick=()=>$('#wiz').close();
$('#btnBack').onclick=closeEditor;$('#btnSave').onclick=()=>save(true);
$('#title').oninput=e=>{P.name=e.target.value.trim()||'名称未設定';scheduleSave()};
$$('.tabs button').forEach(b=>b.onclick=()=>setView(b.dataset.v));
const setTool=t=>{tool=t;sel=[];buildLeft();draw2D();updUI()};
$('#tSel').onclick=()=>setTool({k:'select'});
$('#tErase').onclick=()=>setTool(tool.k==='erase'?{k:'select'}:{k:'erase'});
$('#tHeight').onclick=()=>setTool(tool.k==='height'?{k:'select'}:{k:'height'});
$('#tSmooth').onclick=()=>setTool(tool.k==='smooth'?{k:'select'}:{k:'smooth'});
$('#hs').oninput=e=>{hsv=+e.target.value;$('#hsv').textContent=hsv};
$('#layerSel').onchange=e=>{P.layer=+e.target.value;changed();if(R3)rebuild3D()};
$('#gravSel').onchange=e=>{P.gravel=e.target.value;changed();if(R3)rebuild3D()};
const TUT=[['素材を選んで置く','左の素材一覧から石・流木・植物をタップすると中央に置かれます（PCではキャンバスへドラッグも可）。置いた素材は、ドラッグで移動、角の四角で大きさ、上の丸で回転できます。Shiftを押しながらクリック、または空白をドラッグで囲むと、複数選べます。'],['ブラシで塗る','苔・砂・土は素材を選んでキャンバスをなぞって塗ります。大きさは右のスライダーで変え、消しゴムで消せます。「高く」「低く」で、土台の上に土を盛ったり削ったりできます。'],['元に戻す・やり直す','間違えたら「元に戻す」、戻しすぎたら「やり直す」を押します。PCでは Ctrl+Z / Ctrl+Shift+Z、コピーは Ctrl+C / V、削除は Delete キーも使えます。'],['3D表示','上の「3D表示」で完成イメージを確認できます。ドラッグで回転、ホイールやピンチで拡大・縮小。昼夜や照明の切り替え、画像の保存もできます。']];
let ti=0;
function tut(i){ti=i;$('#tutT').textContent=`${i+1}/${TUT.length} ${TUT[i][0]}`;$('#tutP').textContent=TUT[i][1];$('#tutBack').hidden=i===0;$('#tutNext').textContent=i===TUT.length-1?'はじめる':'次へ'}
function showTut(){tut(0);$('#tut').showModal()}
$('#tutNext').onclick=()=>ti<TUT.length-1?tut(ti+1):$('#tut').close();$('#tutBack').onclick=()=>tut(ti-1);$('#tutSkip').onclick=()=>$('#tut').close();
$('#tut').addEventListener('close',()=>{try{localStorage.setItem('mt:tut','1')}catch{}});
$('#btnHelp').onclick=$('#btnHelp2').onclick=showTut;
$('#bs').oninput=e=>bs=+e.target.value;
$('#bUndo').onclick=$('#dUndo').onclick=undo;$('#bRedo').onclick=$('#dRedo').onclick=redo;
$('#mSimple').onclick=()=>{mode='simple';document.body.dataset.mode=mode;updUI()};$('#mDetail').onclick=()=>{mode='detail';document.body.dataset.mode=mode;updUI()};
$('#dMat').onclick=()=>{$('#right').classList.remove('open');$('#left').classList.toggle('open')};
$('#dSet').onclick=()=>{$('#left').classList.remove('open');$('#right').classList.toggle('open')};
$('#dayN').onclick=()=>{look.night=false;setLook()};$('#nightN').onclick=()=>{look.night=true;setLook()};
$('#lAz').oninput=e=>{look.az=+e.target.value;setLook()};$('#lEl').oninput=e=>{look.el=+e.target.value;setLook()};
$('#qSel').onchange=e=>{quality=+e.target.value;if(R3)rebuild3D()};
$('#vReset').onclick=resetView;$('#vShot').onclick=shot;
addEventListener('beforeunload',()=>save(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden){save(false);flushCloud()}});
$('#btnNotice').onclick=()=>showNotices(false);$('#nClose').onclick=()=>$('#notice').close();$('#notice').addEventListener('close',markRead);
$('#btnList').onclick=()=>$('#cards').scrollIntoView({behavior:'smooth'});
document.body.dataset.mode=mode;renderHome();loadNotices();
let hooked=false;
function hookAuth(){if(hooked||!T())return;hooked=true;T().onAuthChange(u=>{cloudUser=u;cidx=null;cs='';showStatus();if(u)migrateOld().then(syncCloud)})}
// Tsukutta SDKが読み込めなかったときの再試行（広告ブロッカー・通信エラー等で空白になるのを防ぐ）
function loadSdk(manual){const box=$('#login');if(!box||T())return;
 const s=h('script',{src:'https://tsukutta.app/sdk/v1.js?r='+Date.now()});s.setAttribute('data-app-id','b4e89fc6-75b5-4ce9-84c8-c499ee2a2545');
 s.onload=()=>{box.textContent='';box.removeAttribute('data-tsukutta-login-mounted');hookAuth();if(T()&&!box.querySelector('.tsk-login'))T().renderLoginButton(box,{label:'ログイン'})};
 s.onerror=()=>{showSdkRetry();if(manual)toast('Tsukuttaに接続できませんでした。広告ブロッカーなどを確認して、もう一度お試しください。')};
 document.head.append(s)}
function showSdkRetry(){const box=$('#login');if(!box||T()||box.querySelector('button'))return;box.append(h('button',{textContent:'ログインを読み込めませんでした（再試行）',onclick:e=>{e.currentTarget.remove();loadSdk(true)}}))}
hookAuth();
if(!T()){setTimeout(()=>{if(!T())loadSdk(false)},1500)};

