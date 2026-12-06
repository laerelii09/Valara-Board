(function(){
"use strict";
var React=window.React,ReactDOM=window.ReactDOM;
if(!React||!ReactDOM||!window.htm){
  var fallbackRoot=document.getElementById("root");
  if(fallbackRoot)fallbackRoot.textContent="Valara Board konnte nicht geladen werden. Bitte lade die Seite neu.";
  return;
}
var useState=React.useState,useEffect=React.useEffect,useRef=React.useRef,useCallback=React.useCallback;
var html=window.htm.bind(React.createElement);

var KEY="valara.v2";
var MAX_BOARDS=50,MAX_LISTS=40,MAX_CARDS=500,MAX_CHECK=100;
var MAX_NAME=40,MAX_BOARD_NAME=60,MAX_LIST_TITLE=50,MAX_CARD_TITLE=200,MAX_DESC=5000,MAX_CHECK_TEXT=200;
var MAX_IMPORT_BYTES=5*1024*1024;
var DATE_RE=/^\d{4}-\d{2}-\d{2}$/;

var PRIO={
  high:{name:"Hoch",style:{background:"#B23A2A",color:"#FFFFFF"}},
  medium:{name:"Mittel",style:{background:"#D9822B",color:"#3B2818"}},
  low:{name:"Niedrig",style:{background:"#5C7A4D",color:"#FFFFFF"}}
};
var PRIO_KEYS=["high","medium","low"];
var SCENES=[
  {id:"day",name:"Mittag",sw:"#F4D58D"},
  {id:"dusk",name:"Abendrot",sw:"#D9822B"},
  {id:"mist",name:"Morgendunst",sw:"#B7C4A0"}
];
var SCENE_IDS={day:1,dusk:1,mist:1};
var fmt=new Intl.DateTimeFormat("de-CH",{day:"numeric",month:"short"});

function uid(){
  try{
    if(window.crypto&&typeof window.crypto.randomUUID==="function")return window.crypto.randomUUID();
    if(window.crypto&&typeof window.crypto.getRandomValues==="function"){
      var b=new Uint8Array(12);window.crypto.getRandomValues(b);
      var s="";for(var i=0;i<b.length;i++)s+=b[i].toString(16).padStart(2,"0");
      return s;
    }
  }catch(e){}
  return Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10);
}
function clone(v){
  if(typeof window.structuredClone==="function")return window.structuredClone(v);
  return JSON.parse(JSON.stringify(v));
}
function reducedMotion(){
  return !!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}
function str(v,max){return typeof v==="string"?v.slice(0,max):""}
function ymd(d){var m=d.getMonth()+1,x=d.getDate();return d.getFullYear()+"-"+(m<10?"0":"")+m+"-"+(x<10?"0":"")+x}
function parseYmd(s){
  if(typeof s!=="string"||!DATE_RE.test(s))return null;
  var p=s.split("-");
  var y=Number(p[0]),m=Number(p[1]),day=Number(p[2]);
  if(y<1970||y>2100||m<1||m>12||day<1||day>31)return null;
  var d=new Date(Date.UTC(y,m-1,day));
  if(d.getUTCFullYear()!==y||d.getUTCMonth()!==m-1||d.getUTCDate()!==day)return null;
  return {y:y,m:m,day:day,utc:d.getTime()};
}

function newLists(){return [
  {id:uid(),title:"To Do",cards:[]},
  {id:uid(),title:"In Arbeit",cards:[]},
  {id:uid(),title:"Erledigt",cards:[]}]}
function fresh(){var id=uid();return {name:"",scene:"day",activeId:id,boards:[{id:id,name:"Mein Board",lists:newLists()}]}}

function sanitizeData(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  if(!Array.isArray(raw.boards)||!raw.boards.length)return null;
  var usedIds={};
  function safeId(candidate){
    var s=typeof candidate==="string"?candidate.trim().slice(0,80):"";
    if(!s||usedIds[s])s=uid();
    usedIds[s]=1;
    return s;
  }
  var boards=[];
  for(var bi=0;bi<raw.boards.length&&boards.length<MAX_BOARDS;bi++){
    var rb=raw.boards[bi];
    if(!rb||typeof rb!=="object"||Array.isArray(rb))continue;
    var bId=safeId(rb.id);
    var bName=str(rb.name,MAX_BOARD_NAME).trim()||"Mein Board";
    var rLists=Array.isArray(rb.lists)?rb.lists:[];
    var lists=[];
    for(var li=0;li<rLists.length&&lists.length<MAX_LISTS;li++){
      var rl=rLists[li];
      if(!rl||typeof rl!=="object"||Array.isArray(rl))continue;
      var lId=safeId(rl.id);
      var lTitle=str(rl.title,MAX_LIST_TITLE).trim()||"Liste";
      var rCards=Array.isArray(rl.cards)?rl.cards:[];
      var cards=[];
      for(var ci=0;ci<rCards.length&&cards.length<MAX_CARDS;ci++){
        var rc=rCards[ci];
        if(!rc||typeof rc!=="object"||Array.isArray(rc))continue;
        var cId=safeId(rc.id);
        var cTitle=str(rc.title,MAX_CARD_TITLE).trim()||"Ohne Titel";
        var cDesc=str(rc.desc,MAX_DESC);
        var cPrio=typeof rc.prio==="string"&&PRIO[rc.prio]?rc.prio:"";
        var cDue=parseYmd(rc.due)?rc.due:"";
        var rCheck=Array.isArray(rc.check)?rc.check:[];
        var check=[];
        for(var ki=0;ki<rCheck.length&&check.length<MAX_CHECK;ki++){
          var rk=rCheck[ki];
          if(!rk||typeof rk!=="object"||Array.isArray(rk))continue;
          var kText=str(rk.text,MAX_CHECK_TEXT).trim();
          if(!kText)continue;
          check.push({id:safeId(rk.id),text:kText,done:!!rk.done});
        }
        cards.push({id:cId,title:cTitle,desc:cDesc,prio:cPrio,due:cDue,done:!!rc.done,check:check});
      }
      lists.push({id:lId,title:lTitle,cards:cards});
    }
    boards.push({id:bId,name:bName,lists:lists});
  }
  if(!boards.length)return null;
  var activeId=typeof raw.activeId==="string"&&boards.some(function(b){return b.id===raw.activeId})?raw.activeId:boards[0].id;
  var scene=typeof raw.scene==="string"&&SCENE_IDS[raw.scene]?raw.scene:"day";
  var name=str(raw.name,MAX_NAME).trim();
  return {name:name,scene:scene,activeId:activeId,boards:boards};
}

function load(){
  try{
    var raw=localStorage.getItem(KEY);
    if(raw){
      var parsed=JSON.parse(raw);
      var clean=sanitizeData(parsed);
      if(clean)return clean;
    }
  }catch(e){}
  return fresh();
}

function persist(data){
  try{
    localStorage.setItem(KEY,JSON.stringify(data));
    return null;
  }catch(e){
    if(e&&(e.name==="QuotaExceededError"||e.code===22||e.code===1014)){
      return "Der lokale Browserspeicher ist voll. Exportiere am besten ein Backup und lösche alte Karten.";
    }
    return "Änderungen konnten nicht im Browser gespeichert werden (z. B. Privatmodus oder blockierter Speicher).";
  }
}

function downloadJson(obj,filename){
  try{
    var text=typeof obj==="string"?obj:JSON.stringify(obj,null,2);
    var blob=new Blob([text],{type:"application/json;charset=utf-8"});
    var url=URL.createObjectURL(blob);
    var a=document.createElement("a");
    a.href=url;a.download=filename;
    document.body.appendChild(a);a.click();
    document.body.removeChild(a);
    setTimeout(function(){try{URL.revokeObjectURL(url)}catch(e){}},1000);
    return true;
  }catch(e){
    return false;
  }
}

function cur(d){return d.boards.filter(function(b){return b.id===d.activeId})[0]||d.boards[0]}
function dueInfo(due,done){
  var p=parseYmd(due);
  if(!p)return null;
  var now=new Date();
  var tUtc=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  var diff=Math.round((p.utc-tUtc)/864e5);
  var cls="bg-sand2 text-espresso";
  if(done)cls="bg-acacia text-white";else if(diff<0)cls="bg-lion text-white";else if(diff<=1)cls="bg-ocker text-espresso";
  var txt="";
  if(diff===0)txt="Heute";
  else if(diff===1)txt="Morgen";
  else if(diff===-1)txt="Gestern";
  else{
    try{txt=fmt.format(new Date(p.y,p.m-1,p.day))}catch(e){txt=due}
  }
  return {cls:cls,txt:txt};
}

/* ---------- Icons ---------- */
function Icon(p){
  return html`<svg width=${p.size||16} height=${p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    ${p.d.map(function(x,i){return html`<path key=${i} d=${x}/>`})}</svg>`;
}
var D={
  plus:["M12 5v14","M5 12h14"],
  x:["M18 6L6 18","M6 6l12 12"],
  search:["M21 21l-4.3-4.3","M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z"],
  trash:["M3 6h18","M8 6V4h8v2","M19 6l-1 14H6L5 6","M10 11v5","M14 11v5"],
  cal:["M4 5h16v15H4z","M4 10h16","M8 3v4","M16 3v4"],
  text:["M4 7h16","M4 12h16","M4 17h10"],
  list:["M4 6l1.5 1.5L8 5","M4 12l1.5 1.5L8 11","M4 18l1.5 1.5L8 17","M12 6h8","M12 12h8","M12 18h8"],
  image:["M3 5h18v14H3z","M3 16l5-5 4 4 3-3 6 5","M9 9h.01"],
  pencil:["M12 20h9","M16.5 3.5l4 4L8 20l-5 1 1-5z"],
  check:["M5 12.5l4.5 4.5L19 7"],
  menu:["M4 7h16","M4 12h16","M4 17h16"],
  download:["M12 3v12","M7 10l5 5 5-5","M4 20h16"],
  upload:["M12 15V3","M7 8l5-5 5 5","M4 20h16"],
  shield:["M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z"],
  grip:["M9 6h.01","M15 6h.01","M9 12h.01","M15 12h.01","M9 18h.01","M15 18h.01"],
  left:["M15 18l-6-6 6-6"],
  right:["M9 18l6-6-6-6"],
  undo:["M9 14L4 9l5-5","M4 9h10a6 6 0 0 1 0 12h-3"]
};

/* ---------- Error Boundary ---------- */
function ErrorBoundary(props){
  React.Component.call(this,props);
  this.state={hasError:false,armedReset:false,backupFailed:false};
}
ErrorBoundary.prototype=Object.create(React.Component.prototype);
ErrorBoundary.prototype.constructor=ErrorBoundary;
ErrorBoundary.getDerivedStateFromError=function(){return {hasError:true}};
ErrorBoundary.prototype.componentDidCatch=function(err,info){
  if(typeof console!=="undefined"&&console.error)console.error("Valara Board ErrorBoundary:",err,info);
};
ErrorBoundary.prototype.render=function(){
  if(!this.state.hasError)return this.props.children;
  var self=this;
  function exportRaw(){
    try{
      var raw=localStorage.getItem(KEY)||"{}";
      var ok=downloadJson(raw,"valara-notfall-backup-"+ymd(new Date())+".json");
      self.setState({backupFailed:!ok});
    }catch(e){
      self.setState({backupFailed:true});
    }
  }
  function resetAll(){
    if(!self.state.armedReset){self.setState({armedReset:true});return}
    try{localStorage.removeItem(KEY)}catch(e){}
    window.location.reload();
  }
  return html`<div className="min-h-full flex items-center justify-center gutter py-8">
    <div className="welcome w-full p-5 flex flex-col gap-4" style=${{maxWidth:"460px"}}>
      <h1 className="fd text-2xl font-extrabold m-0">Hoppla – da ist etwas schiefgelaufen</h1>
      <p className="m-0 text-espresso/80">Deine gespeicherten Daten sind noch im Browser vorhanden. Lade die Seite neu oder sichere zuerst ein Backup.</p>
      ${self.state.backupFailed&&html`<p className="m-0 text-sm font-semibold text-lion">Das Backup konnte leider nicht heruntergeladen werden.</p>`}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick=${function(){window.location.reload()}}>Seite neu laden</button>
        <button type="button" className="btn" onClick=${exportRaw}><${Icon} d=${D.download} size=${15}/>Backup sichern</button>
        <button type="button" className=${"btn btn-danger"+(self.state.armedReset?" armed":"")} onClick=${resetAll}>${self.state.armedReset?"Wirklich zurücksetzen?":"App zurücksetzen"}</button>
      </div>
    </div>
  </div>`;
};

/* ---------- Karte ---------- */
function Card(p){
  var c=p.card,pr=PRIO[c.prio],di=dueInfo(c.due,c.done);
  var doneN=c.check.filter(function(x){return x.done}).length;
  return html`<article className=${"trace rounded-xl p-3 cursor-pointer flex gap-2.5"+(p.dragging?" dragging":"")+(p.fx==="new"?" card-enter":p.fx==="saved"?" card-saved":"")}
      draggable="true" tabIndex="0" data-card=${c.id}
      aria-label=${c.title+(c.done?" (erledigt)":"")+(pr?", Priorität "+pr.name:"")+(di?", fällig "+di.txt:"")+". Enter zum Öffnen, Alt und Pfeiltasten zum Verschieben."}
      onClick=${function(e){if(e.target.closest("button,.grip"))return;p.onOpen(c.id)}}
      onKeyDown=${function(e){
        if(e.target!==e.currentTarget)return;
        if(e.key==="Enter"||e.key===" "){e.preventDefault();p.onOpen(c.id);return}
        if(e.altKey&&(e.key==="ArrowUp"||e.key==="ArrowDown"||e.key==="ArrowLeft"||e.key==="ArrowRight")){
          e.preventDefault();p.onKeyMove(c.id,e.key);
        }
      }}
      onDragStart=${function(e){try{e.dataTransfer.setData("text/plain",c.id);e.dataTransfer.effectAllowed="move"}catch(x){}p.onDragStart(c.id)}}
      onDragEnd=${p.onDragEnd}>
    <button type="button" className=${"tick"+(c.done?" on":"")} aria-label=${c.done?"Als offen markieren":"Als erledigt markieren"} aria-pressed=${c.done} onClick=${function(){p.onToggle(c.id)}}>${c.done&&html`<${Icon} d=${D.check} size=${12}/>`}</button>
    <div className="min-w-0 flex-1 flex flex-col gap-2">
      <p className=${"card-title font-semibold leading-snug break-words m-0"+(c.done?" line-through opacity-60":"")}>${c.title}</p>
      ${(pr||di||c.check.length||c.desc)&&html`<div className="flex flex-wrap items-center gap-1.5">
        ${pr&&html`<span className="text-xs font-bold rounded-full px-2 py-0.5" style=${pr.style}>${pr.name}</span>`}
        ${di&&html`<span className=${"inline-flex items-center gap-1 text-xs font-semibold rounded-full px-2 py-0.5 "+di.cls}><${Icon} d=${D.cal} size=${12}/>${di.txt}</span>`}
        ${c.check.length>0&&html`<span className=${"inline-flex items-center gap-1 text-xs font-semibold rounded-full px-2 py-0.5 tabular-nums "+(doneN===c.check.length?"bg-acacia text-white":"bg-sand2 text-espresso")}><${Icon} d=${D.list} size=${12}/>${doneN}/${c.check.length}</span>`}
        ${c.desc&&html`<span className="inline-flex text-espresso/70" title="Hat eine Beschreibung"><${Icon} d=${D.text} size=${14}/></span>`}
      </div>`}
    </div>
    <div className="grip" title="Ziehen zum Verschieben" aria-hidden="true"
      onPointerDown=${function(e){
        if(e.pointerType==="mouse")return;
        e.preventDefault();e.stopPropagation();
        p.onTouchDragStart(c,e);
      }}><${Icon} d=${D.grip} size=${15}/></div>
  </article>`;
}

/* ---------- Liste ---------- */
function ListCol(p){
  var s=p.list,_a=useState(false),armed=_a[0],setArmed=_a[1];
  var _c=useState(false),composing=_c[0],setComposing=_c[1];
  var _t=useState(""),text=_t[0],setText=_t[1];
  var taRef=useRef(null);
  useEffect(function(){if(composing&&taRef.current)taRef.current.focus()},[composing]);
  var visible=s.cards.filter(p.match);
  var over=p.over&&p.over.listId===s.id?p.over:null;
  function submit(){
    var v=text.trim();if(!v)return;
    p.onAdd(s.id,v);setText("");
    if(taRef.current)taRef.current.focus();
  }
  function dragOver(e){
    if(!p.drag)return;
    e.preventDefault();e.dataTransfer.dropEffect="move";
    var els=[].slice.call(e.currentTarget.querySelectorAll("[data-card]")).filter(function(el){return el.dataset.card!==p.drag});
    var before=null;
    for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(e.clientY<r.top+r.height/2){before=els[i].dataset.card;break}}
    p.setOver(function(o){return(o&&o.listId===s.id&&o.beforeId===before)?o:{listId:s.id,beforeId:before}});
  }
  var items=[];
  visible.forEach(function(c){
    if(over&&over.beforeId===c.id&&p.drag!==c.id)items.push(html`<div key=${"dl"+c.id} className="dropline"></div>`);
    items.push(html`<${Card} key=${c.id} card=${c} dragging=${p.drag===c.id} fx=${p.cardFx&&p.cardFx.id===c.id?p.cardFx.type:""} onOpen=${p.onOpen} onToggle=${p.onToggle} onDragStart=${p.onDragStart} onDragEnd=${p.onDragEnd} onTouchDragStart=${p.onTouchDragStart} onKeyMove=${p.onKeyMove}/>`);
  });
  if(over&&over.beforeId===null)items.push(html`<div key="dlend" className="dropline"></div>`);
  return html`<section className=${"stage rounded-2xl flex flex-col shrink-0 max-h-full"+(over?" drop-target":"")} style=${{width:"min(320px,86vw)"}} aria-label=${s.title} data-list=${s.id}
      onDragOver=${dragOver}
      onDragLeave=${function(e){if(!e.currentTarget.contains(e.relatedTarget))p.setOver(null)}}
      onDrop=${function(e){
        e.preventDefault();
        var dragId=p.drag;
        if(!dragId&&e.dataTransfer){try{dragId=e.dataTransfer.getData("text/plain")}catch(x){}}
        if(dragId)p.onDrop(dragId,p.over?p.over.listId:s.id,p.over?p.over.beforeId:null);
        p.onDragEnd();
      }}>
    <div className="flex items-center gap-1 px-3 pt-3 pb-2">
      <label className="sr-only" htmlFor=${"st-"+s.id}>Name der Liste</label>
      <input id=${"st-"+s.id} className="fd flex-1 min-w-0 bg-transparent font-bold text-[17px] leading-tight rounded-lg px-2 py-1 border border-transparent hover:border-espresso/30 focus:bg-paper focus:border-espresso focus:outline-none"
        defaultValue=${s.title} key=${s.id+":"+s.title} maxLength=${MAX_LIST_TITLE}
        onBlur=${function(e){var v=e.target.value.trim()||"Liste";if(v!==s.title)p.onRename(s.id,v);else if(e.target.value!==s.title)e.target.value=s.title}}
        onKeyDown=${function(e){if(e.key==="Enter")e.target.blur()}}/>
      <span className="text-xs font-bold tabular-nums bg-espresso text-sand rounded-full px-2 py-0.5">${s.cards.length}</span>
      ${p.listCount>1&&html`<button type="button" className="ibtn list-mv" aria-label="Liste nach links verschieben" title="Nach links" disabled=${p.index===0} onClick=${function(){p.onMoveList(s.id,-1)}}><${Icon} d=${D.left} size=${14}/></button>
        <button type="button" className="ibtn list-mv" aria-label="Liste nach rechts verschieben" title="Nach rechts" disabled=${p.index===p.listCount-1} onClick=${function(){p.onMoveList(s.id,1)}}><${Icon} d=${D.right} size=${14}/></button>`}
      <button type="button" className=${"ibtn"+(armed?" !w-auto px-2 text-xs font-bold bg-lion text-white":"")} aria-label="Liste löschen"
        onClick=${function(){if(!s.cards.length||armed){p.onDelete(s.id)}else setArmed(true)}}
        onBlur=${function(){setArmed(false)}}>${armed?"Mit Karten löschen?":html`<${Icon} d=${D.trash} size=${15}/>`}</button>
    </div>
    <div className="flex flex-col gap-2.5 px-3 pb-2 overflow-y-auto min-h-[16px]">
      ${items}
      ${!visible.length&&!over&&html`<p className="text-sm text-espresso/70 m-0 py-2">${p.filtering?"Keine Treffer in dieser Liste.":"Noch keine Karten."}</p>`}
    </div>
    ${composing?html`<div className="px-3 pb-3 flex flex-col gap-2">
        <label className="sr-only" htmlFor=${"nt-"+s.id}>Titel der neuen Karte</label>
        <textarea id=${"nt-"+s.id} ref=${taRef} className="field resize-none" rows="2" maxLength=${MAX_CARD_TITLE} placeholder="Titel der Karte" value=${text}
          onChange=${function(e){setText(e.target.value)}}
          onKeyDown=${function(e){if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();submit()}if(e.key==="Escape"){setComposing(false);setText("")}}}></textarea>
        <div className="flex items-center gap-2"><button type="button" className="btn btn-primary" onClick=${submit}>Karte hinzufügen</button>
          <button type="button" className="ibtn" aria-label="Abbrechen" onClick=${function(){setComposing(false);setText("")}}><${Icon} d=${D.x}/></button></div></div>`
      :html`<button type="button" className="flex items-center gap-2 mx-2 mb-2 px-3 py-2 rounded-xl text-left font-semibold text-espresso/80 hover:bg-espresso/10" onClick=${function(){setComposing(true)}}><${Icon} d=${D.plus}/>Karte hinzufügen</button>`}
  </section>`;
}

/* ---------- Dialog-Rahmen (mit Focus-Trap & Fokus-Wiederherstellung) ---------- */
function Dialog(p){
  var boxRef=useRef(null);
  var closeRef=useRef(p.onClose);
  var closeTimerRef=useRef(null);
  var _cl=useState(false),closing=_cl[0],setClosing=_cl[1];
  closeRef.current=p.onClose;
  var requestClose=useCallback(function(){
    if(closeTimerRef.current)return;
    if(reducedMotion()){closeRef.current();return}
    setClosing(true);
    closeTimerRef.current=setTimeout(function(){closeTimerRef.current=null;closeRef.current()},130);
  },[]);
  useEffect(function(){
    var prev=document.activeElement;
    function getFocusable(){
      if(!boxRef.current)return [];
      return [].slice.call(boxRef.current.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(function(el){return el.offsetParent!==null});
    }
    if(boxRef.current&&!boxRef.current.contains(document.activeElement)){
      var f=getFocusable();
      if(f.length)f[0].focus();
    }
    function k(e){
      if(e.key==="Escape"){e.preventDefault();requestClose();return}
      if(e.key==="Tab"){
        if(!boxRef.current)return;
        var els=getFocusable();
        if(!els.length)return;
        var first=els[0],last=els[els.length-1];
        if(e.shiftKey){
          if(document.activeElement===first||!boxRef.current.contains(document.activeElement)){e.preventDefault();last.focus()}
        }else{
          if(document.activeElement===last||!boxRef.current.contains(document.activeElement)){e.preventDefault();first.focus()}
        }
      }
    }
    document.addEventListener("keydown",k);
    return function(){
      if(closeTimerRef.current){clearTimeout(closeTimerRef.current);closeTimerRef.current=null}
      document.removeEventListener("keydown",k);
      if(prev&&typeof prev.focus==="function"&&document.contains(prev)){
        try{prev.focus()}catch(e){}
      }
    };
  },[requestClose]);
  return html`<div className=${"modal-backdrop fixed inset-0 z-40 overflow-y-auto flex items-start justify-center"+(closing?" is-closing":"")} style=${{background:"rgba(59,40,24,.55)",padding:"max(24px,env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) max(24px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))"}}
      onMouseDown=${function(e){if(e.target===e.currentTarget)requestClose()}}>
    <section ref=${boxRef} role="dialog" aria-modal="true" aria-labelledby=${p.labelId} className="modal-card w-full bg-sand rounded-2xl p-5 flex flex-col gap-4" style=${{maxWidth:p.width||"560px",border:"2px solid #3B2818",boxShadow:"5px 5px 0 #3B2818"}}>
      ${p.children}
    </section></div>`;
}

/* ---------- Karte bearbeiten / anlegen ---------- */
function CardModal(p){
  var ex=p.card;
  var initList=p.lists.filter(function(s){return s.id===p.listId})[0]||p.lists[0];
  var initPos=ex&&initList?initList.cards.findIndex(function(c){return c.id===ex.id}):-1;
  var _d=useState(function(){return ex?{title:ex.title,desc:ex.desc,prio:ex.prio,due:ex.due,listId:p.listId,pos:initPos>=0?initPos:0,check:ex.check.map(function(x){return Object.assign({},x)})}:{title:"",desc:"",prio:"",due:"",listId:p.listId,pos:-1,check:[]}}),d=_d[0],setD=_d[1];
  var _a=useState(false),armed=_a[0],setArmed=_a[1];
  var _e=useState(false),err=_e[0],setErr=_e[1];
  var _n=useState(""),newCk=_n[0],setNewCk=_n[1];
  var tRef=useRef(null);
  useEffect(function(){if(tRef.current)tRef.current.focus()},[]);
  function set(k,v){setD(function(o){var n=Object.assign({},o);n[k]=v;return n})}
  function addCk(){var v=newCk.trim();if(!v||d.check.length>=MAX_CHECK)return;set("check",d.check.concat([{id:uid(),text:v.slice(0,MAX_CHECK_TEXT),done:false}]));setNewCk("")}
  function save(){
    if(!d.title.trim()){setErr(true);if(tRef.current)tRef.current.focus();return}
    var ck=d.check.slice();var v=newCk.trim();if(v&&ck.length<MAX_CHECK)ck.push({id:uid(),text:v.slice(0,MAX_CHECK_TEXT),done:false});
    p.onSave(ex?ex.id:null,{title:d.title.trim().slice(0,MAX_CARD_TITLE),desc:d.desc.slice(0,MAX_DESC),prio:d.prio,due:parseYmd(d.due)?d.due:"",check:ck},d.listId,ex?d.pos:null);
  }
  var targetList=p.lists.filter(function(s){return s.id===d.listId})[0]||p.lists[0];
  var posCount=targetList?(targetList.id===p.listId&&ex?targetList.cards.length:targetList.cards.length+1):1;
  var posOptions=[];
  for(var pi=0;pi<posCount;pi++)posOptions.push(pi);
  var doneN=d.check.filter(function(x){return x.done}).length,pct=d.check.length?Math.round(doneN/d.check.length*100):0;
  var opts=[""].concat(PRIO_KEYS);
  return html`<${Dialog} onClose=${p.onClose} labelId="mt">
      <div className="flex items-center justify-between gap-3">
        <h2 id="mt" className="fd text-2xl font-extrabold m-0">${ex?"Karte bearbeiten":"Neue Karte"}</h2>
        <button type="button" className="ibtn" aria-label="Schliessen" onClick=${p.onClose}><${Icon} d=${D.x} size=${20}/></button>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="f-title" className="lbl">Titel</label>
        <input id="f-title" ref=${tRef} className="field" maxLength=${MAX_CARD_TITLE} value=${d.title} aria-invalid=${err}
          onChange=${function(e){set("title",e.target.value);setErr(false)}}
          onKeyDown=${function(e){if(e.key==="Enter")save()}}/>
        ${err&&html`<p className="m-0 text-sm font-semibold text-lion">Bitte gib der Karte einen Titel.</p>`}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="f-desc" className="lbl">Beschreibung</label>
          ${d.desc.length>4000&&html`<span className="text-xs font-semibold tabular-nums text-espresso/70">${d.desc.length}/${MAX_DESC}</span>`}
        </div>
        <textarea id="f-desc" className="field" rows="4" maxLength=${MAX_DESC} placeholder="Details, Notizen …" value=${d.desc} onChange=${function(e){set("desc",e.target.value)}}></textarea>
      </div>
      <fieldset className="flex flex-col gap-1.5 border-0 p-0 m-0 min-w-0">
        <legend className="lbl mb-1.5 p-0">Priorität</legend>
        <div className="flex flex-wrap gap-2">
          ${opts.map(function(k){var on=d.prio===k,st=k?PRIO[k].style:{background:"#F1E5C6",color:"#3B2818"};
            return html`<button key=${k||"none"} type="button" aria-pressed=${on} onClick=${function(){set("prio",k)}}
              className="prio-pill text-sm font-bold rounded-full px-3 py-1.5 cursor-pointer" style=${Object.assign({},st,{border:"2px solid "+(on?"#3B2818":"transparent"),boxShadow:on?"2px 2px 0 #3B2818":"none",opacity:on?1:.75})}>${k?PRIO[k].name:"Keine"}</button>`})}
        </div>
      </fieldset>
      <div className="grid gap-4" style=${{gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))"}}>
        <div className="flex flex-col gap-1.5 min-w-0"><label htmlFor="f-due" className="lbl">Fällig am</label>
          <input id="f-due" type="date" className="field" value=${d.due} onChange=${function(e){set("due",e.target.value)}}/></div>
        <div className="flex flex-col gap-1.5 min-w-0"><label htmlFor="f-list" className="lbl">Liste</label>
          <select id="f-list" className="field" value=${d.listId} onChange=${function(e){
            var newListId=e.target.value;
            var tl=p.lists.filter(function(s){return s.id===newListId})[0];
            var nextPos=tl?(newListId===p.listId&&ex?Math.max(0,tl.cards.length-1):tl.cards.length):0;
            setD(function(o){return Object.assign({},o,{listId:newListId,pos:nextPos})});
          }}>
            ${p.lists.map(function(s){return html`<option key=${s.id} value=${s.id}>${s.title}</option>`})}</select></div>
        ${ex&&posOptions.length>1&&html`<div className="flex flex-col gap-1.5 min-w-0"><label htmlFor="f-pos" className="lbl">Position</label>
          <select id="f-pos" className="field" value=${Math.min(d.pos,posOptions.length-1)} onChange=${function(e){set("pos",Number(e.target.value))}}>
            ${posOptions.map(function(idx){return html`<option key=${idx} value=${idx}>${idx+1}${idx===0?" (Ganz oben)":idx===posOptions.length-1?" (Ganz unten)":""}</option>`})}</select></div>`}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="lbl m-0">Checkliste${d.check.length?" · "+doneN+"/"+d.check.length:""}</h3>
        ${d.check.length>0&&html`<div className="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct} aria-label="Checklisten-Fortschritt"><i style=${{width:pct+"%"}}></i></div>`}
        ${d.check.map(function(x){return html`<div key=${x.id} className="flex items-center gap-2">
          <input type="checkbox" className="w-[18px] h-[18px] shrink-0" style=${{accentColor:"#5C7A4D"}} checked=${x.done} aria-label=${x.text}
            onChange=${function(e){var v=e.target.checked;set("check",d.check.map(function(y){return y.id===x.id?Object.assign({},y,{done:v}):y}))}}/>
          <span className=${"flex-1 min-w-0 break-words"+(x.done?" line-through opacity-60":"")}>${x.text}</span>
          <button type="button" className="ibtn" aria-label="Eintrag entfernen" onClick=${function(){set("check",d.check.filter(function(y){return y.id!==x.id}))}}><${Icon} d=${D.x} size=${15}/></button></div>`})}
        <div className="flex gap-2"><label className="sr-only" htmlFor="f-ck">Neuer Eintrag</label>
          <input id="f-ck" className="field" maxLength=${MAX_CHECK_TEXT} placeholder="Eintrag hinzufügen" autoComplete="off" value=${newCk}
            onChange=${function(e){setNewCk(e.target.value)}} onKeyDown=${function(e){if(e.key==="Enter"){e.preventDefault();addCk()}}}/>
          <button type="button" className="btn" onClick=${addCk}>Hinzufügen</button></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-espresso/25">
        ${ex?html`<button type="button" className=${"btn btn-danger"+(armed?" armed":"")} onClick=${function(){if(armed)p.onDelete(ex.id);else setArmed(true)}} onBlur=${function(){setArmed(false)}}><${Icon} d=${D.trash} size=${15}/>${armed?"Wirklich löschen?":"Karte löschen"}</button>`:html`<span></span>`}
        <div className="flex gap-2"><button type="button" className="btn" onClick=${p.onClose}>Abbrechen</button><button type="button" className="btn btn-primary" onClick=${save}>${ex?"Speichern":"Karte anlegen"}</button></div>
      </div>
    <//>`;
}

/* ---------- Name ändern ---------- */
function NameModal(p){
  var _n=useState(p.name),v=_n[0],setV=_n[1],ref=useRef(null);
  var _e=useState(false),err=_e[0],setErr=_e[1];
  useEffect(function(){if(ref.current){ref.current.focus();ref.current.select()}},[]);
  function save(){
    var t=v.trim();
    if(!t){setErr(true);if(ref.current)ref.current.focus();return}
    p.onSave(t);
  }
  return html`<${Dialog} onClose=${p.onClose} labelId="nm" width="400px">
    <h2 id="nm" className="fd text-2xl font-extrabold m-0">Wie heisst du?</h2>
    <div className="flex flex-col gap-1.5"><label htmlFor="f-name" className="lbl">Dein Name</label>
      <input id="f-name" ref=${ref} className="field" maxLength=${MAX_NAME} value=${v} aria-invalid=${err} autoComplete="given-name"
        onChange=${function(e){setV(e.target.value);setErr(false)}} onKeyDown=${function(e){if(e.key==="Enter")save()}}/>
      ${err&&html`<p className="m-0 text-sm font-semibold text-lion">Bitte gib deinen Namen ein.</p>`}
    </div>
    <div className="flex justify-end gap-2"><button type="button" className="btn" onClick=${p.onClose}>Abbrechen</button>
      <button type="button" className="btn btn-primary" disabled=${!v.trim()} style=${{opacity:v.trim()?1:.55}} onClick=${save}>Speichern</button></div>
  <//>`;
}

/* ---------- Datenschutz & Info ---------- */
function InfoModal(p){
  return html`<${Dialog} onClose=${p.onClose} labelId="im" width="520px">
    <div className="flex items-center justify-between gap-3">
      <h2 id="im" className="fd text-2xl font-extrabold m-0">Datenschutz & Info</h2>
      <button type="button" className="ibtn" aria-label="Schliessen" onClick=${p.onClose}><${Icon} d=${D.x} size=${20}/></button>
    </div>
    <div className="flex flex-col gap-3 text-sm leading-snug">
      <p className="m-0"><strong>Valara Board</strong> läuft zu 100 % lokal in deinem Browser:</p>
      <ul className="info-list">
        <li><strong>Keine Server-Übertragung:</strong> Deine Boards, Listen und Karten werden ausschliesslich lokal im Browser-Speicher (<code>localStorage</code>) abgelegt.</li>
        <li><strong>Kein Tracking & keine Cookies:</strong> Es werden keine Analyse-Tools, Werbeskripte oder externe Schriftarten nachgeladen.</li>
        <li><strong>Geteilte Geräte:</strong> Nutzt du einen öffentlichen oder geteilten Computer, lösche deine Daten danach über <em>Daten & Info → Alle Daten löschen</em>. Speichere hier keine Passwörter oder streng vertraulichen Daten.</li>
        <li><strong>Datensicherung:</strong> Wenn du Browserdaten löschst oder das Gerät wechselst, gehen lokale Daten verloren. Erstelle regelmässig ein JSON-Backup über <em>Daten & Info → Backup exportieren</em>.</li>
      </ul>
      <div className="pt-3 border-t border-espresso/25 flex flex-col gap-1.5">
        <h3 className="lbl m-0">Tastatur & Touch</h3>
        <p className="m-0 text-espresso/80">Karten mit <span className="kbd">Alt</span> + <span className="kbd">↑</span><span className="kbd">↓</span><span className="kbd">←</span><span className="kbd">→</span> verschieben oder auf Touch-Geräten am Griff-Symbol rechts ziehen.</p>
      </div>
      <div className="pt-3 border-t border-espresso/25 flex flex-col gap-1">
        <h3 className="lbl m-0">Hinweis zum Betrieb</h3>
        <p className="m-0 text-espresso/70">Statische Web-App (Valara Board). Bei öffentlichem Hosting fallen beim jeweiligen Hostinganbieter technisch bedingte Server-Logdaten (z. B. IP-Adresse, Zeitpunkt des Abrufs) an.</p>
      </div>
    </div>
    <div className="flex justify-end"><button type="button" className="btn btn-primary" onClick=${p.onClose}>Verstanden</button></div>
  <//>`;
}

/* ---------- Alle Daten löschen ---------- */
function ResetModal(p){
  return html`<${Dialog} onClose=${p.onClose} labelId="rm" width="440px">
    <div className="flex items-center justify-between gap-3">
      <h2 id="rm" className="fd text-2xl font-extrabold m-0">Alle Daten löschen?</h2>
      <button type="button" className="ibtn" aria-label="Schliessen" onClick=${p.onClose}><${Icon} d=${D.x} size=${20}/></button>
    </div>
    <p className="m-0 text-sm text-espresso/80">Alle Boards, Listen, Karten und dein Name werden dauerhaft aus diesem Browser entfernt. Ideal, wenn du an einem geteilten Computer arbeitest.</p>
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-espresso/25">
      <button type="button" className="btn" onClick=${p.onExport}><${Icon} d=${D.download} size=${15}/>Zuerst Backup sichern</button>
      <div className="flex gap-2">
        <button type="button" className="btn" onClick=${p.onClose}>Abbrechen</button>
        <button type="button" className="btn btn-danger armed" onClick=${p.onConfirm}>Alles löschen</button>
      </div>
    </div>
  <//>`;
}

/* ---------- Hintergrund-Auswahl ---------- */
function SceneMenu(p){
  var _o=useState(false),open=_o[0],setOpen=_o[1];
  var _cl=useState(false),closing=_cl[0],setClosing=_cl[1];
  var ref=useRef(null),timerRef=useRef(null);
  var closeMenu=useCallback(function(){
    if(timerRef.current){clearTimeout(timerRef.current);timerRef.current=null}
    if(reducedMotion()){setOpen(false);setClosing(false);return}
    setClosing(true);
    timerRef.current=setTimeout(function(){timerRef.current=null;setOpen(false);setClosing(false)},125);
  },[]);
  function toggleMenu(){
    if(open&&!closing){closeMenu();return}
    if(timerRef.current){clearTimeout(timerRef.current);timerRef.current=null}
    setClosing(false);setOpen(true);
  }
  useEffect(function(){return function(){if(timerRef.current)clearTimeout(timerRef.current)}},[]);
  useEffect(function(){
    if(!open||closing)return;
    function dn(e){if(ref.current&&!ref.current.contains(e.target))closeMenu()}
    function k(e){if(e.key==="Escape")closeMenu()}
    document.addEventListener("pointerdown",dn);document.addEventListener("keydown",k);
    return function(){document.removeEventListener("pointerdown",dn);document.removeEventListener("keydown",k)};
  },[open,closing,closeMenu]);
  return html`<div ref=${ref} className="relative">
    <button type="button" className="btn" aria-haspopup="true" aria-expanded=${open&&!closing} onClick=${toggleMenu}><${Icon} d=${D.image}/>Hintergrund</button>
    ${open&&html`<div className=${"menu-pop"+(closing?" is-closing":"")}>
      ${SCENES.map(function(s){var on=p.scene===s.id;return html`<button type="button" key=${s.id} className="flex items-center gap-3 rounded-lg px-2 py-2 text-left font-semibold hover:bg-sand2" aria-pressed=${on} onClick=${function(){p.onPick(s.id);closeMenu()}}>
        <span className="w-6 h-6 rounded-full shrink-0" style=${{background:s.sw,border:"2px solid #3B2818"}}></span><span className="flex-1">${s.name}</span>${on&&html`<${Icon} d=${D.check} size=${16}/>`}</button>`})}
    </div>`}
  </div>`;
}

/* ---------- Daten & Info Menü ---------- */
function DataMenu(p){
  var _o=useState(false),open=_o[0],setOpen=_o[1];
  var _cl=useState(false),closing=_cl[0],setClosing=_cl[1];
  var ref=useRef(null),timerRef=useRef(null);
  var closeMenu=useCallback(function(){
    if(timerRef.current){clearTimeout(timerRef.current);timerRef.current=null}
    if(reducedMotion()){setOpen(false);setClosing(false);return}
    setClosing(true);
    timerRef.current=setTimeout(function(){timerRef.current=null;setOpen(false);setClosing(false)},125);
  },[]);
  function toggleMenu(){
    if(open&&!closing){closeMenu();return}
    if(timerRef.current){clearTimeout(timerRef.current);timerRef.current=null}
    setClosing(false);setOpen(true);
  }
  useEffect(function(){return function(){if(timerRef.current)clearTimeout(timerRef.current)}},[]);
  useEffect(function(){
    if(!open||closing)return;
    function dn(e){if(ref.current&&!ref.current.contains(e.target))closeMenu()}
    function k(e){if(e.key==="Escape")closeMenu()}
    document.addEventListener("pointerdown",dn);document.addEventListener("keydown",k);
    return function(){document.removeEventListener("pointerdown",dn);document.removeEventListener("keydown",k)};
  },[open,closing,closeMenu]);
  return html`<div ref=${ref} className="relative">
    <button type="button" className="btn" aria-haspopup="true" aria-expanded=${open&&!closing} onClick=${toggleMenu}><${Icon} d=${D.menu}/>Daten & Info</button>
    ${open&&html`<div className=${"menu-pop"+(closing?" is-closing":"")}>
      <button type="button" className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-left font-semibold hover:bg-sand2" onClick=${function(){closeMenu();p.onExport()}}><${Icon} d=${D.download} size=${15}/>Backup exportieren</button>
      <button type="button" className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-left font-semibold hover:bg-sand2" onClick=${function(){closeMenu();p.onImport()}}><${Icon} d=${D.upload} size=${15}/>Backup importieren</button>
      <div className="menu-sep"></div>
      <button type="button" className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-left font-semibold hover:bg-sand2" onClick=${function(){closeMenu();p.onInfo()}}><${Icon} d=${D.shield} size=${15}/>Datenschutz & Info</button>
      <div className="menu-sep"></div>
      <button type="button" className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-left font-semibold text-lion hover:bg-sand2" onClick=${function(){closeMenu();p.onReset()}}><${Icon} d=${D.trash} size=${15}/>Alle Daten löschen</button>
    </div>`}
  </div>`;
}

/* ---------- Willkommen ---------- */
function Welcome(p){
  var _n=useState(""),name=_n[0],setName=_n[1],ref=useRef(null);
  useEffect(function(){if(ref.current)ref.current.focus()},[]);
  return html`<div className="relative z-[1] min-h-full flex items-center justify-center gutter py-8">
    <form className="welcome w-full" style=${{maxWidth:"460px"}} onSubmit=${function(e){e.preventDefault();var v=name.trim();if(v)p.onDone(v)}}>
      <div className="hdr h-28"></div>
      <div className="px-6 sm:px-8 pb-8 flex flex-col items-center text-center gap-4" style=${{marginTop:"-64px"}}>
        <img src="logo.png" alt="Valara Logo: Giraffe im Fadenkreuz" width="128" height="128" className="rounded-full" style=${{border:"4px solid #FFFBEF",boxShadow:"0 0 0 2px #3B2818,4px 4px 0 2px #3B2818",background:"#fff"}}/>
        <div className="flex flex-col gap-1">
          <p className="m-0 text-xs font-bold tracking-[.2em] uppercase text-ocker">Track. Focus. Master.</p>
          <h1 className="fd m-0 text-4xl font-extrabold leading-none">Willkommen bei Valara Board</h1>
          <p className="m-0 mt-2 text-espresso/80">Plane Aufgaben mit Boards, Listen und Karten. Ohne Login, deine Daten bleiben zu 100 % in diesem Browser.</p>
        </div>
        <div className="w-full flex flex-col gap-1.5 text-left">
          <label htmlFor="w-name" className="lbl">Wie heisst du?</label>
          <input id="w-name" ref=${ref} className="field text-lg" maxLength=${MAX_NAME} placeholder="Dein Vorname" autoComplete="given-name" value=${name} onChange=${function(e){setName(e.target.value)}}/>
        </div>
        <button type="submit" className="btn btn-primary w-full justify-center text-lg py-2.5" disabled=${!name.trim()} style=${{opacity:name.trim()?1:.55}}>Los geht’s</button>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button type="button" className="footer-link" onClick=${p.onImport}>Backup importieren</button>
          <button type="button" className="footer-link" onClick=${p.onInfo}>Datenschutz & Info</button>
        </div>
      </div>
    </form></div>`;
}

/* ---------- App ---------- */
function App(){
  var _d=useState(load),data=_d[0],setData=_d[1];
  var _q=useState(""),query=_q[0],setQuery=_q[1];
  var _dr=useState(null),drag=_dr[0],setDrag=_dr[1];
  var _o=useState(null),over=_o[0],setOver=_o[1];
  var _td=useState(null),touchDrag=_td[0],setTouchDrag=_td[1];
  var _m=useState(null),modal=_m[0],setModal=_m[1];
  var _nm=useState(false),nameModal=_nm[0],setNameModal=_nm[1];
  var _im=useState(false),infoModal=_im[0],setInfoModal=_im[1];
  var _rm=useState(false),resetModal=_rm[0],setResetModal=_rm[1];
  var _ns=useState(false),addingList=_ns[0],setAddingList=_ns[1];
  var _nn=useState(""),listName=_nn[0],setListName=_nn[1];
  var _ad=useState(false),armedBoard=_ad[0],setArmedBoard=_ad[1];
  var _se=useState(""),storageErr=_se[0],setStorageErr=_se[1];
  var _to=useState(null),toast=_to[0],setToast=_to[1];
  var _tc=useState(false),toastClosing=_tc[0],setToastClosing=_tc[1];
  var _fx=useState(null),cardFx=_fx[0],setCardFx=_fx[1];
  var _sr=useState(""),liveMsg=_sr[0],setLiveMsg=_sr[1];

  var listRef=useRef(null),boardRef=useRef(null),fileRef=useRef(null);
  var latestRef=useRef(data);latestRef.current=data;
  var skipSaveRef=useRef(true),dirtyRef=useRef(false),saveTimerRef=useRef(null);
  var toastTimerRef=useRef(null),toastCloseTimerRef=useRef(null),cardFxTimerRef=useRef(null),dragTimerRef=useRef(null),focusTimerRef=useRef(null),scrollTimerRef=useRef(null);
  var touchRef=useRef(null),touchCleanupRef=useRef(null),overRef=useRef(null);
  overRef.current=over;

  var triggerCardFx=useCallback(function(id,type){
    if(cardFxTimerRef.current)clearTimeout(cardFxTimerRef.current);
    setCardFx({id:id,type:type});
    cardFxTimerRef.current=setTimeout(function(){cardFxTimerRef.current=null;setCardFx(null)},420);
  },[]);

  var dismissToast=useCallback(function(){
    if(toastTimerRef.current){clearTimeout(toastTimerRef.current);toastTimerRef.current=null}
    if(toastCloseTimerRef.current){clearTimeout(toastCloseTimerRef.current);toastCloseTimerRef.current=null}
    if(reducedMotion()){setToast(null);setToastClosing(false);return}
    setToastClosing(true);
    toastCloseTimerRef.current=setTimeout(function(){toastCloseTimerRef.current=null;setToast(null);setToastClosing(false)},150);
  },[]);

  var showToast=useCallback(function(msg,opts){
    if(toastTimerRef.current){clearTimeout(toastTimerRef.current);toastTimerRef.current=null}
    if(toastCloseTimerRef.current){clearTimeout(toastCloseTimerRef.current);toastCloseTimerRef.current=null}
    setToastClosing(false);
    var t={id:uid(),msg:msg,undoData:opts&&opts.undoData||null,isErr:!!(opts&&opts.isErr)};
    setToast(t);
    toastTimerRef.current=setTimeout(function(){toastTimerRef.current=null;dismissToast()},t.undoData?8000:4000);
  },[dismissToast]);

  /* Debounced persistence + flush on pagehide/beforeunload */
  useEffect(function(){
    if(skipSaveRef.current){skipSaveRef.current=false;return}
    dirtyRef.current=true;
    if(saveTimerRef.current)clearTimeout(saveTimerRef.current);
    saveTimerRef.current=setTimeout(function(){
      saveTimerRef.current=null;
      dirtyRef.current=false;
      var err=persist(latestRef.current);
      setStorageErr(err||"");
    },120);
  },[data]);

  useEffect(function(){
    function flush(){
      if(saveTimerRef.current){clearTimeout(saveTimerRef.current);saveTimerRef.current=null}
      if(dirtyRef.current){dirtyRef.current=false;persist(latestRef.current)}
    }
    window.addEventListener("pagehide",flush);
    window.addEventListener("beforeunload",flush);
    return function(){
      flush();
      if(toastTimerRef.current){clearTimeout(toastTimerRef.current);toastTimerRef.current=null}
      if(toastCloseTimerRef.current){clearTimeout(toastCloseTimerRef.current);toastCloseTimerRef.current=null}
      if(cardFxTimerRef.current){clearTimeout(cardFxTimerRef.current);cardFxTimerRef.current=null}
      if(dragTimerRef.current){clearTimeout(dragTimerRef.current);dragTimerRef.current=null}
      if(focusTimerRef.current){clearTimeout(focusTimerRef.current);focusTimerRef.current=null}
      if(scrollTimerRef.current){clearTimeout(scrollTimerRef.current);scrollTimerRef.current=null}
      if(touchCleanupRef.current)touchCleanupRef.current();
      window.removeEventListener("pagehide",flush);
      window.removeEventListener("beforeunload",flush);
    };
  },[]);

  /* Multi-tab synchronization */
  useEffect(function(){
    function onStorage(e){
      if(e.key!==KEY)return;
      if(e.newValue===null){
        skipSaveRef.current=true;
        setData(fresh());
        setModal(null);
        return;
      }
      try{
        var clean=sanitizeData(JSON.parse(e.newValue));
        if(clean){
          skipSaveRef.current=true;
          setData(clean);
          setModal(function(m){
            if(!m||!m.cardId)return m;
            var b=cur(clean);
            var exists=b&&b.lists.some(function(s){return s.cards.some(function(c){return c.id===m.cardId})});
            return exists?m:null;
          });
        }
      }catch(err){}
    }
    window.addEventListener("storage",onStorage);
    return function(){window.removeEventListener("storage",onStorage)};
  },[]);

  useEffect(function(){document.body.setAttribute("data-scene",data.scene)},[data.scene]);
  useEffect(function(){if(addingList&&listRef.current)listRef.current.focus()},[addingList]);

  var mutate=useCallback(function(fn){
    setData(function(prev){var n=clone(prev);fn(n);return n});
  },[]);

  function exportBackup(){
    if(downloadJson(latestRef.current,"valara-board-backup-"+ymd(new Date())+".json")){
      showToast("Backup wurde heruntergeladen.");
    }else{
      showToast("Backup konnte nicht heruntergeladen werden.",{isErr:true});
    }
  }
  function triggerImport(){if(fileRef.current){fileRef.current.value="";fileRef.current.click()}}
  function handleFileImport(e){
    var file=e.target.files&&e.target.files[0];
    if(!file)return;
    if(file.size>MAX_IMPORT_BYTES){
      showToast("Datei ist zu gross (max. 5 MB).",{isErr:true});
      return;
    }
    var reader=new FileReader();
    reader.onload=function(){
      try{
        var parsed=JSON.parse(String(reader.result||""));
        var clean=sanitizeData(parsed);
        if(!clean){
          showToast("Ungültiges Backup-Format. Keine Boards gefunden.",{isErr:true});
          return;
        }
        if(!clean.name)clean.name=latestRef.current.name||"Gast";
        var prev=clone(latestRef.current);
        setData(clean);
        setModal(null);
        showToast("Backup importiert.",{undoData:prev.name?prev:null});
      }catch(err){
        showToast("Die Datei konnte nicht als JSON gelesen werden.",{isErr:true});
      }
    };
    reader.onerror=function(){showToast("Fehler beim Lesen der Datei.",{isErr:true})};
    reader.readAsText(file,"utf-8");
  }
  function confirmReset(){
    try{localStorage.removeItem(KEY)}catch(e){}
    if(saveTimerRef.current){clearTimeout(saveTimerRef.current);saveTimerRef.current=null}
    dirtyRef.current=false;
    skipSaveRef.current=true;
    setData(fresh());
    setResetModal(false);setModal(null);setNameModal(false);setQuery("");setStorageErr("");
    showToast("Alle Daten wurden aus diesem Browser gelöscht.");
  }

  /* Move card (used by mouse DnD, touch DnD & keyboard) */
  var moveCard=useCallback(function(id,toList,beforeId){
    mutate(function(n){
      var b=cur(n),card=null;
      for(var i=0;i<b.lists.length&&!card;i++){
        var j=b.lists[i].cards.findIndex(function(c){return c.id===id});
        if(j>=0)card=b.lists[i].cards.splice(j,1)[0];
      }
      if(!card)return;
      var to=b.lists.filter(function(s){return s.id===toList})[0];
      if(!to)return;
      var idx=beforeId?to.cards.findIndex(function(c){return c.id===beforeId}):-1;
      if(idx<0)idx=to.cards.length;
      to.cards.splice(idx,0,card);
    });
  },[mutate]);

  /* Touch / Pointer Drag & Drop */
  function startTouchDrag(card,e){
    if(touchCleanupRef.current)touchCleanupRef.current();
    var pointerId=e.pointerId;
    var state={id:card.id,title:card.title,x:e.clientX,y:e.clientY};
    touchRef.current=state;
    setTouchDrag(state);
    setDrag(card.id);

    function hitTest(cx,cy){
      var listEls=[].slice.call(document.querySelectorAll("[data-list]"));
      var target=null;
      for(var i=0;i<listEls.length;i++){
        var r=listEls[i].getBoundingClientRect();
        if(cx>=r.left&&cx<=r.right&&cy>=r.top&&cy<=r.bottom){target=listEls[i];break}
      }
      if(!target){setOver(null);return}
      var listId=target.dataset.list;
      var cards=[].slice.call(target.querySelectorAll("[data-card]")).filter(function(el){return el.dataset.card!==card.id});
      var before=null;
      for(var j=0;j<cards.length;j++){
        var cr=cards[j].getBoundingClientRect();
        if(cy<cr.top+cr.height/2){before=cards[j].dataset.card;break}
      }
      setOver(function(o){return(o&&o.listId===listId&&o.beforeId===before)?o:{listId:listId,beforeId:before}});
    }
    function onMove(ev){
      if(!touchRef.current||ev.pointerId!==pointerId)return;
      ev.preventDefault();
      var cx=ev.clientX,cy=ev.clientY;
      touchRef.current={id:card.id,title:card.title,x:cx,y:cy};
      setTouchDrag(touchRef.current);
      if(boardRef.current){
        var br=boardRef.current.getBoundingClientRect();
        if(cx<br.left+48)boardRef.current.scrollLeft-=14;
        else if(cx>br.right-48)boardRef.current.scrollLeft+=14;
      }
      hitTest(cx,cy);
    }
    function detach(){
      window.removeEventListener("pointermove",onMove);
      window.removeEventListener("pointerup",onUp);
      window.removeEventListener("pointercancel",onCancel);
      window.removeEventListener("blur",onCancel);
      if(touchCleanupRef.current===detach)touchCleanupRef.current=null;
    }
    function finish(commit){
      detach();
      if(commit&&touchRef.current&&overRef.current){
        moveCard(touchRef.current.id,overRef.current.listId,overRef.current.beforeId);
      }
      touchRef.current=null;
      setTouchDrag(null);
      setDrag(null);
      setOver(null);
    }
    function onUp(ev){if(ev.pointerId!==pointerId)return;finish(true)}
    function onCancel(ev){if(ev&&typeof ev.pointerId==="number"&&ev.pointerId!==pointerId)return;finish(false)}
    touchCleanupRef.current=detach;
    window.addEventListener("pointermove",onMove,{passive:false});
    window.addEventListener("pointerup",onUp);
    window.addEventListener("pointercancel",onCancel);
    window.addEventListener("blur",onCancel);
  }

  var hiddenImportInput=html`<input ref=${fileRef} type="file" accept="application/json,.json" className="sr-only" aria-hidden="true" tabIndex="-1" onChange=${handleFileImport}/>`;

  if(!data.name){
    return html`${hiddenImportInput}
      <${Welcome} onDone=${function(v){mutate(function(n){n.name=v})}} onImport=${triggerImport} onInfo=${function(){setInfoModal(true)}}/>
      ${infoModal&&html`<${InfoModal} onClose=${function(){setInfoModal(false)}}/>`}
      ${toast&&html`<div key=${toast.id} className=${"toast"+(toast.isErr?" toast-err":"")+(toastClosing?" is-closing":"")} role="status" aria-live="polite">
        <span>${toast.msg}</span>
        <button type="button" className="ibtn" style=${{color:"inherit"}} aria-label="Hinweis schliessen" onClick=${dismissToast}><${Icon} d=${D.x} size=${15}/></button>
      </div>`}`;
  }

  var board=cur(data),lists=board.lists;
  var q=query.trim().toLowerCase();
  function match(c){
    if(!q)return true;
    var pr=PRIO[c.prio]?PRIO[c.prio].name:"";
    var ck=c.check.map(function(x){return x.text}).join(" ");
    return (c.title+" "+c.desc+" "+pr+" "+ck).toLowerCase().indexOf(q)>=0;
  }
  var total=0,doneN=0,shown=0;
  lists.forEach(function(s){total+=s.cards.length;doneN+=s.cards.filter(function(c){return c.done}).length;shown+=s.cards.filter(match).length});
  var pct=total?Math.round(doneN/total*100):0;

  function endDrag(){
    if(dragTimerRef.current){clearTimeout(dragTimerRef.current);dragTimerRef.current=null}
    setDrag(null);setOver(null);
  }
  function startDrag(id){
    if(dragTimerRef.current)clearTimeout(dragTimerRef.current);
    dragTimerRef.current=setTimeout(function(){dragTimerRef.current=null;setDrag(id)},0);
  }

  function handleKeyMove(cardId,key){
    var fromListIdx=-1,fromCardIdx=-1;
    for(var i=0;i<lists.length;i++){
      var j=lists[i].cards.findIndex(function(c){return c.id===cardId});
      if(j>=0){fromListIdx=i;fromCardIdx=j;break}
    }
    if(fromListIdx<0)return;
    var msg="";
    if(key==="ArrowUp"&&fromCardIdx>0){
      mutate(function(n){
        var cs=cur(n).lists[fromListIdx].cards;
        var item=cs.splice(fromCardIdx,1)[0];
        cs.splice(fromCardIdx-1,0,item);
      });
      msg="Karte nach oben verschoben.";
    }else if(key==="ArrowDown"&&fromCardIdx<lists[fromListIdx].cards.length-1){
      mutate(function(n){
        var cs=cur(n).lists[fromListIdx].cards;
        var item=cs.splice(fromCardIdx,1)[0];
        cs.splice(fromCardIdx+1,0,item);
      });
      msg="Karte nach unten verschoben.";
    }else if(key==="ArrowLeft"&&fromListIdx>0){
      var leftName=lists[fromListIdx-1].title;
      mutate(function(n){
        var b=cur(n);
        var item=b.lists[fromListIdx].cards.splice(fromCardIdx,1)[0];
        b.lists[fromListIdx-1].cards.push(item);
      });
      msg="Karte in Liste "+leftName+" verschoben.";
    }else if(key==="ArrowRight"&&fromListIdx<lists.length-1){
      var rightName=lists[fromListIdx+1].title;
      mutate(function(n){
        var b=cur(n);
        var item=b.lists[fromListIdx].cards.splice(fromCardIdx,1)[0];
        b.lists[fromListIdx+1].cards.push(item);
      });
      msg="Karte in Liste "+rightName+" verschoben.";
    }
    if(msg){
      setLiveMsg(msg);
      if(focusTimerRef.current)clearTimeout(focusTimerRef.current);
      focusTimerRef.current=setTimeout(function(){
        focusTimerRef.current=null;
        var els=document.querySelectorAll("[data-card]");
        for(var k=0;k<els.length;k++){
          if(els[k].dataset.card===cardId){els[k].focus();break}
        }
      },20);
    }
  }

  function addCard(listId,title){
    var newId=uid();
    mutate(function(n){
      var s=cur(n).lists.filter(function(x){return x.id===listId})[0];
      if(s&&s.cards.length<MAX_CARDS)s.cards.push({id:newId,title:title.slice(0,MAX_CARD_TITLE),desc:"",prio:"",due:"",done:false,check:[]});
    });
    triggerCardFx(newId,"new");
  }
  function openNewCardModal(){
    if(!lists.length){
      var newId=uid();
      mutate(function(n){cur(n).lists.push({id:newId,title:"To Do",cards:[]})});
      setModal({cardId:null,listId:newId});
      return;
    }
    setModal({cardId:null,listId:lists[0].id});
  }
  function toggleDone(id){
    mutate(function(n){cur(n).lists.forEach(function(s){s.cards.forEach(function(c){if(c.id===id)c.done=!c.done})})});
  }
  function saveCard(id,patch,listId,pos){
    var targetId=id||uid();
    mutate(function(n){
      var b=cur(n);
      if(!b.lists.length)b.lists.push({id:uid(),title:"To Do",cards:[]});
      if(!id){
        var s=b.lists.filter(function(x){return x.id===listId})[0]||b.lists[0];
        if(s&&s.cards.length<MAX_CARDS)s.cards.push(Object.assign({id:targetId,done:false},patch));
        return;
      }
      for(var i=0;i<b.lists.length;i++){
        var j=b.lists[i].cards.findIndex(function(c){return c.id===id});
        if(j>=0){
          Object.assign(b.lists[i].cards[j],patch);
          var c=b.lists[i].cards.splice(j,1)[0];
          var to=b.lists.filter(function(x){return x.id===listId})[0]||b.lists[i];
          var idx=typeof pos==="number"&&pos>=0?Math.min(pos,to.cards.length):to.cards.length;
          to.cards.splice(idx,0,c);
          return;
        }
      }
    });
    setModal(null);
    triggerCardFx(targetId,id?"saved":"new");
  }
  function deleteCard(id){
    var prev=clone(latestRef.current);
    mutate(function(n){cur(n).lists.forEach(function(s){s.cards=s.cards.filter(function(c){return c.id!==id})})});
    setModal(null);
    showToast("Karte gelöscht.",{undoData:prev});
  }
  function deleteList(id){
    var prev=clone(latestRef.current);
    mutate(function(n){var b=cur(n);b.lists=b.lists.filter(function(x){return x.id!==id})});
    showToast("Liste gelöscht.",{undoData:prev});
  }
  function moveList(id,dir){
    mutate(function(n){
      var ls=cur(n).lists;
      var i=ls.findIndex(function(x){return x.id===id});
      var j=i+dir;
      if(i<0||j<0||j>=ls.length)return;
      var item=ls.splice(i,1)[0];
      ls.splice(j,0,item);
    });
  }
  function findCard(id){
    for(var i=0;i<lists.length;i++){var c=lists[i].cards.filter(function(x){return x.id===id})[0];if(c)return {card:c,listId:lists[i].id}}
    return null;
  }
  function openCard(id){var f=findCard(id);if(f)setModal({cardId:id,listId:f.listId})}
  function addList(){
    var v=listName.trim();if(!v){if(listRef.current)listRef.current.focus();return}
    if(lists.length>=MAX_LISTS){showToast("Maximale Anzahl Listen erreicht.",{isErr:true});return}
    mutate(function(n){cur(n).lists.push({id:uid(),title:v.slice(0,MAX_LIST_TITLE),cards:[]})});
    setListName("");setAddingList(false);
    if(scrollTimerRef.current)clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current=setTimeout(function(){scrollTimerRef.current=null;var b=boardRef.current;if(b)b.scrollLeft=b.scrollWidth},50);
  }
  function onBoardChange(v){
    if(v==="__new"){
      if(data.boards.length>=MAX_BOARDS){showToast("Maximale Anzahl Boards erreicht.",{isErr:true});return}
      mutate(function(n){var id=uid();n.boards.push({id:id,name:"Neues Board",lists:newLists()});n.activeId=id});
    }else mutate(function(n){n.activeId=v});
    setArmedBoard(false);
  }
  function deleteBoard(){
    if(data.boards.length<2)return;
    if(!armedBoard){setArmedBoard(true);return}
    var prev=clone(latestRef.current);
    mutate(function(n){n.boards=n.boards.filter(function(b){return b.id!==n.activeId});n.activeId=n.boards[0].id});
    setArmedBoard(false);
    showToast("Board gelöscht.",{undoData:prev});
  }
  function handleUndo(){
    if(!toast||!toast.undoData)return;
    setData(toast.undoData);
    dismissToast();
    setLiveMsg("Aktion rückgängig gemacht.");
  }
  var modalCard=modal&&modal.cardId?(findCard(modal.cardId)||{}).card:null;

  return html`<div className="flex flex-col h-full relative z-[1]">
    ${hiddenImportInput}
    <div className="sr-only" aria-live="polite" aria-atomic="true">${liveMsg}</div>

    ${storageErr&&html`<div className="banner-warn shrink-0" role="alert">
      <span>${storageErr}</span>
      <div className="flex items-center gap-2">
        <button type="button" className="btn" onClick=${exportBackup}><${Icon} d=${D.download} size=${15}/>Backup sichern</button>
        <button type="button" className="ibtn" style=${{color:"#fff"}} aria-label="Warnung ausblenden" onClick=${function(){setStorageErr("")}}><${Icon} d=${D.x} size=${16}/></button>
      </div>
    </div>`}

    <header className="hdr gutter shrink-0 py-3 border-b-2 border-ocker">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-3 text-sand min-w-0">
          <img src="logo.png" alt="Valara Logo: Giraffe im Fadenkreuz" width="58" height="58" className="rounded-full shrink-0" style=${{border:"2px solid #D9822B",background:"#fff"}}/>
          <div className="leading-none min-w-0">
            <div className="text-[11px] font-bold tracking-[.18em] uppercase text-ocker mb-1">Valara Board</div>
            <button type="button" className="fd group flex items-center gap-2 max-w-full text-left text-[28px] font-extrabold leading-none text-sand bg-transparent border-0 p-0 cursor-pointer" title="Namen ändern" onClick=${function(){setNameModal(true)}}>
              <span className="truncate">Hallo, ${data.name}</span><span className="opacity-0 group-hover:opacity-80 group-focus-visible:opacity-80 text-ocker"><${Icon} d=${D.pencil} size=${15}/></span></button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 ml-auto w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-none" style=${{minWidth:"180px"}}>
            <label htmlFor="search" className="sr-only">Karten suchen</label>
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-espresso/70 pointer-events-none"><${Icon} d=${D.search} size=${16}/></span>
            <input id="search" type="search" className="field !border-sand/0 !bg-sand sm:w-60" style=${{paddingLeft:"36px",paddingRight:query?"34px":"10px"}} placeholder="Karten durchsuchen …" autoComplete="off" value=${query}
              onChange=${function(e){setQuery(e.target.value)}}
              onKeyDown=${function(e){if(e.key==="Escape"&&query){e.stopPropagation();setQuery("")}}}/>
            ${query&&html`<button type="button" className="ibtn search-clr" aria-label="Suche leeren" onClick=${function(){setQuery("")}}><${Icon} d=${D.x} size=${14}/></button>`}
          </div>
          <button type="button" className="btn btn-primary" onClick=${openNewCardModal}><${Icon} d=${D.plus}/>Neue Karte</button>
          <${SceneMenu} scene=${data.scene} onPick=${function(id){mutate(function(n){n.scene=id})}}/>
          <${DataMenu} onExport=${exportBackup} onImport=${triggerImport} onInfo=${function(){setInfoModal(true)}} onReset=${function(){setResetModal(true)}}/>
        </div>
      </div>
    </header>

    <div className="gutter shrink-0 pt-4 pb-3"><div className="glass rounded-2xl px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className="flex items-center gap-2 min-w-0 flex-1 basis-[240px]">
        <label className="sr-only" htmlFor="board-name">Name des Boards</label>
        <input id="board-name" className="fd min-w-0 flex-1 max-w-[360px] bg-transparent font-extrabold text-2xl rounded-lg px-2 py-0.5 -ml-2 border border-transparent hover:border-espresso/30 focus:bg-paper focus:border-espresso focus:outline-none"
          defaultValue=${board.name} key=${board.id+":"+board.name} maxLength=${MAX_BOARD_NAME}
          onBlur=${function(e){var v=e.target.value.trim()||"Mein Board";if(v!==board.name)mutate(function(n){cur(n).name=v});else if(e.target.value!==board.name)e.target.value=board.name}}
          onKeyDown=${function(e){if(e.key==="Enter")e.target.blur()}}/>
      </div>
      <div className="flex items-center gap-2">
        <label className="lbl" htmlFor="board-sel">Board</label>
        <select id="board-sel" className="field !w-auto max-w-[180px]" value=${board.id} onChange=${function(e){onBoardChange(e.target.value)}}>
          ${data.boards.map(function(b){return html`<option key=${b.id} value=${b.id}>${b.name}</option>`})}
          <option value="__new">+ Neues Board</option>
        </select>
        <button type="button" className=${"btn btn-danger"+(armedBoard?" armed":"")} disabled=${data.boards.length<2} style=${{opacity:data.boards.length<2?.45:1}} onClick=${deleteBoard} onBlur=${function(){setArmedBoard(false)}} aria-label="Board löschen"><${Icon} d=${D.trash} size=${15}/>${armedBoard?"Wirklich?":""}</button>
      </div>
      <div className="flex items-center gap-3 basis-full lg:basis-[320px] lg:flex-1 lg:max-w-[400px]">
        <div className="progress flex-1" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct} aria-label="Fortschritt des Boards"><i style=${{width:pct+"%"}}></i></div>
        <span className="text-sm font-bold tabular-nums whitespace-nowrap">${doneN} von ${total} erledigt</span>
      </div>
    </div></div>

    ${q&&html`<p className="gutter shrink-0 m-0 pb-2 text-sm font-bold" role="status"><span className="glass rounded-full px-3 py-1 inline-block">${shown} ${shown===1?"Karte":"Karten"} gefunden</span></p>`}

    <main ref=${boardRef} className="gutter flex-1 min-h-0 flex items-start gap-4 overflow-x-auto overflow-y-hidden pb-4" aria-label="Listen">
      ${lists.map(function(s,idx){return html`<${ListCol} key=${s.id} list=${s} index=${idx} listCount=${lists.length} match=${match} filtering=${!!q}
        drag=${drag} over=${over} setOver=${setOver} cardFx=${cardFx}
        onOpen=${openCard} onToggle=${toggleDone} onDragStart=${startDrag} onDragEnd=${endDrag} onTouchDragStart=${startTouchDrag} onKeyMove=${handleKeyMove} onDrop=${moveCard}
        onAdd=${addCard} onMoveList=${moveList}
        onRename=${function(id,v){mutate(function(n){var t=cur(n).lists.filter(function(x){return x.id===id})[0];if(t)t.title=v})}}
        onDelete=${deleteList}/>`})}
      <div className="shrink-0" style=${{width:"min(320px,86vw)"}}>
        ${addingList?html`<div className="stage rounded-2xl p-3 flex flex-col gap-2">
          <label className="sr-only" htmlFor="new-list">Name der neuen Liste</label>
          <input id="new-list" ref=${listRef} className="field" maxLength=${MAX_LIST_TITLE} placeholder="Name der Liste" autoComplete="off" value=${listName}
            onChange=${function(e){setListName(e.target.value)}}
            onKeyDown=${function(e){if(e.key==="Enter")addList();if(e.key==="Escape"){setAddingList(false);setListName("")}}}/>
          <div className="flex items-center gap-2"><button type="button" className="btn btn-primary" onClick=${addList}>Liste hinzufügen</button>
            <button type="button" className="ibtn" aria-label="Abbrechen" onClick=${function(){setAddingList(false);setListName("")}}><${Icon} d=${D.x}/></button></div></div>`
        :html`<button type="button" className="addlist w-full flex items-center justify-center gap-2 rounded-2xl py-3 font-bold" onClick=${function(){setAddingList(true)}}><${Icon} d=${D.plus}/>${lists.length?"Weitere Liste hinzufügen":"Erste Liste hinzufügen"}</button>`}
      </div>
    </main>

    ${touchDrag&&html`<div className="touch-ghost" style=${{left:touchDrag.x+"px",top:touchDrag.y+"px"}}>${touchDrag.title}</div>`}

    ${modal&&(!modal.cardId||modalCard)&&html`<${CardModal} key=${modal.cardId||"new"} card=${modalCard} listId=${modal.listId} lists=${lists} onClose=${function(){setModal(null)}} onSave=${saveCard} onDelete=${deleteCard}/>`}
    ${nameModal&&html`<${NameModal} name=${data.name} onClose=${function(){setNameModal(false)}} onSave=${function(v){mutate(function(n){n.name=v});setNameModal(false)}}/>`}
    ${infoModal&&html`<${InfoModal} onClose=${function(){setInfoModal(false)}}/>`}
    ${resetModal&&html`<${ResetModal} onClose=${function(){setResetModal(false)}} onExport=${exportBackup} onConfirm=${confirmReset}/>`}

    ${toast&&html`<div key=${toast.id} className=${"toast"+(toast.isErr?" toast-err":"")+(toastClosing?" is-closing":"")} role="status" aria-live="polite">
      <span>${toast.msg}</span>
      ${toast.undoData&&html`<button type="button" className="toast-btn flex items-center gap-1" onClick=${handleUndo}><${Icon} d=${D.undo} size=${14}/>Rückgängig</button>`}
      <button type="button" className="ibtn" style=${{color:"inherit"}} aria-label="Hinweis schliessen" onClick=${dismissToast}><${Icon} d=${D.x} size=${15}/></button>
    </div>`}
  </div>`;
}

var rootEl=document.getElementById("root");
if(rootEl){
  ReactDOM.createRoot(rootEl).render(html`<${ErrorBoundary}><${App}/><//>`);
}

if("serviceWorker" in navigator&&(window.isSecureContext||location.protocol==="https:"||location.hostname==="localhost"||location.hostname==="127.0.0.1")){
  var registerSW=function(){
    navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(function(){});
  };
  if(document.readyState==="complete")registerSW();
  else window.addEventListener("load",registerSW);
}
})();
