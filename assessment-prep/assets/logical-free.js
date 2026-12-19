/* Logical reasoning for the StudyStyle assessment-prep UI.
   Built by ../build/build.js into dist/prep/logical-free.js (BANK and SHARED are filled in there).
   Exposes LG.page()  -> HTML of the "Free practice" section (6 questions, Show answer, explanation, Test mode CTA)
           LG.bind()  -> wires that section after the page is drawn
           LG.runTest() -> full-screen Test mode preview (timed, one question at a time, answers only at the end)
           LG.stop()  -> call on every route change (pauses the test clock, removes listeners)
   Wrapped in a function so nothing here can clash with app.js names (NAMES, $, ic ...). */
const LG=(()=>{
const BANK=[{"type":"frames","seed":501,"level":1,"layout":"board","tracks":[{"id":"hex","kind":"ring8","label":"the hexagon"},{"id":"cross","kind":"ring8","label":"the cross"},{"id":"pips","kind":"pips4","label":"the centre dots"},{"id":"hexfill","kind":"fill2","label":"the hexagon's shading"}],"frames":[{"hex":3,"cross":1,"pips":2,"hexfill":0},{"hex":4,"cross":1,"pips":2,"hexfill":1},{"hex":5,"cross":1,"pips":2,"hexfill":0},{"hex":6,"cross":1,"pips":2,"hexfill":1},{"hex":7,"cross":1,"pips":2,"hexfill":0}],"options":[{"v":{"hex":7,"cross":1,"pips":2,"hexfill":1},"mistake":"missed-hex","why":"You left the hexagon where it was in frame 5, but it should have changed.","only":"hex"},{"v":{"hex":0,"cross":1,"pips":1,"hexfill":1},"mistake":"changed-pips","why":"The centre dots should not have changed: it stays fixed.","only":"pips"},{"v":{"hex":0,"cross":3,"pips":2,"hexfill":1},"mistake":"changed-cross","why":"The cross should not have changed: it stays fixed.","only":"cross"},{"v":{"hex":0,"cross":1,"pips":2,"hexfill":1},"mistake":null,"why":""},{"v":{"hex":0,"cross":1,"pips":2,"hexfill":0},"mistake":"missed-hexfill","why":"You left the hexagon's shading where it was in frame 5, but it should have changed.","only":"hexfill"}],"answer":3,"rules":[{"id":"hex","rule":{"t":"step","p":[1]},"text":"The hexagon moves one place clockwise round the edge each frame.","moving":true},{"id":"hexfill","rule":{"t":"step","p":[1]},"text":"The hexagon's shading swaps between solid and hollow each frame.","moving":true}]},{"type":"series","seed":103,"level":1,"frames":[{"arrow":7,"dot":0,"shape":1,"fill":0},{"arrow":1,"dot":0,"shape":1,"fill":2},{"arrow":3,"dot":0,"shape":1,"fill":1},{"arrow":5,"dot":0,"shape":1,"fill":0}],"options":[{"v":{"arrow":7,"dot":0,"shape":1,"fill":0},"mistake":"missed-fill"},{"v":{"arrow":7,"dot":1,"shape":1,"fill":2},"mistake":"changed-dot"},{"v":{"arrow":5,"dot":0,"shape":1,"fill":2},"mistake":"missed-arrow"},{"v":{"arrow":7,"dot":0,"shape":2,"fill":2},"mistake":"changed-shape"},{"v":{"arrow":7,"dot":0,"shape":1,"fill":2},"mistake":null}],"answer":4,"rules":{"arrow":{"type":"constant","a":2},"fill":{"type":"constant","a":2}}},{"type":"odd","seed":203,"level":1,"items":[{"shape":3,"fill":0,"dots":2,"size":0},{"shape":0,"fill":1,"dots":1,"size":1},{"shape":2,"fill":0,"dots":2,"size":1},{"shape":3,"fill":1,"dots":1,"size":0},{"shape":1,"fill":0,"dots":2,"size":0},{"shape":1,"fill":1,"dots":1,"size":0},{"shape":0,"fill":0,"dots":2,"size":1},{"shape":2,"fill":1,"dots":1,"size":1},{"shape":0,"fill":0,"dots":1,"size":0}],"answer":8,"rule":{"A":"fill","B":"dots","map":{"0":2,"1":1}}},{"type":"frames","seed":600,"level":2,"layout":"dial","tracks":[{"id":"pointer","kind":"dir8","label":"the arrow"},{"id":"marker","kind":"corner4","label":"the corner square"},{"id":"sym","kind":"sym3","label":"the bottom symbol"},{"id":"bars","kind":"dots5","label":"the top dots"}],"frames":[{"pointer":7,"marker":2,"sym":2,"bars":5},{"pointer":5,"marker":3,"sym":0,"bars":5},{"pointer":1,"marker":0,"sym":1,"bars":5},{"pointer":7,"marker":1,"sym":2,"bars":5},{"pointer":3,"marker":2,"sym":0,"bars":5}],"options":[{"v":{"pointer":1,"marker":1,"sym":1,"bars":5},"mistake":"went-back-marker","why":"You sent the corner square back to where it was two frames ago.","only":"marker"},{"v":{"pointer":1,"marker":3,"sym":2,"bars":5},"mistake":"went-back-sym","why":"You sent the bottom symbol back to where it was two frames ago.","only":"sym"},{"v":{"pointer":3,"marker":3,"sym":1,"bars":5},"mistake":"missed-pointer","why":"You left the arrow where it was in frame 5, but it should have changed.","only":"pointer"},{"v":{"pointer":1,"marker":3,"sym":1,"bars":4},"mistake":"changed-bars","why":"The top dots should not have changed: it stays fixed.","only":"bars"},{"v":{"pointer":1,"marker":3,"sym":1,"bars":5},"mistake":null,"why":""}],"answer":4,"rules":[{"id":"pointer","rule":{"t":"alt","p":[6,4]},"text":"The arrow turns 90° anticlockwise, then turns to point the opposite way, and keeps alternating.","moving":true},{"id":"marker","rule":{"t":"step","p":[1]},"text":"The corner square moves one corner clockwise each frame.","moving":true},{"id":"sym","rule":{"t":"step","p":[1]},"text":"The bottom symbol changes to the next symbol in the order diamond, hexagon, plus (and back to the diamond after the plus) each frame.","moving":true}]},{"type":"series","seed":117,"level":2,"frames":[{"arrow":1,"dot":3,"shape":2,"fill":1},{"arrow":6,"dot":3,"shape":1,"fill":2},{"arrow":3,"dot":3,"shape":0,"fill":0},{"arrow":0,"dot":3,"shape":2,"fill":1}],"options":[{"v":{"arrow":0,"dot":3,"shape":1,"fill":2},"mistake":"missed-arrow"},{"v":{"arrow":5,"dot":3,"shape":1,"fill":1},"mistake":"missed-fill"},{"v":{"arrow":5,"dot":3,"shape":1,"fill":2},"mistake":null},{"v":{"arrow":5,"dot":3,"shape":2,"fill":2},"mistake":"missed-shape"},{"v":{"arrow":5,"dot":0,"shape":1,"fill":2},"mistake":"changed-dot"}],"answer":2,"rules":{"arrow":{"type":"constant","a":5},"shape":{"type":"constant","a":2},"fill":{"type":"constant","a":1}}},{"type":"odd","seed":210,"level":2,"items":[{"shape":2,"fill":1,"dots":1,"size":0},{"shape":1,"fill":0,"dots":1,"size":1},{"shape":0,"fill":1,"dots":3,"size":0},{"shape":0,"fill":0,"dots":2,"size":0},{"shape":0,"fill":1,"dots":2,"size":0},{"shape":2,"fill":0,"dots":2,"size":1},{"shape":2,"fill":1,"dots":2,"size":0},{"shape":2,"fill":0,"dots":3,"size":1},{"shape":1,"fill":1,"dots":1,"size":0}],"answer":3,"rule":{"A":"fill","B":"size","map":{"0":1,"1":0}}}];
const TARGET={frames:[0,50,70,90],series:[0,45,60,75],odd:[0,20,30,40],code:[0,20,35,50]};
const FILL=['#fff','#c5cfd8','#8796a6'], INK='#12202e';
const svg=(n,inner,label)=>`<svg width="${n}" height="${n}" viewBox="0 0 80 80" role="img" aria-label="${label}">${inner}</svg>`;
const SHAPES=['circle','square','triangle'], CORN=['top left','top right','bottom right','bottom left'], DIR=['up','up right','right','down right','down','down left','left','up left'], SHADE=['white','light grey','dark grey'];
function frame(f){
  const st=`fill="${FILL[f.fill]}" stroke="${INK}" stroke-width="1.5"`;
  const sh=[`<circle cx="40" cy="42" r="24" ${st}/>`,`<rect x="18" y="20" width="44" height="44" ${st}/>`,`<path d="M40 10 L70 62 L10 62Z" ${st}/>`][f.shape];
  const [x,y]=[[8,8],[72,8],[72,72],[8,72]][f.dot];
  return svg(80,sh+`<g transform="rotate(${f.arrow*45} 40 43)" stroke="${INK}" stroke-width="3" fill="none"><path d="M40 55V31M33 38l7-8 7 8"/></g><circle cx="${x}" cy="${y}" r="5" fill="${INK}"/>`,
   `${SHADE[f.fill]} ${SHAPES[f.shape]}, arrow ${DIR[f.arrow]}, dot ${CORN[f.dot]}`);
}

const RING=[[0,0],[0,1],[0,2],[1,2],[2,2],[2,1],[2,0],[1,0]], POS=['top left','top middle','top right','middle right','bottom right','bottom middle','bottom left','middle left'];
const hexPts=(cx,cy,r)=>[0,1,2,3,4,5].map(i=>[cx+r*Math.cos(i*Math.PI/3),cy+r*Math.sin(i*Math.PI/3)].map(x=>x.toFixed(1)).join(',')).join(' ');
const plusPath=(cx,cy,r)=>{const t=r*0.58,h=r-t/2;return `M${cx-t/2} ${cy-r}h${t}v${h}h${h}v${t}h${-h}v${h}h${-t}v${-h}h${-h}v${-t}h${h}z`};
const symShape=(k,cx,cy,r,st)=>k===0?`<path d="M${cx} ${cy-r}L${cx+r} ${cy}L${cx} ${cy+r}L${cx-r} ${cy}Z" ${st}/>`:k===1?`<polygon points="${hexPts(cx,cy,r)}" ${st}/>`:`<path d="${plusPath(cx,cy,r)}" ${st}/>`;
function boardFrame(s){
  const c=i=>{const [r,k]=RING[i];return [6+68/3*(k+.5),6+68/3*(r+.5)]};
  let g=`<rect x="6" y="6" width="68" height="68" fill="#fff" stroke="${INK}" stroke-width="1.5"/><path d="M28.7 6V74M51.3 6V74M6 28.7H74M6 51.3H74" stroke="#D5DCE3" stroke-width="1"/>`;
  const [hx,hy]=c(s.hex),[cx,cy]=c(s.cross),slots=[[-5,-5],[5,-5],[-5,5],[5,5]];
  g+=`<polygon points="${hexPts(hx,hy,9)}" fill="${s.hexfill?INK:'#fff'}" stroke="${INK}" stroke-width="1.5"/><path d="${plusPath(cx,cy,7)}" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`;
  for(let k=0;k<s.pips;k++)g+=`<circle cx="${40+slots[k][0]}" cy="${40+slots[k][1]}" r="2.8" fill="${INK}"/>`;
  return svg(80,g,`Board: ${s.hexfill?'solid':'hollow'} hexagon at ${POS[s.hex]}, cross at ${POS[s.cross]}, ${s.pips} centre dots`);
}
function dialFrame(s){
  const [mx,my]=[[4,4],[67,4],[67,67],[4,67]][s.marker];
  let g=`<circle cx="40" cy="40" r="21" fill="#fff" stroke="${INK}" stroke-width="1.5"/><g transform="rotate(${s.pointer*45} 40 40)" stroke="${INK}" stroke-width="3" fill="none"><path d="M40 52V28M33 35l7-8 7 8"/></g><rect x="${mx}" y="${my}" width="9" height="9" fill="${INK}"/>`;
  g+=symShape(s.sym,40,69,5.5,`fill="#fff" stroke="${INK}" stroke-width="1.5"`);
  for(let k=0;k<s.bars;k++)g+=`<circle cx="${40+(k-(s.bars-1)/2)*8}" cy="9" r="2.8" fill="${INK}"/>`;
  return svg(80,g,`Dial: arrow ${DIR[s.pointer]}, ${CORN[s.marker]} corner square, bottom symbol ${['diamond','hexagon','plus'][s.sym]}, ${s.bars} top dots`);
}
function item(it){
  const r=it.size?30:21, fill=it.fill?INK:'#fff', ink=it.fill?'#fff':INK, st=`fill="${fill}" stroke="${INK}" stroke-width="2"`;
  const sh=[`<circle cx="40" cy="40" r="${r}" ${st}/>`,`<rect x="${40-r}" y="${40-r}" width="${2*r}" height="${2*r}" ${st}/>`,`<path d="M40 ${40-r-4}L${40+r+4} ${40+r-2}L${40-r-4} ${40+r-2}Z" ${st}/>`,`<path d="M40 ${40-r-4}L${40+r+4} 40L40 ${40+r+4}L${40-r-4} 40Z" ${st}/>`][it.shape];
  const xs={1:[40],2:[34,46],3:[30,40,50]}[it.dots];
  return svg(72,sh+xs.map(x=>`<circle cx="${x}" cy="44" r="3.5" fill="${ink}"/>`).join(''),
   `${it.size?'large':'small'} ${it.fill?'black':'white'} ${['circle','square','triangle','diamond'][it.shape]}, ${it.dots} dots`);
}
const SYM=['●','▲','■','★'], row=a=>`<span class="rw">${a.map(x=>SYM[x]).join('')}</span>`;
const NAMES={arrow:'arrow',dot:'corner dot',shape:'outer shape',fill:'shading'};
const step=(n,s)=>s===0?'stays put':n==='arrow'?`turns ${s<=4?s*45:(8-s)*45}° ${s<4?'clockwise':s>4?'anticlockwise':''}`:n==='dot'?`moves one corner ${s===1?'clockwise':'anticlockwise'}`:n==='shape'?`steps ${s} along the cycle circle, square, triangle`:`steps ${s} along the cycle white, light, dark`;
const V={shape:['circle','square','triangle','diamond'],fill:['white','black'],dots:['1 dot','2 dots','3 dots'],size:['small','large']};
const val=(d,v)=>V[d][d==='dots'?v-1:v];
function explain(q){
  if(q.type==='frames') return q.rules.map(r=>r.text).join(' ')+' Anything not mentioned stays exactly as it was.';
  if(q.type==='series') return Object.entries(q.rules).map(([n,r])=>`The ${NAMES[n]} ${r.type==='constant'?step(n,r.a)+' each time':'alternates: '+step(n,r.a)+', then '+step(n,r.b)}.`).join(' ')+' Features not mentioned stay the same.';
  if(q.type==='odd') return 'Rule followed by the other eight: '+Object.entries(q.rule.map).map(([a,b])=>`${val(q.rule.A,+a)} goes with ${val(q.rule.B,b)}`).join('; ')+'.';
  return 'Apply each code in turn to the input row. Only the correct option produces the output row.';
}
const TAG=m=>m.replace('missed-','You missed the change in the ').replace('changed-','You changed a fixed feature: ').replace('wrong-step-','Wrong step for the ').replace('swapped-two-positions','Two positions in your code are swapped').replace('read-code-backwards','You read the code the wrong way round').replace('arrow','arrow').replace(/dot$/,'corner dot').replace(/fill$/,'shading');

const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const L='ABCDEFGHI',TYPE={frames:'Pattern frames',series:'Next in the series',odd:'Odd one out',code:'Code switch'},LEVEL=['','easy','medium','hard'];
const PAGE='#/test/logical-reasoning',TEST='#/assess?type=logical&mode=test&timer=ok';
const mmss=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s)%60).padStart(2,'0');
const ic=n=>`<svg class="i" viewBox="0 0 24 24">${{clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>'}[n]}</svg>`;
const tgt=q=>TARGET[q.type][q.level];
const now=()=>Date.now();
let S=null,iv=null,pausedAt=null,listeners=[];
const P={rev:BANK.map(()=>false),pick:BANK.map(()=>null)};
const on=(t,e,f)=>{t.addEventListener(e,f);listeners.push([t,e,f])};

/* ---------- question drawing (plain black and white, shared with the other pages) ---------- */
const fgHtml=(inner,cls='')=>`<div class="fg plain ${cls}">${inner}</div>`;
const drawer=q=>q.type==='frames'?(q.layout==='board'?boardFrame:dialFrame):frame;
function visHtml(q){
  if(q.type==='frames'||q.type==='series'){const d=drawer(q);
    return `<div class="lvis" role="group" aria-label="Sequence"><div class="seqrow">${q.frames.map(f=>`${fgHtml(d(f))}<span class="arr" aria-hidden="true">›</span>`).join('')}<div class="fg plain q" aria-label="Missing figure">?</div></div></div>`}
  if(q.type==='code') return `<div class="lvis"><div class="codeflow">Input ${row(q.input)} → ${q.codes.map(c=>`<b>${c||'????'}</b>`).join(' → ')} → Output ${row(q.output)}</div></div><p class="lhint">Each code reorders the row. Its digits say which incoming position goes first, second, third and fourth. So 2134 swaps the first two.</p>`;
  return '';
}
const promptOf=q=>({frames:'Which figure comes next in the sequence?',series:'Which figure comes next in the sequence?',odd:'Eight of these follow the same rule. Pick the one that breaks it.',code:'Which code is missing?'})[q.type];
function optsHtml(q,k0,pick,showFb,locked){
  const one=(k,inner,x='')=>{let c='opt'+x;if(pick===k)c+=' sel';if(showFb){if(k===q.answer)c+=' right';else if(pick===k)c+=' wrong'}
    return `<button class="${c}" data-o="${k}" data-pk="${k0}"${locked?' disabled':''} aria-pressed="${pick===k}"><span class="k">${L[k]}</span>${inner}</button>`};
  if(q.type==='odd') return `<div class="figopts">${q.items.map((it,k)=>one(k,fgHtml(item(it)))).join('')}</div>`;
  if(q.type==='code') return `<div class="opts3">${q.options.map((o,k)=>one(k,`<span>${o.v}</span>`,' txt')).join('')}</div>`;
  const d=drawer(q);return `<div class="figopts">${q.options.map((o,k)=>one(k,fgHtml(d(o.v)))).join('')}</div>`;
}
function fbHtml(q,ch,head){
  const ok=ch===q.answer,why=ch!==null&&!ok&&q.options&&q.options[ch].mistake?(q.type==='frames'?q.options[ch].why:TAG(q.options[ch].mistake)+'.'):'';
  return `<div class="fbx">${head}<p><b>Rule.</b> ${explain(q)}</p><p><b>Answer.</b> ${L[q.answer]}</p>${why?`<p class="muted small">${why}</p>`:''}</div>`;
}

/* ---------- FREE PRACTICE: all questions on the page, Show answer on each ---------- */
function pfb(k){const q=BANK[k],ch=P.pick[k];return fbHtml(q,ch,ch===null?`<b>Answer revealed</b> · target time ${tgt(q)} s`:`<b class="${ch===q.answer?'ok':'bad'}">${ch===q.answer?'Correct':'Not quite'}</b> · target time ${tgt(q)} s`)}
function cardHtml(k){
  const q=BANK[k],rev=P.rev[k];
  return `<article class="card lcard" id="lq${k}"><div class="lhead"><span class="lqn">${k+1}</span><div class="qmeta" style="margin:0"><span>${TYPE[q.type]} · ${LEVEL[q.level]}</span></div><button class="btn alt sm" data-show="${k}" aria-expanded="${rev}">${rev?'Hide answer':'Show answer'}</button></div>${visHtml(q)}<p class="qtext" style="margin-top:16px">${promptOf(q)}</p>${optsHtml(q,k,P.pick[k],rev,rev)}<div>${rev?pfb(k):''}</div></article>`;
}
function page(){
  return `<section class="lgx lfp" aria-labelledby="lfp-h"><div class="lfp-head"><div><h2 class="sh" id="lfp-h">Free practice</h2><p class="muted small" style="margin:4px 0 0">${BANK.length} questions to scroll through. Have a go, then tap Show answer for the rule and explanation.</p></div><a class="btn sm" href="${TEST}">Test mode</a></div>${BANK.map((_,k)=>cardHtml(k)).join('')}</section>`;
}
function bindCard(el){
  $$('[data-o]',el).forEach(b=>b.onclick=()=>{const k=+b.dataset.pk;if(P.rev[k])return;P.pick[k]=+b.dataset.o;P.rev[k]=true;refreshCard(k)});
  $$('[data-show]',el).forEach(b=>b.onclick=()=>{const k=+b.dataset.show;if(P.rev[k]){P.rev[k]=false;P.pick[k]=null}else P.rev[k]=true;refreshCard(k)});
}
function refreshCard(k){const el=$('#lq'+k);if(!el)return;el.outerHTML=cardHtml(k);bindCard($('#lq'+k))}
function bind(){$$('.lfp .lcard').forEach(bindCard)}

/* ---------- TEST MODE: full-screen preview of the paid test view ---------- */
function newTest(){const t=now();S={i:0,answers:BANK.map(()=>null),flags:BANK.map(()=>false),spent:BANK.map(()=>0),startedAt:t,shownAt:t,done:false,view:'q',limit:BANK.reduce((a,q)=>a+tgt(q),0)};S.endsAt=t+S.limit*1000}
function leave(){if(S.done)return;S.spent[S.i]+=(now()-S.shownAt)/1000;S.shownAt=now()}
function enter(k){S.i=k;S.shownAt=now();S.view='q'}
const vs=(sec,t)=>`${Math.round(sec)} s of a ${t} s target, ${sec<=t?'within target':'over target'}`;
function timerHtml(){const left=Math.max(0,Math.round((S.endsAt-now())/1000)),r=left/S.limit;return{v:mmss(left),of:'of '+mmss(S.limit),cls:r>.5?'ok':r>.2?'warn':'bad'}}
function headerHtml(title,sub,withTimer){
  const tm=withTimer?timerHtml():null;
  return `<div class="thead"><div><div class="t">${title}</div></div><span class="sp"></span>${tm?`<div class="timer ${tm.cls}" id="tm">${ic('clock')}<span id="tv">${tm.v}</span><small id="tof">${tm.of}</small></div>`:''}
   <button class="ib" id="me" aria-label="Menu" aria-haspopup="true">${ic('menu')}</button><div class="menu" id="menu"><a href="${PAGE}">Return to menu</a>${S.done?'<button id="bk">Back to results</button>':'<button class="danger" id="end">End test and see results</button>'}</div></div>`;
}
function renderTest(){
  clearInterval(iv);
  if(S.done&&S.view==='results'){results();return}
  const q=BANK[S.i],N=BANK.length,review=S.done,last=S.i===N-1;
  const qnav=`<div class="qnav">${BANK.map((_,k)=>`<button class="${k===S.i?'cur':S.answers[k]!==null?'done':''} ${S.flags[k]?'fl':''}" data-q="${k}" aria-label="Question ${k+1}${S.flags[k]?', flagged':''}">${k+1}</button>`).join('')}</div>`;
  const ch=S.answers[S.i],fb=review?fbHtml(q,ch,`<b class="${ch===null?'':ch===q.answer?'ok':'bad'}">${ch===null?'Not answered':ch===q.answer?'Correct':'Not quite'}</b> · ${vs(S.spent[S.i],tgt(q))}`):'';
  const pane=`<div class="pane"><div class="qmeta"><span>${TYPE[q.type]} · ${LEVEL[q.level]}</span></div>${visHtml(q)}<p class="qtext" style="margin-top:16px">${promptOf(q)}</p>${optsHtml(q,S.i,ch,review,review)}<div id="fb">${fb}</div></div>`;
  $('#root').innerHTML=`<div class="frame lgx"><div class="test">${headerHtml(review?'Test mode practice · review':'Test mode practice','',!review)}
   <div class="tbody" style="grid-template-columns:1fr">${pane}</div>
   <div class="tfoot"><div style="font-size:13px;color:var(--ink-2);white-space:nowrap">Question <b>${S.i+1}</b> of ${N}</div>${qnav}${review?'<button class="btn alt sm" id="bk2">Back to results</button>':`<button class="btn alt sm fl-btn" id="fl" aria-pressed="${S.flags[S.i]}">${S.flags[S.i]?'Remove flag':'Flag for later'}</button>`}<button class="btn sm" id="nx"${review&&last?' disabled style="opacity:.45;pointer-events:none"':''}>${review?'Next question':last?'Finish test':'Next question'}</button></div></div></div>`;
  bindTest();iv=setInterval(tick,1000);
}
function bindTest(){
  const menu=$('#menu');$('#me').onclick=e=>{e.stopPropagation();menu.classList.toggle('open')};
  $$('[data-lmode]').forEach(b=>b.onclick=()=>{location.hash=PAGE});
  $$('[data-o]').forEach(b=>b.onclick=()=>{if(S.done)return;S.answers[S.i]=+b.dataset.o;renderTest()});
  $$('[data-q]').forEach(b=>b.onclick=()=>{leave();enter(+b.dataset.q);renderTest()});
  const g=(id,f)=>{const b=$(id);if(b)b.onclick=f};
  g('#fl',()=>{S.flags[S.i]=!S.flags[S.i];renderTest()});g('#bk2',()=>{S.view='results';renderTest()});g('#nx',nextQ);g('#end',finish);g('#bk',()=>{S.view='results';renderTest()});
}
function nextQ(){const last=S.i===BANK.length-1;if(S.done){if(!last){enter(S.i+1);renderTest()}return}if(last)return finish();leave();enter(S.i+1);renderTest()}
function tick(){
  if(!S||S.done||!$('#tv'))return;
  if(now()>=S.endsAt)return finish();
  const tm=timerHtml();$('#tv').textContent=tm.v;$('#tof').textContent=tm.of;$('#tm').className='timer '+tm.cls;
}
function finish(){if(S.done)return;leave();S.done=true;S.finishedAt=now();S.view='results';renderTest()}
function results(){
  const N=BANK.length,ok=BANK.map((q,k)=>S.answers[k]===q.answer),correct=ok.filter(Boolean).length,pct=Math.round(correct/N*100);
  const used=Math.min(S.limit,(S.finishedAt-S.startedAt)/1000),spentSum=S.spent.reduce((a,b)=>a+b,0),tgtSum=BANK.reduce((a,q)=>a+tgt(q),0);
  const by={};BANK.forEach((q,k)=>{const v=by[q.type]||(by[q.type]={c:0,t:0});v.t++;if(ok[k])v.c++});
  const bars=Object.entries(by).map(([t,v])=>`<div class="bar"><div class="top2"><b>${TYPE[t]}</b><span class="muted small">${v.c} of ${v.t} correct</span></div><div class="track"><i class="${v.c/v.t<.65?'low':''}" style="width:${v.c/v.t*100}%"></i></div></div>`).join('');
  const rev=BANK.map((q,k)=>{const ch=S.answers[k];
    return `<div class="rev"><div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${ok[k]?'<span class="mmpill">Correct</span>':`<span class="chip red">${ch===null?'Not answered':'Wrong'}</span>`}<b>Question ${k+1}</b><span class="muted small">· ${TYPE[q.type]} · ${LEVEL[q.level]} · ${vs(S.spent[k],tgt(q))}</span><button class="btn alt sm" data-r="${k}" style="margin-left:auto">Review</button></div>
     <p class="small" style="margin:8px 0 0">${ch===null?'':`Your answer: ${L[ch]}. `}Correct answer: ${L[q.answer]}.<br><b>Rule.</b> ${explain(q)}</p></div>`}).join('');
  $('#root').innerHTML=`<div class="frame lgx"><div class="shell" style="grid-template-columns:1fr"><div class="scroll"><div class="wrap" style="max-width:980px"><div class="crumbs">Logical reasoning · Test mode preview</div><h1 class="h1" style="margin-top:0">Your results</h1>
   <div class="cols" style="grid-template-columns:200px 1fr;margin-top:18px"><div class="card" style="display:grid;place-items:center"><div class="ring" style="--p:${pct}"><div><b>${correct}</b><span class="small muted">of ${N}</span></div></div></div>
   <div class="card"><div class="mmkpis" style="grid-template-columns:repeat(3,1fr)"><div><small class="muted">Accuracy</small><b style="display:block;font-size:26px">${pct}%</b></div><div><small class="muted">Time used</small><b style="display:block;font-size:26px">${mmss(Math.round(used))}</b></div><div><small class="muted">Average per question</small><b style="display:block;font-size:26px">${Math.round(spentSum/N)} s <small class="muted" style="font-size:13px;font-weight:400">of ${Math.round(tgtSum/N)} s target</small></b></div></div>
   <p class="small muted" style="margin:14px 0 0">Accuracy is the share of questions you got right in this session. Target times are our estimates, not trial data.</p></div></div>
   <div class="card" style="margin-top:20px"><h2 class="sh">By question type</h2><div class="bars" style="margin-top:14px">${bars}</div></div>
   <div class="card" style="margin-top:20px"><h2 class="sh">Review every question</h2>${rev}</div>
   <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn" id="again">Retake timed test</button><a class="btn alt" href="${PAGE}">Back to free practice</a><a class="btn alt" href="#/pricing">See plans and pricing</a></div></div></div></div></div>`;
  $$('[data-r]').forEach(b=>b.onclick=()=>{S.view='q';S.i=+b.dataset.r;renderTest()});
  $('#again').onclick=()=>{S=null;runTest()};
}
function runTest(){
  stop(true);
  if(!S||S.done){pausedAt=null;newTest()}                       // first visit, or the last test was finished
  else if(pausedAt){const d=now()-pausedAt;S.endsAt+=d;S.startedAt+=d;S.shownAt=now();pausedAt=null}
  on(document,'click',()=>{const m=$('#menu');m&&m.classList.remove('open')});
  on(document,'keydown',e=>{if(e.key==='Escape'){const m=$('#menu');m&&m.classList.remove('open')}});
  renderTest();
}
function stop(keepState){
  clearInterval(iv);listeners.forEach(([t,e,f])=>t.removeEventListener(e,f));listeners=[];
  if(!keepState&&S&&!S.done&&!pausedAt){leave();pausedAt=now()}      // pause the clock while away
}
return{page,bind,runTest,stop};
})();
