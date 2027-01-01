/* 기록을 이 기기의 IndexedDB에 저장한다. 문서 경로: ledger, ledger/months/YYYY-MM */
const Store=(()=>{
  let db,D={};const subs=[];
  const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const bad=e=>({code:e?.name==='QuotaExceededError'?'quota_exceeded':'write_failed'});
  const merge=(a,b)=>{const o={...a};for(const k in b){const v=b[k];o[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k])?o[k]:{},v):v}return o};
  const fire=()=>subs.forEach(f=>f());
  const snap=p=>({id:p.split('/').pop(),exists:p in D,data:()=>D[p],metadata:{fromCache:false}});
  /* 읽기와 쓰기를 한 트랜잭션으로 묶고, 디스크에 남은 뒤에만 성공으로 본다 */
  const write=(p,fn)=>new Promise((ok,no)=>{let next;const t=db.transaction('docs','readwrite',{durability:'strict'}),s=t.objectStore('docs'),g=s.get(p);
    g.onsuccess=()=>{next=fn(g.result);s.put(next,p)};
    t.oncomplete=()=>{D[p]=next;fire();ok()};t.onabort=()=>no(bad(t.error));t.onerror=()=>{}});
  const doc=p=>({path:p,get:async()=>snap(p),set:v=>write(p,()=>v),update:v=>write(p,old=>merge(old||{},v)),
    onSnapshot(f){const g=()=>f(snap(p));subs.push(g);g()},
    collection:n=>({doc:id=>doc(p+'/'+n+'/'+id),onSnapshot(f){const g=()=>f({docs:Object.keys(D).filter(k=>k.startsWith(p+'/'+n+'/')).map(snap)});subs.push(g);g()}})});
  const refresh=async()=>{const s=db.transaction('docs').objectStore('docs'),[k,v]=await Promise.all([req(s.getAllKeys()),req(s.getAll())]);D=Object.fromEntries(k.map((x,i)=>[x,v[i]]));fire()};
  const open=async()=>{const r=indexedDB.open('gagyebu',1);r.onupgradeneeded=()=>r.result.createObjectStore('docs');db=await req(r);await refresh();navigator.storage?.persist?.().catch(()=>{})};
  const dump=()=>structuredClone(D);
  const load=d=>new Promise((ok,no)=>{const t=db.transaction('docs','readwrite'),s=t.objectStore('docs');s.clear();for(const k in d)s.put(d[k],k);t.oncomplete=()=>refresh().then(ok,no);t.onabort=()=>no(bad(t.error))});

  /* 아이폰에서는 공유 창의 ‘파일에 저장’, 그 밖에서는 내려받기 */
  const save=async(name,text,type)=>{const file=new File([text],name,{type});
    if(navigator.canShare?.({files:[file]})&&/iPhone|iPad|Android/.test(navigator.userAgent)){try{await navigator.share({files:[file]});return true}catch(e){if(e?.name==='AbortError')return false}}
    const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);return true};

  /* 불러온 파일은 형식을 확인한 값만 받는다 */
  const str=(v,n)=>typeof v==='string'?v.slice(0,n):'',num=v=>Number.isFinite(v)&&v>=0?Math.min(Math.round(v),99999999999):0;
  const idOk=k=>/^[a-z0-9][a-z0-9-]{0,59}$/i.test(k),obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
  const base=x=>{x=obj(x);const a=num(x.a),c=str(x.c,40);return (x.t==='e'||x.t==='i')&&a&&c?{t:x.t,a,c,p:str(x.p,20)||'카드',m:str(x.m,200)}:null};
  const dateOk=d=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(d);return m&&+m[2]>=1&&+m[2]<=12&&+m[3]>=1&&+m[3]<=new Date(+m[1],+m[2],0).getDate()};
  const fromJson=j=>{if(j?.app!=='gagyebu')throw {msg:'가계부 백업 파일이 아니에요.'};
    const months={},prefs={},P=obj(j.prefs);let count=0;
    for(const [ym,m] of Object.entries(obj(j.months))){if(!/^\d{4}-\d\d$/.test(ym))continue;const items={};
      for(const [id,x] of Object.entries(obj(obj(m).items))){if(!idOk(id))continue;const b=base(x);if(b&&dateOk(x.d)&&x.d.slice(0,7)===ym){items[id]={...b,d:x.d,at:num(x.at)};count++}}
      if(Object.keys(items).length)months[ym]={items}}
    if(num(P.budget))prefs.budget=num(P.budget);if(num(P.startDay)>=1&&num(P.startDay)<=28)prefs.startDay=num(P.startDay);
    const cb=Object.entries(obj(P.catBudget)).filter(([k,v])=>k!=='__proto__'&&num(v)).map(([k,v])=>[k.slice(0,40),num(v)]);if(cb.length)prefs.catBudget=Object.fromEntries(cb);
    for(const k of ['catsE','catsI'])if(Array.isArray(P[k])){const own=obj(D.ledger)[k]||[];prefs[k]=[...new Set([...own,...P[k].map(c=>str(c,12)).filter(Boolean)])]}
    const rec={};for(const [id,x] of Object.entries(obj(P.recurring))){const b=base(x),day=num(x?.day);if(idOk(id)&&b&&day>=1&&day<=31)rec[id]={...b,day,since:/^\d{4}-\d\d$/.test(x.since)?x.since:''}}
    if(Object.keys(rec).length)prefs.recurring=rec;
    return {months,prefs,count}};
  const rows=t=>{const out=[];let r=[],c='',q=false;for(let i=0;i<t.length;i++){const x=t[i];if(q){if(x==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=x}else if(x==='"')q=true;else if(x===','){r.push(c);c=''}else if(x==='\n'){r.push(c);out.push(r);r=[];c=''}else if(x!=='\r')c+=x}if(c||r.length){r.push(c);out.push(r)}return out};
  const hash=s=>{let a=5381,b=52711;for(const c of s){const n=c.codePointAt(0);a=(a*33^n)>>>0;b=(b*31^n)>>>0}return a.toString(36)+b.toString(36)};
  const fromCsv=t=>{const [h,...rs]=rows(t);if(h?.slice(0,4).join()!=='날짜,구분,카테고리,금액')throw {msg:'가계부에서 내보낸 CSV 파일이 아니에요.'};
    const months={},seen={};let count=0;const clean=s=>(s||'').replace(/^'(?=[=+\-@])/,'');
    for(const r of rs){const b=base({t:r[1]==='수입'?'i':r[1]==='지출'?'e':'',a:+String(r[3]).replace(/,/g,''),c:clean(r[2]),p:clean(r[4]),m:clean(r[5])});if(!b||!dateOk(r[0]))continue;
      const k=hash(r.join('|'));seen[k]=(seen[k]||0)+1;(months[r[0].slice(0,7)]??={items:{}}).items['c-'+k+'-'+seen[k]]={...b,d:r[0],at:count};count++}
    return {months,prefs:{},count}};
  const parse=t=>{t=t.replace(/^\ufeff/,'').trim();let r;
    if(t[0]==='{'){let j;try{j=JSON.parse(t)}catch{throw {msg:'파일이 손상됐어요. 다른 백업 파일을 골라 주세요.'}}r=fromJson(j)}else r=fromCsv(t);
    if(!r.count&&!Object.keys(r.prefs).length)throw {msg:'파일에 불러올 내역이 없어요.'};return r};
  return {open,refresh,doc,dump,load,save,parse,meta:k=>D['meta/'+k],setMeta:(k,v)=>write('meta/'+k,()=>v)};
})();
