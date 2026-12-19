const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const P={
 home:'<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
 tools:'<path d="M14.7 6.3a4 4 0 00-5.4 5.1L3 17.7 6.3 21l6.3-6.3a4 4 0 005.1-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
 flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
 chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 bld:'<path d="M4 21V6l8-3 8 3v15M9 21v-5h6v5M8 9h.01M12 9h.01M16 9h.01M8 13h.01M12 13h.01M16 13h.01"/>',
 cap:'<path d="M12 4l10 5-10 5L2 9l10-5zM6 12v5c0 1.2 2.7 3 6 3s6-1.8 6-3v-5"/>',
 doc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
 back:'<path d="M15 6l-6 6 6 6"/>', intern:'<rect x="5.5" y="9.5" width="13" height="7.5" rx="2.5"/><path d="M10 9.5V8.2A1.7 1.7 0 0111.7 6.5h.6A1.7 1.7 0 0114 8.2v1.3"/><path d="M5.5 12.5H3.5V7M3.5 7L2.2 4.8M3.5 7l1.6-1.9"/><path d="M18.5 12.5h2V7M20.5 7l1.3-2.2M20.5 7l-1.6-1.9"/><path d="M7.5 17l-1.6 2.6M10.3 17l-.9 3M13.7 17l.9 3M16.5 17l1.6 2.6"/><rect x="10.8" y="12" width="2.4" height="2.4" rx=".6" fill="#ff7a1a" stroke="none"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
 bell:'<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4"/>', mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
 calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
 book:'<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19a2 2 0 012-2h13"/>',
 shape:'<rect x="3" y="3" width="8" height="8" rx="1"/><circle cx="17" cy="7" r="4"/><path d="M12 21l4-8 4 8z"/>',
 people:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M17 5a3 3 0 010 6M22 20c0-3-2-5-4-5.5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', play:'<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
 arrow:'<path d="M7 17L17 7M8 7h9v9"/>', logo:'<path d="M4 17l5-5 4 4 7-8"/>', tag:'<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1"/>'
};
const ic=(n,c='')=>`<svg class="i ${c}" viewBox="0 0 24 24">${P[n]}</svg>`;
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const title=s=>s.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());

const EMPLOYERS=[['Banking & Finance',['HSBC','J.P. Morgan','Morgan Stanley','UBS']],['Big Four',['Deloitte','PwC','KPMG','EY']]];
const SKILLS=['Percentage change','Percentage points','Chained percentages','Ratio and proportion','Currency conversion','Reading tables','Combined growth','Averages','Work rate','Margin vs markup','Break-even','Share of total','Index numbers'];
const TESTS=[['Numerical Reasoning','Percentages, tables, ratios, currency and rates.','calc',true],['Verbal Reasoning','Read a passage, judge whether a statement follows.','book',false],['Logical Reasoning','Spot the pattern in a sequence of shapes.','shape',true],['Situational Judgement','Choose how to act in realistic work scenarios.','people',true]];

const state={pins:[],nav:{emp:true,skill:false,test:false},rail:false,plan:'free',chk:new Set()};

/* ---------------- shell ---------------- */
function sidebar(route){
  const on=h=>route===h?' on':'';
  const sub=(k,html)=>state.nav[k]?`<div class="sub">${html}</div>`:'';
  const emp=`<a class="hub ${route==='#/practice/employers'?'on':''}" href="#/practice/employers">All employers</a>`+EMPLOYERS.map(([s,l])=>`<h5>${s}</h5>`+l.map(e=>`<a class="${route==='#/employer/'+slug(e)?'on':''}" href="#/employer/${slug(e)}">${e}</a>`).join('')).join('');
  const ts=`<a class="hub ${route==='#/practice/tests'?'on':''}" href="#/practice/tests">All aptitude tests</a>`+TESTS.map(t=>`<a class="${route==='#/test/'+slug(t[0])?'on':''}" href="#/test/${slug(t[0])}">${t[0]}</a>`).join('');
  const HREF={emp:'#/practice/employers',test:'#/practice/tests'};
  // which practice section this page belongs to: employers (list and each employer) or aptitude tests (list and each test)
  const sec=(route==='#/practice/employers'||route.startsWith('#/employer/'))?'emp':(route==='#/practice/tests'||route.startsWith('#/test/'))?'test':null;
  if(state.navSec!==sec){state.nav.emp=sec==='emp';state.nav.test=sec==='test';state.navSec=sec}
  const grp=(k,icon,label,body)=>`<div class="grp ${state.nav[k]?'open':''}"><button class="nl${sec===k?' on':''}" data-g="${k}" data-href="${HREF[k]}" title="${label}">${ic(icon)}<span class="lbl">${label}</span><span class="ch ${state.nav[k]?'o':''}">${ic('chev')}</span></button>${sub(k,body)}</div>`;
  return `<aside class="side">
   <div class="brand"><span class="mk"><svg viewBox="0 0 32 32"><rect x="1" y="1" width="13" height="30" rx="3" class="lg"/><rect x="18" y="1" width="13" height="13" rx="3" fill="#ff7a1a"/><rect x="18" y="17" width="13" height="14" rx="3" class="lg"/></svg></span><span><b>StudyStyle</b><small>Assessment Prep</small></span><button class="collapse" id="col" aria-label="Collapse navigation">${ic('menu')}</button></div>
   <div class="navscroll"><a class="sec secl" href="#/practice/employers">Practice</a>
   ${grp('emp','bld','By employer',emp)}
   ${grp('test','doc','Aptitude tests',ts)}</div>
   <div class="foot"><a class="planrow${on('#/pricing')}" href="#/pricing" title="Current plan: Free. See plans and pricing">${ic('tag')}<span class="lbl"><small>Current plan</small><b>Free</b></span></a></div>
  </aside>`;
}
const THEMES=[['mint','Mint','#14513f','#2ba57e'],['ocean','Ocean','#1b5a8c','#3f95d6'],['violet','Violet','#4e2e8c','#9168e0'],['sunset','Sunset','#9a4a14','#ec8a35'],['rose','Rose','#8e2a58','#dd5f8f'],['graphite','Graphite','#394552','#667789']];
const curTheme=()=>{try{return localStorage.getItem('psyprep:v1:theme')||'graphite'}catch(e){return'mint'}};
function themeMenu(){const c=curTheme();return `<div class="themes"><small>Colour theme</small><div class="sw">${THEMES.map(t=>`<button data-theme-pick="${t[0]}" class="${t[0]===c?'on':''}" style="--c1:${t[2]};--c2:${t[3]}" aria-label="${t[1]} theme" title="${t[1]}"></button>`).join('')}</div><div class="tn">${(THEMES.find(t=>t[0]===c)||THEMES[0])[1]}</div></div>`}
function bindThemes(){$$('[data-theme-pick]').forEach(b=>b.onclick=e=>{e.stopPropagation();const t=b.dataset.themePick;document.documentElement.dataset.theme=t;try{localStorage.setItem('psyprep:v1:theme',t)}catch(x){}$$('[data-theme-pick]').forEach(o=>o.classList.toggle('on',o===b));const n=$('.themes .tn');if(n)n.textContent=THEMES.find(x=>x[0]===t)[1]});$$('.themes').forEach(m=>m.onclick=e=>e.stopPropagation())}
function topbar(){
  return `<header class="top"><label class="search">${ic('search')}<input placeholder="Search employers, tests, lessons" aria-label="Search"></label><span class="sp"></span>
   <button class="ib" aria-label="Notifications">${ic('bell')}<span class="d"></span></button><button class="ib" aria-label="Messages">${ic('mail')}</button>
   <button class="me" id="me"><i>RP</i><span>Your account</span></button>
   <div class="menu" id="menu"><a href="#/pricing">Plans and pricing</a><a href="#/back">Return to InternCrawl</a>${themeMenu()}</div></header>`;
}
function accentTitles(){document.querySelectorAll('.frame h1').forEach(h=>{if(h.children.length||h.dataset.acc)return;h.dataset.acc=1;h.innerHTML=h.textContent.replace(/(\S+)$/,'<span class="acc-o">$1</span>')})}
function shell(route,inner){
  $('#root').innerHTML=`<div class="frame"><div class="shell ${state.rail?'rail':''}">${sidebar(route)}<div class="main">${topbar()}<div class="scroll"><div class="wrap">${inner}</div></div></div></div></div>`;
  const toggleNav=()=>{state.rail=!state.rail;$('.shell').classList.toggle('rail',state.rail)};
  $('#col').onclick=toggleNav;$$('.brand .mk,.brand b,.brand small').forEach(e=>{e.style.cursor='pointer';e.title=state.rail?'Open navigation':'Close navigation';e.onclick=toggleNav});
  $$('[data-g]').forEach(b=>b.onclick=()=>{const g=b.dataset.g,here=route===b.dataset.href;if(state.rail){state.rail=false;state.nav[g]=true}else if(state.nav[g]){state.nav[g]=false;shell(route,inner);bind();return}else state.nav[g]=true;if(!here){location.hash=b.dataset.href;return}shell(route,inner);bind()});
  bindThemes();accentTitles();
  $('#me').onclick=e=>{e.stopPropagation();$('#menu').classList.toggle('open')};
  document.onclick=()=>$('#menu')&&$('#menu').classList.remove('open');
}

/* ---------------- right panel (matches the mockup layout) ---------------- */
const TIERS=[{id:'free',name:'Free',price:'£0',per:'always',cta:'Start the free test',blurb:'One short test per type, with score and explanations.'},
             {id:'month',name:'Monthly',price:'£14.99',per:'per month',cta:'Get full access',blurb:'The full bank, timed mocks and progress tracking. Cancel any time.'},
             {id:'term',name:'3 months',price:'£34.99',per:'one payment',cta:'Get 3 months',blurb:'Everything in Monthly, paid once for a typical application season.'}];
state.tier=state.tier||'free';
const PTICKS=['Practice and timed modes','Method, quick check and trap each time','Progress by skill, weakest first'];
function panel(cta,href){
  const t=TIERS.find(x=>x.id===state.tier)||TIERS[0];
  const paid=t.id!=='free';
  const link=paid?'#/pricing':(href||'#/assess?type=numerical&mode=practice&timer=ok');
  const PT={free:['Free','£0','always','One short test per type, with score and explanations.','Start the free test'],month:['1 Month','£14.99','per month','The full bank, timed mocks and progress tracking.','Get 1 month'],term:['3 Months','£34.99','one payment','Everything in 1 Month, paid once for a typical application season.','Get 3 months']}[t.id];
  const ticks=PTICKS.map(f=>`<li>${f}</li>`).concat(['The full question bank','Missed questions come back to you'].map(f=>`<li class="${paid?'':'no'}">${f}</li>`)).join('');
  return `<aside class="rpanel sticky pp" id="rpanel" data-cta="${cta||''}" data-href="${href||''}">
   <h2>Assessment Prep</h2>
   <div class="pp-tabs" role="group" aria-label="Plan">${TIERS.map(x=>`<button data-tier="${x.id}" aria-pressed="${x.id===t.id}">${{free:'Free',month:'1 Month',term:'3 Months'}[x.id]}</button>`).join('')}</div>
   <div><div class="pp-price"><b>${PT[1]}</b><span>${PT[2]}</span></div><p class="pp-blurb">${PT[3]}</p></div>
   <ul class="pp-tk">${ticks}</ul>
   <a class="pp-cta ${paid?'paid':''}" href="${link}"><span>${paid?PT[4]:(cta||PT[4])}</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#15231e" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg></a>
   <button class="pp-vid" aria-label="Play intro video: How these tests work, a short intro from the team, 2 minutes"><span class="pl"><svg width="13" height="13" viewBox="0 0 18 18" aria-hidden="true"><path d="M5 3l10 6-10 6z" fill="#fff"/></svg></span><span class="tx">How these tests work<small>A short intro from the team</small></span><span class="tm">2:00</span></button>
   <p class="pp-fine">Practice in the common format, not real test questions, with no promise of a result.</p>
  </aside>`;
}

/* ---- static previews of the real screens, scaled into a frame ---- */
const PV_TABS=[['lesson','Lesson'],['practice','Practice'],['test','Timed test'],['results','Results'],['progress','Progress']];
const PV_CAP={lesson:'Learn the method first: formula, steps and traps.',practice:'One question at a time, with method and trap after each answer.',test:'A countdown, flags and no feedback until the end.',results:'Score, time against target and a review of every question.',progress:'Weakest skills first, with what to practise next.'};
const pvQnav=(cur,flag=[5],done=[1,2,3,4,6,7])=>{let s='';for(let i=1;i<=25;i++)s+=`<button class="${i===cur?'cur':done.includes(i)?'done':''} ${flag.includes(i)?'fl':''}">${i}</button>`;return `<div class="qnav">${s}</div>`};
const pvTable='<table class="data"><thead><tr><th>Store</th><th>Revenue (£m)</th><th>Staff costs (£m)</th></tr></thead><tbody><tr><td>Leeds</td><td>902</td><td>271</td></tr><tr><td>Bristol</td><td>704</td><td>190</td></tr><tr><td>Norwich</td><td>459</td><td>150</td></tr></tbody></table>';
function pvTest(mode){
  const prac=mode==='practice';
  const o=(k,t,c='')=>`<div class="opt ${c}"><span class="k">${k}</span><span>${t}</span></div>`;
  const opts=prac?o('A','Leeds, at 30.0% of revenue','wrong')+o('B','Bristol, at 27.0% of revenue')+o('C','Norwich, at 32.7% of revenue','right')+o('D','Leeds, because it has the largest staff costs')
                  :o('A','Leeds, at 30.0% of revenue')+o('B','Bristol, at 27.0% of revenue')+o('C','Norwich, at 32.7% of revenue','sel')+o('D','Leeds, because it has the largest staff costs');
  const fb=prac?'<div class="fbx"><b class="bad">Not quite</b> · 48 s of a 60 s target<p><b>Method.</b> Staff cost ÷ revenue for each store. Norwich is highest.</p><p><b>Trap.</b> Comparing £ amounts ignores store size.</p></div>':'';
  return `<div class="test"><div class="thead"><div class="t">Numerical Reasoning ${prac?'practice':'timed'} test<small>Practice in the common format</small></div><span class="sp"></span><span class="mode m-${prac?'practice':'test'}">${prac?'Practice mode':'Test mode'}</span><div class="timer ${prac?'ok':'warn'}">${ic('clock')}<span>${prac?'24:58':'12:24'}</span><small>of 25:00</small></div></div>
   <div class="tbody split"><div class="pane"><h3>Reference data</h3>${pvTable}</div><div class="pane"><div class="qmeta"><span class="chip blue">Target 60 s</span></div><p class="qtext">Which store spends the highest share of its revenue on staff?</p>${opts}${fb}</div></div>
   <div class="tfoot"><div style="font-size:13px;color:var(--ink-2);white-space:nowrap">Question <b>8</b> of 25</div>${pvQnav(8)}<span class="btn alt sm">Flag for later</span><span class="btn sm">Next question</span></div></div>`;
}
function pvLesson(){
  return `<div style="padding:34px 40px;display:grid;grid-template-columns:1.2fr 1fr;gap:28px;height:100%"><div><div class="eyebrow">Lesson · Percentage points</div><h2 style="font-size:34px;margin:8px 0 18px">Percentage change</h2><div class="formula">Change % = (new − old) ÷ old × 100</div><h3 style="font-size:17px;margin:22px 0 8px">Step by step</h3><ol class="list" style="font-size:15.5px"><li>Write down the old value. It is the base.</li><li>Subtract: new − old.</li><li>Divide by the old value, then × 100.</li><li>Check the sign: a fall is negative.</li></ol></div>
   <div style="display:flex;flex-direction:column;gap:16px"><div class="trapbox" style="font-size:15px"><b>Traps to watch for</b><ul class="list"><li>Dividing by the new value.</li><li>Subtracting two percentages: that is percentage points.</li></ul></div><div class="card" style="box-shadow:none"><b>Pace</b><p class="muted" style="margin:6px 0 0">About 45 s once the method is automatic.</p></div><span class="pill" style="width:auto;align-self:flex-start"><span>Start practising</span><i class="circ">${ic('arrow')}</i></span></div></div>`;
}
function pvResults(){
  const sk=[['Percentage points',3,5],['Margin vs markup',4,5],['Reading tables',5,6],['Currency conversion',5,5]];
  return `<div style="padding:30px 36px"><div class="eyebrow">Numerical Reasoning · Test mode</div><h2 style="font-size:32px;margin:6px 0 18px">Your results</h2>
   <div style="display:grid;grid-template-columns:220px 1fr;gap:18px"><div class="card" style="display:grid;place-items:center"><div class="ring" style="--p:68"><div><b>17</b><span class="small muted">of 25</span></div></div></div>
   <div class="card"><div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div><small class="muted">Accuracy</small><b style="display:block;font-size:30px;font-family:var(--display)">68%</b></div><div><small class="muted">Time used</small><b style="display:block;font-size:30px;font-family:var(--display)">21:40<small class="muted" style="font-size:13px;font-weight:400"> of 25:00</small></b></div><div><small class="muted">Average per question</small><b style="display:block;font-size:30px;font-family:var(--display)">52 s<small class="muted" style="font-size:13px;font-weight:400"> of 60 s</small></b></div></div></div></div>
   <div class="card" style="margin-top:16px"><div class="bars">${sk.map(s=>`<div class="bar"><div class="top2"><b>${s[0]}</b><span class="muted small">${s[1]} of ${s[2]} correct</span></div><div class="track"><i class="${s[1]/s[2]<.65?'low':''}" style="width:${s[1]/s[2]*100}%"></i></div></div>`).join('')}</div></div></div>`;
}
function pvProgress(){
  const sk=[['Percentage points',52,71,60],['Margin vs markup',58,88,60],['Chained percentages',66,64,60],['Reading tables',74,52,60],['Work rate',92,38,45]];
  return `<div style="padding:30px 36px"><h2 style="font-size:32px;margin:0 0 16px">How you're doing</h2>
   <div class="kpis" style="margin-bottom:16px"><div class="card kpi"><small>Answered</small><b>142</b></div><div class="card kpi"><small>Accuracy</small><b>71%</b></div><div class="card kpi"><small>Average time</small><b>52 s</b></div><div class="card kpi"><small>Mock exams</small><b>3</b></div></div>
   <div style="display:grid;grid-template-columns:1fr 300px;gap:16px"><div class="card"><div class="bars">${sk.map(s=>`<div class="bar"><div class="top2"><b>${s[0]}</b><span class="muted small">${s[1]}% correct · ${s[2]} s of a ${s[3]} s target</span></div><div class="track"><i class="${s[1]<65?'low':''}" style="width:${s[1]}%"></i></div></div>`).join('')}</div></div>
   <div class="card next"><div class="eyebrow">Practise this next</div><h3 style="margin:6px 0">Percentage points</h3><p class="small muted" style="margin:0">52% correct and 71 s of a 60 s target.</p></div></div></div>`;
}
function pvHtml(k){return {lesson:pvLesson,practice:()=>pvTest('practice'),test:()=>pvTest('test'),results:pvResults,progress:pvProgress}[k]()}
function previewBlock(){
  return `<section><div class="eyebrow">Inside the assessment centre</div><h2 class="h2x">See what you'll practise in.</h2>
   <div class="pvtabs" role="tablist">${PV_TABS.map((t,i)=>`<button role="tab" data-pv="${t[0]}" class="${i===1?'on':''}">${t[1]}</button>`).join('')}</div>
   <div class="pvframe"><div class="pvbar"><i></i><i></i><i></i></div><div class="pvstage" id="pvstage"><div class="pvcanvas" id="pvcanvas" aria-hidden="true">${pvHtml('practice')}</div></div></div>
   <p class="pvcap" id="pvcap">${PV_CAP.practice}</p></section>`;
}
function fitPreview(){
  $$('.pvstage').forEach(st=>{const cv=st.firstElementChild;if(!cv)return;
    const k=st.clientWidth/1180;cv.style.transform=`scale(${k})`;st.style.height=(690*k)+'px';});
}
function bindPreview(){
  $$('[data-pv]').forEach(b=>b.onclick=()=>{
    $$('[data-pv]').forEach(x=>x.classList.toggle('on',x===b));
    $('#pvcanvas').innerHTML=pvHtml(b.dataset.pv);$('#pvcap').textContent=PV_CAP[b.dataset.pv];fitPreview();
  });
  fitPreview();
}
addEventListener('resize',fitPreview);

function compareBlock(){
  const x='<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  const v='<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
  const list=(items,ok)=>`<ul class="cmp-list">${items.map(i=>`<li><i class="${ok?'yes':'no'}">${ok?v:x}</i>${i}</li>`).join('')}</ul>`;
  const gauge=(over)=>`<svg class="cmp-gauge" viewBox="0 0 210 170" aria-hidden="true"><rect width="210" height="170" rx="18" fill="${over?'#fbe4e4':'var(--mint)'}"/>
    <path d="M24 112h162" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
    <path d="M24 112h${over?162:92}" stroke="${over?'#d9534f':'var(--brand-2)'}" stroke-width="9" stroke-linecap="round" opacity=".9"/>
    <path d="M118 96v32" stroke="#15231e" stroke-width="3" stroke-linecap="round"/><text x="118" y="146" text-anchor="middle" font-size="11" fill="#4f625b" font-family="Bricolage Grotesque,sans-serif">60 s target</text>
    <circle cx="${over?186:116}" cy="112" r="11" fill="#ffffff" stroke="${over?'#d9534f':'var(--brand-2)'}" stroke-width="4"/>
    <g transform="translate(105 46)"><circle r="22" fill="#ffffff" stroke="${over?'#d9534f':'var(--brand-2)'}" stroke-width="4"/><path d="M0-12V0l8 5" stroke="#15231e" stroke-width="3" fill="none" stroke-linecap="round"/></g></svg>`;
  return `<section class="cmpwrap"><div class="eyebrow" style="text-align:center">Why practise first</div><h2 class="h2x" style="text-align:center;margin-bottom:6px">Walk in cold, or walk in ready.</h2>
   <p class="muted" style="text-align:center;margin:0 0 6px">Same test. Same clock. A very different experience.</p>
   <div class="cmp">
    <div class="cmp-note left"><span>Marks lost<br>to the clock</span><svg viewBox="0 0 90 70" fill="none" stroke="#b4382f" stroke-width="3" stroke-linecap="round"><path d="M66 6C40 10 26 30 30 62M30 62l-12-14M30 62l14-10"/></svg></div>
    <div class="cmp-note right"><span>Calm, on pace,<br>every question</span><svg viewBox="0 0 90 70" fill="none" stroke="var(--brand)" stroke-width="3" stroke-linecap="round"><path d="M24 6c26 4 40 24 36 56M60 62l-12-14M60 62l14-10"/></svg></div>
    <article class="cmp-card bad"><div class="cmp-head"><div><div class="cmp-eye">Going in cold</div><h3>Without practice</h3>
      <div class="cmp-big">95 s <small>per question</small></div><div class="cmp-sub">against a 60 s target</div></div>${gauge(true)}</div>
      ${list(['Picks the figure the question sets as a trap','Runs out of time before the last questions','Unsure which method to use','Leaves questions blank'],false)}
      <div class="cmp-foot bad">Marks lost to the clock</div></article>
    <div class="cmp-vs">VS</div>
    <article class="cmp-card good"><div class="cmp-head"><div><div class="cmp-eye">With Assessment Prep</div><h3>Method first</h3>
      <div class="cmp-big">52 s <small>per question</small></div><div class="cmp-sub">against a 60 s target</div></div>${gauge(false)}</div>
      ${list(['Spots the trap before it bites','Finishes with time to check answers','Picks the right method quickly','Answers every question'],true)}
      <div class="cmp-foot good">You finish on pace</div></article>
   </div>
   <p class="fine" style="text-align:center;margin-top:18px">An illustration of the idea, not a measured result. We can’t promise how anyone will score.</p></section>`;
}

/* ---------------- pricing page ---------------- */
function pricing(){
  const plans=[
   {name:'Free',price:'£0',per:'always',tag:'',lead:'Try the method before you pay anything.',base:null,
    feats:['One short test per type','Score and full explanations','Start here guide and pace calculator'],cta:'Start the free test',href:'#/assess?type=numerical&mode=practice&timer=ok'},
   {name:'Monthly',price:'£14.99',per:'per month',tag:'Recommended',lead:'Everything you need for an application season.',base:'Everything in Free',
    feats:['The full question bank','Full timed mock exams with a review','A lesson for every skill','Every employer pack','Progress by skill and the mistakes you repeat','Spaced repeat for questions you miss'],cta:'£14.99 per month',href:'#/assess?type=numerical&mode=test&timer=ok'},
   {name:'3 months',price:'£34.99',per:'one payment',tag:'',lead:'Pay once for a typical application window.',base:'Everything in Monthly',
    feats:['Three months of full access','One payment, no renewal','Keep your progress and history'],cta:'£34.99 one payment',href:'#/assess?type=numerical&mode=test&timer=ok'}];
  const faqs=[
   ['Do I need to pay to try it?','No. The free plan needs no payment details and includes one short test per type with a score and explanations.'],
   ['Can I cancel?','Monthly is intended to be cancel-anytime. We will confirm the exact terms before launch.'],
   ['Can you promise I will get through?','No. Practice builds method and speed, and no one can honestly promise a result.']];
  const tick='<svg viewBox="0 0 24 24" fill="none" stroke="var(--brand)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
  return `<div class="stack" style="gap:56px">
   <section class="prhead">
     <h1 class="display" style="text-align:center;margin:12px auto 14px">Clear prices.<br>No contracts.<br><span class="gr">Cancel anytime.</span></h1>
     <p class="muted" style="margin:0">Start free. Upgrade only when you want the full bank and mocks.</p></section>
   <section class="plans">${plans.map((p,i)=>`
     <article class="plan3 ${p.tag?'rec':''}">${p.tag?`<span class="ptag">${p.tag}</span>`:''}
       <h2>${p.name}</h2>
       <div class="pprice">${p.price}<small> ${p.per}</small></div>
       <hr class="hr2">
       <p class="plead">${p.lead}</p>
       <ul class="plist">${p.base?`<li class="b"><i>${tick}</i>${p.base}</li>`:''}${p.feats.map(f=>`<li><i>${tick}</i>${f}</li>`).join('')}</ul>
       <a class="pbtn" href="${p.href}"><span>${p.cta}</span><i class="circ sm">${ic('arrow')}</i></a></article>`).join('')}</section>
   <section class="band split2"><div><div class="eyebrow">Before you buy</div><h2 class="h2x">Good to know.</h2></div>
     <div class="faq">${faqs.map(f=>`<details><summary>${f[0]}${ic('chev','fq')}</summary><p>${f[1]}</p></details>`).join('')}</div></section>
  </div>`;
}

/* ---------------- hub pages: aptitude tests and employers ---------------- */
const TEST_VIS={
  'numerical-reasoning':{motif:'bars',skills:'13 skills',measures:'Working with percentages, tables, ratios, currency and rates under time pressure.'},
  'verbal-reasoning':{motif:'lines',skills:'',measures:'Reading a passage and judging whether a statement follows from it.'},
  'logical-reasoning':{motif:'shapes',skills:'',measures:'Spotting the rule in a sequence of shapes or patterns.'},
  'situational-judgement':{motif:'people',skills:'',measures:'Choosing how to act in realistic work scenarios.'}};
/* ---- hand-drawn (sketch) illustration helpers ---- */
const RNG=s=>()=>{s=(s*16807)%2147483647;return (s-1)/2147483646};
const rl=(x1,y1,x2,y2,r,j=1.3)=>{let d='';for(let k=0;k<2;k++){const o=()=>(r()-.5)*j;const mx=(x1+x2)/2+(r()-.5)*j*2,my=(y1+y2)/2+(r()-.5)*j*2;d+=`M${(x1+o()).toFixed(1)} ${(y1+o()).toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${(x2+o()).toFixed(1)} ${(y2+o()).toFixed(1)}`}return d};
const rrect=(x,y,w,h,r)=>{const e=2.2;return rl(x-e,y,x+w+e,y,r)+rl(x+w,y-e,x+w,y+h+e,r)+rl(x+w+e,y+h,x-e,y+h,r)+rl(x,y+h+e,x,y-e,r)};
const rell=(cx,cy,rx,ry,r)=>{let d='';for(let k=0;k<2;k++){const n=20,s=r()*6.28;for(let i=0;i<=n+2;i++){const a=s+i/n*6.28,j=1+(r()-.5)*.09;d+=(i?'L':'M')+(cx+Math.cos(a)*rx*j).toFixed(1)+' '+(cy+Math.sin(a)*ry*j).toFixed(1)}}return d};
const hach=(x,y,w,h,gap,r)=>{let d='';for(let t=-h;t<w;t+=gap){const s0=Math.max(0,-t),s1=Math.min(h,w-t);if(s1-s0>1)d+=rl(x+t+s0,y+h-s0,x+t+s1,y+h-s1,r,.8)}return d};
const PP=(d,c='var(--deep)',w=2.2,extra='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const fillR=(x,y,w,h,c)=>`<rect x="${x+1.5}" y="${y+1.2}" width="${w}" height="${h}" fill="${c}"/>`;
const INK='var(--deep)',G1='var(--brand-2)',G2='var(--tint-2)',G3='var(--tint)';
const sketch=(vb,body)=>`<svg viewBox="${vb}" fill="none">${body}</svg>`;
const motifSvg={
  bars(){const r=RNG(7);let s=PP(rl(14,98,188,98,r)+rl(14,98,14,10,r));
    [[28,34,G3],[66,56,G2],[104,44,G3],[142,72,G2]].forEach(([x,h,c],i)=>{const y=98-h;s+=fillR(x,y,26,h,c)+PP(hach(x+1,y+1,24,h-2,6,r),i==3?G1:'var(--tint-2)',1.4)+PP(rrect(x,y,26,h,r))});
    const pts=[[30,52],[72,34],[112,44],[156,16]];pts.forEach((p,i)=>{if(i)s+=PP(rl(pts[i-1][0],pts[i-1][1],p[0],p[1],r),INK,2.4);s+=`<path d="${rell(p[0],p[1],3.2,3.2,r)}" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>`});
    return sketch('0 0 200 110',s)},
  lines(){const r=RNG(21);let s=fillR(40,12,120,88,'#fff')+PP(rrect(40,12,120,88,r));
    s+=fillR(54,44,92,10,G3)+PP(hach(54,44,92,10,5,r),G2,1.3);
    [[34,58],[50,38],[64,86],[80,50]].forEach(([y,end],i)=>{let d=`M54 ${y}`;for(let x=54;x<54+end*1.1;x+=10)d+=`q5 ${(i%2?-3:3)} 10 0`;s+=PP(d,INK,2)});
    s+=`<path d="${rell(152,88,14,14,r)}" fill="${G3}" stroke="${INK}" stroke-width="2"/>`+PP('M145 88l5 5 9-11',G1,3.2);
    return sketch('0 0 200 110',s)},
  shapes(){const r=RNG(33);let s='';
    s+=fillR(18,34,40,40,'#fff')+fillR(21,37,17,17,G3)+PP(hach(21,37,17,17,5,r),G1,1.6)+PP(rrect(18,34,40,40,r));
    s+=fillR(80,34,40,40,'#fff')+fillR(100,54,17,17,G3)+PP(hach(100,54,17,17,5,r),G1,1.6)+PP(rrect(80,34,40,40,r));
    s+=PP(rrect(142,34,40,40,r),INK,2.2,'stroke-dasharray="5 5"')+`<text x="162" y="64" text-anchor="middle" font-family="Caveat,cursive" font-weight="700" font-size="30" fill="${INK}">?</text>`;
    s+=PP(rl(62,54,76,54,r)+rl(70,49,76,54,r)+rl(70,59,76,54,r),INK,2)+PP(rl(124,54,138,54,r)+rl(132,49,138,54,r)+rl(132,59,138,54,r),INK,2);
    return sketch('0 0 200 110',s)},
  people(){const r=RNG(5);let s='';
    s+=`<path d="${rell(58,40,13,14,r)}" fill="${G3}" stroke="${INK}" stroke-width="2.2"/>`;
    s+=`<path d="M32 94Q32 62 58 60Q84 62 84 94Z" fill="${G3}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
    s+=`<path d="${rell(138,44,13,14,r)}" fill="${G2}" stroke="${INK}" stroke-width="2.2"/>`;
    s+=`<path d="M112 94Q112 66 138 64Q164 66 164 94Z" fill="${G2}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
    s+=PP(hach(114,78,48,14,6,r),G1,1.3,'opacity=".7"');
    s+=fillR(76,8,48,24,'#fff')+PP(rrect(76,8,48,24,r))+PP(rl(92,32,88,40,r)+rl(88,40,100,32,r))+PP('M88 20h.1M100 20h.1M112 20h.1',INK,4.5);
    return sketch('0 0 200 110',s)}
};
for(const k of Object.keys(motifSvg))motifSvg[k]=motifSvg[k]();
const EMP_ART={
  skyline(){const r=RNG(11);let s=PP(rl(10,98,190,98,r));
    [[22,36,24],[52,18,28],[86,50,22],[114,30,26],[146,44,24]].forEach(([x,y,w],i)=>{const h=98-y;s+=fillR(x,y,w,h,i%2?G3:'#fff')+PP(hach(x+1,y+1,w-2,h-2,7,r),i%2?G2:G3,1.2)+PP(rrect(x,y,w,h,r));for(let k=0;k<3;k++)s+=PP(rl(x+6,y+10+k*14,x+w-6,y+10+k*14,r,.6),INK,1.4)});
    return sketch('0 0 200 110',s)},
  columns(){const r=RNG(23);let s=PP('M24 38L100 10L176 38Z',INK,2.2,'fill="'+G3+'"')+PP(rl(24,38,176,38,r));
    [38,68,98,128,152].forEach(x=>{s+=fillR(x-6,44,12,46,'#fff')+PP(hach(x-5,45,10,44,6,r),G2,1.2)+PP(rrect(x-6,44,12,46,r))});
    s+=PP(rl(18,96,182,96,r)+rl(24,102,176,102,r),INK,2.2);return sketch('0 0 200 110',s)},
  coins(){const r=RNG(5);let s='';
    [[60,86,0],[60,74,0],[60,62,0],[130,86,0],[130,74,0],[130,62,0],[130,50,0],[130,38,0]].forEach(([cx,cy],i)=>{s+=`<path d="${rell(cx,cy,28,8,r)}" fill="${i%2?G3:'#fff'}" stroke="${INK}" stroke-width="2"/>`});
    s+=PP(hach(36,56,48,8,6,r),G1,1.2,'opacity=".6"');
    return sketch('0 0 200 110',s)},
  trend(){const r=RNG(41);let s=PP(rl(16,98,186,98,r)+rl(16,98,16,12,r));
    s+=fillR(30,60,22,38,G3)+PP(hach(31,61,20,36,6,r),G2,1.3)+PP(rrect(30,60,22,38,r));
    s+=fillR(66,44,22,54,G2)+PP(hach(67,45,20,52,6,r),G1,1.3)+PP(rrect(66,44,22,54,r));
    s+=PP('M24 54Q70 40 100 38T170 16',INK,2.6)+PP(rl(160,14,172,15,r)+rl(172,15,166,26,r),INK,2.4);
    s+=`<path d="${rell(120,66,16,16,r)}" fill="${G3}" stroke="${INK}" stroke-width="2"/>`+`<text x="120" y="73" text-anchor="middle" font-family="Caveat,cursive" font-weight="700" font-size="22" fill="${INK}">£</text>`;
    return sketch('0 0 200 110',s)},
  ledger(){const r=RNG(9);let s=fillR(44,10,112,90,'#fff')+PP(rrect(44,10,112,90,r));
    s+=PP(rl(70,10,70,100,r),G1,1.6);
    for(let i=0;i<5;i++){const y=28+i*15;s+=PP(rl(78,y,144,y,r,.6),INK,1.4)+PP(rl(50,y,64,y,r,.6),G2,1.6)}
    s+=fillR(78,56,66,10,G3)+PP(hach(78,56,66,10,5,r),G1,1.2);
    s+=`<path d="${rell(150,92,13,13,r)}" fill="${G3}" stroke="${INK}" stroke-width="2"/>`+PP('M144 92l4 4 8-9',G1,3);
    return sketch('0 0 200 110',s)},
  magnify(){const r=RNG(17);let s=fillR(30,12,92,84,'#fff')+PP(rrect(30,12,92,84,r));
    [28,42,56,70].forEach((y,i)=>{s+=PP(rl(42,y,i==3?80:108,y,r,.6),INK,1.4)});
    s+=`<path d="${rell(128,62,26,26,r)}" fill="${G3}" fill-opacity=".7" stroke="${INK}" stroke-width="2.6"/>`+PP(hach(112,50,32,24,6,r),G1,1.2,'opacity=".7"')+PP(rl(148,82,172,104,r),INK,5);
    return sketch('0 0 200 110',s)},
  case(){const r=RNG(29);let s=PP('M78 34V24Q78 16 86 16H114Q122 16 122 24V34',INK,2.2);
    s+=fillR(32,34,136,62,G3)+PP(hach(33,35,134,60,8,r),G2,1.2)+PP(rrect(32,34,136,62,r));
    s+=PP(rl(32,60,168,60,r),INK,2)+fillR(92,54,16,14,'#fff')+PP(rrect(92,54,16,14,r),INK,1.8);
    return sketch('0 0 200 110',s)},
  calc(){const r=RNG(3);let s=fillR(56,8,88,96,'#fff')+PP(rrect(56,8,88,96,r));
    s+=fillR(66,18,68,22,G3)+PP(hach(66,18,68,22,6,r),G1,1.2)+PP(rrect(66,18,68,22,r),INK,1.8);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){const x=68+j*22,y=50+i*17;s+=`<path d="${rell(x+8,y+6,8,6,r)}" fill="${(i+j)%3==0?G2:'#fff'}" stroke="${INK}" stroke-width="1.6"/>`}
    return sketch('0 0 200 110',s)}
};
const EMP_MOTIF={'HSBC':'skyline','Morgan Stanley':'columns','UBS':'coins','J.P. Morgan':'trend','Deloitte':'ledger','PwC':'magnify','KPMG':'case','EY':'calc'};
for(const k of Object.keys(EMP_ART))EMP_ART[k]=EMP_ART[k]();

const FORMULAS=[['Percentage change','(new − old) ÷ old × 100'],['Percentage points','new % − old %'],['Chained percentages','(1 + a) × (1 + b) − 1, not a + b'],['Ratio and proportion','part = total × (part ÷ sum of parts)'],['Currency conversion','multiply by the rate, or divide to go back'],['Reading tables','find the units first, then the row and column'],['Combined growth','multiply the growth factors together'],['Averages','total ÷ count; weighted: Σ(value × weight) ÷ Σ weights'],['Work rate','rate = work ÷ time; add rates when working together'],['Margin vs markup','margin = (price − cost) ÷ price; markup = (price − cost) ÷ cost'],['Break-even','fixed costs ÷ (price − variable cost per unit)'],['Share of total','part ÷ total × 100'],['Index numbers','value ÷ base value × 100']];

function testsBody(){
  return `<div class="hubgrid">${TESTS.map(t=>{const k=slug(t[0]),v=TEST_VIS[k]||{motif:'bars',measures:t[1]};
    return `<a class="hubcard" href="#/test/${k}"><div class="hubvis">${motifSvg[v.motif]}</div>
      <div class="hubbody"><h3>${t[0]}</h3><p>${v.measures}</p>
      <div class="hubfoot"><span class="muted small">${v.skills||'Practice and timed mode'}</span><span class="go">${ic('arrow')}</span></div></div></a>`}).join('')}</div>`;
}
function employersBody(){
  const mono=n=>n.split(/[ .&]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();
  return `
   ${EMPLOYERS.map(([sec,list])=>`<section style="margin-bottom:34px"><div class="sechead"><h2 class="h2x" style="font-size:clamp(24px,2.6vw,32px)">${sec}</h2><span class="muted small">${list.length} employers</span></div>
     <div class="hubgrid">${list.map(e=>`<a class="hubcard" href="#/employer/${slug(e)}"><div class="hubvis">${EMP_ART[EMP_MOTIF[e]]}</div>
       <div class="hubbody"><h3>${e}</h3><p>Practice in the common format for each stage.</p>
       <div class="hubfoot"><span class="muted small">Practice and timed mode</span><span class="go">${ic('arrow')}</span></div></div></a>`).join('')}</div></section>`).join('')}`;
}
function skillsBody(){
  return `<div class="mmgrid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${SKILLS.map((s,i)=>{const f=(FORMULAS.find(x=>x[0]===s)||[])[1]||'';
    return `<a class="mmcard" href="#/skill/${slug(s)}"><div class="row" style="justify-content:space-between"><h3 style="font-size:18px">${s}</h3><span class="go" style="width:32px;height:32px">${ic('arrow')}</span></div><p class="formula" style="margin:14px 0 0;font-size:14px">${f}</p></a>`}).join('')}</div>`;
}
const PRACTICE=[['employers','By employer',()=>EMPLOYERS.flatMap(e=>e[1]).length,employersBody,'Pick your <span class="acc-o">employer</span>','Practice in the common formats for each stage. These are not the employers’ real tests.'],
 ['tests','Aptitude tests',()=>TESTS.length,testsBody,'Choose a test type.','Lessons, practice and timed mode for each one.']];
function practicePage(sec){
  const cur=PRACTICE.find(p=>p[0]===sec)||PRACTICE[0];
  return `<div class="stack" style="gap:30px">
   <div><h1 class="display" style="font-size:clamp(34px,4vw,52px)">${cur[4]}</h1><p class="lead2">${cur[5]}</p></div>
   <nav class="seg" aria-label="Practice sections">${PRACTICE.map(p=>`<a class="${p[0]===cur[0]?'on':''}" href="#/practice/${p[0]}">${p[1]}<i>${p[2]()}</i></a>`).join('')}</nav>
   <div>${cur[3]()}</div></div>`;
}

/* ---------------- pages ---------------- */
function websiteOverview(){
  const faqs=[['Are these questions taken from the actual tests?','No. We write every question ourselves in the common formats, and never use employers’ or test publishers’ questions.'],
   ['Can this promise me a result?','No. Practice builds method and speed, and shows you where to focus.'],
   ['What does the free plan include?','One short test per type, with a score and full explanations.'],
   ['Why are some test types coming soon?','Every question is checked by hand first. A type goes live only when its bank has been reviewed.']];
  return `<div class="stack" style="gap:60px">
   <section class="hero2"><div>
     <div class="crumb">Home <span>/</span> Practise <span>/</span> <b>Assessment Prep</b></div>
     <div class="eyebrow" style="margin-top:22px">Online test practice</div>
     <h1 class="display">Learn the method. Then build the speed.</h1>
     <p class="lead2">Practice for graduate online tests, with a worked method for every question.</p>
     <div class="row" style="gap:22px;flex-wrap:wrap;margin-top:26px"><a class="pill big" href="#/test/numerical-reasoning"><span>Start practising</span><i class="circ">${ic('arrow')}</i></a><a class="tlink" href="#/start">Read Start here ${ic('arrow')}</a></div>
     <div class="statline"><div><b>124</b><span>practice questions</span></div><div><b>13</b><span>skills with lessons</span></div><div><b>8</b><span>employer packs</span></div></div><div class="dotline"><span>Numerical</span><i></i><span>Verbal</span><i></i><span>Logical</span><i></i><span>Situational judgement</span></div>
   </div>${panel()}</section>

   ${compareBlock()}

   ${previewBlock()}

   <section><div class="eyebrow">Test types</div><h2 class="h2x">Pick a test.</h2>
     <div class="types" style="margin-top:22px">${TESTS.map(t=>t[3]?`<a class="type" href="#/test/${slug(t[0])}"><span class="ic">${ic(t[2])}</span><div><h3>${t[0]} <span class="chip">Open</span></h3><p>${t[1]}</p></div></a>`:`<div class="type soon"><span class="ic">${ic(t[2])}</span><div><h3>${t[0]} <span class="chip grey">Coming soon</span></h3><p>${t[1]}</p></div></div>`).join('')}</div></section>

   <section class="band"><div class="eyebrow">How it works</div><h2 class="h2x">Four steps.</h2>
     <div class="steps4">
      <div class="s4"><b>01</b><h3>Learn</h3><p>A short lesson per skill.</p></div>
      <div class="s4"><b>02</b><h3>Practise</h3><p>Feedback after every question.</p></div>
      <div class="s4"><b>03</b><h3>Time yourself</h3><p>Countdown, flags, full review.</p></div>
      <div class="s4"><b>04</b><h3>Repeat</h3><p>Missed questions come back.</p></div></div></section>

   <section class="band split2"><div><div class="eyebrow">FAQs</div><h2 class="h2x">Questions.</h2></div>
     <div class="faq">${faqs.map(f=>`<details><summary>${f[0]}${ic('chev','fq')}</summary><p>${f[1]}</p></details>`).join('')}</div></section>
  </div>`;
}

function employer(name){
  const t=[['Numerical','chip'],['Verbal','chip'],['Situational judgement','chip']];
  return `<div class="cols"><div class="stack">
   <div><div class="crumbs">Practise by employer · ${(EMPLOYERS.find(e=>e[1].includes(name))||[''])[0]}</div>
    <h1 class="h1" style="margin-top:0">${name}</h1>
    <p class="lead">General practice for the online tests commonly used at this stage of graduate hiring.</p>
    <div class="row" style="margin-top:12px;flex-wrap:wrap">${t.map(x=>`<span class="${x[1]}">${x[0]}</span>`).join('')}</div></div>
   <div class="note-wide card" style="background:var(--amber-bg);border-color:#f0dcb4;box-shadow:none;padding:14px 18px;font-size:14px"><b>Practice in the common format.</b> This is not ${name}'s real test and the questions are not theirs.</div>
   <div class="card"><h2 class="sh">The process, stage by stage</h2>
     <div class="timeline">
      <div class="tl"><h4>Application</h4><p>Online form and CV.</p></div>
      <div class="tl"><h4>Online tests</h4><p>Often numerical and verbal reasoning, sometimes situational judgement.</p></div>
      <div class="tl"><h4>Video or phone interview</h4><p>Not covered here: this can't be practised on a web page.</p></div>
      <div class="tl"><h4>Assessment centre or final interviews</h4><p>Group tasks and case interviews are not covered here.</p></div></div></div>
   <div class="grid2"><div class="card"><h2 class="sh">Preparation tips</h2><ul class="list"><li>Learn the method for each skill before you race the clock.</li><li>Practise at your target pace per question, not your best pace.</li><li>Answer every question. Flag and return rather than getting stuck.</li></ul></div>
   <div class="card"><h2 class="sh">What this pack leaves out</h2><ul class="list"><li>Game-based tasks</li><li>Video interviews</li><li>Group exercises and case interviews</li></ul></div></div>
   <div class="grid2"><a class="card type" href="#/assess?type=numerical&mode=practice&timer=ok" style="box-shadow:none"><span class="ic">${ic('book')}</span><div><h3>Practice pack</h3><p>8 questions, untimed, feedback after each.</p></div></a>
   <a class="card type" href="#/assess?type=numerical&mode=test&timer=ok" style="box-shadow:none"><span class="ic">${ic('clock')}</span><div><h3>Timed pack</h3><p>10 questions against a countdown. Review at the end.</p></div></a></div>
   </div>${panel('Start this pack')}</div>`;
}

const LESSON={formula:'Change % = (new − old) ÷ old × 100',steps:['Write down the old value. It is always the base.','Subtract: new − old.','Divide by the old value, then multiply by 100.','Check the sign: a fall is negative.'],traps:['Dividing by the new value instead of the old one.','Subtracting two percentages and calling it a percentage change. That is percentage points.'],pace:'About 45 s per question once the method is automatic.'};
function skill(name){
  return `<div class="cols"><div class="stack"><div><div class="crumbs">Practise by skill · Lesson</div><h1 class="h1" style="margin-top:0">${name}</h1><p class="lead">A two-minute lesson, then practice. You can come back to this page from any question.</p><div class="row" style="margin-top:12px"><span class="chip">13 questions in the bank</span><span class="chip blue">Target 60 s</span></div></div>
   <div class="card"><div class="eyebrow">The approach</div><div class="formula" style="margin:10px 0 16px">${LESSON.formula}</div><h2 class="sh">Step by step</h2><ol class="list">${LESSON.steps.map(s=>`<li>${s}</li>`).join('')}</ol></div>
   <div class="grid2"><div class="trapbox"><b>Traps to watch for</b><ul class="list">${LESSON.traps.map(s=>`<li>${s}</li>`).join('')}</ul></div><div class="card" style="box-shadow:none"><h2 class="sh">Pace</h2><p class="muted" style="margin:6px 0 0">${LESSON.pace}</p></div></div>
   <div><a class="btn" href="#/assess?type=numerical&mode=practice&timer=ok">Start practising ${ic('arrow')}</a></div></div>
   ${panel()}</div>`;
}
function testPage(name){
  const t=TESTS.find(x=>slug(x[0])===name)||TESTS[0],k=slug(t[0]),v=TEST_VIS[k]||{motif:'bars'};
  const tile=(cls,h,sub,href)=>`<a class="khc lg ${cls}" href="${href}"><span><b>${h}</b><small>${sub}</small></span>${ic('arrow')}</a>`;
  if(k==='numerical-reasoning'&&typeof NM!=='undefined')return `<div class="cols"><div class="stack"><div><div class="crumbs">Aptitude tests</div><h1 class="h1" style="margin-top:6px">${t[0]}</h1><p class="lead">${t[1]}</p></div>${NM.page()}</div>${panel()}</div>`;
  if(k==='logical-reasoning'&&typeof LG!=='undefined')return `<div class="cols"><div class="stack"><div><div class="crumbs">Aptitude tests</div><h1 class="h1" style="margin-top:6px">${t[0]}</h1><p class="lead">${t[1]}</p></div>${LG.page()}</div>${panel()}</div>`;
  return `<div class="cols"><div class="stack"><div><div class="crumbs">Aptitude tests</div><h1 class="h1" style="margin-top:6px">${t[0]}</h1><p class="lead">${t[1]}</p></div>
   <div class="hubvis" style="border-radius:24px;height:170px">${motifSvg[v.motif]}</div>
   ${t[3]?(()=>{const ty=k==='situational-judgement'?'situational':'numerical',sj=ty==='situational';return `<div class="qgrid">${tile('green','Practice mode',sj?'Untimed. Pick the most and least effective response, then see why.':'Untimed. Method, quick check and trap after each question.','#/assess?type='+ty+'&mode=practice&timer=ok')}${tile('blue','Test mode',sj?'Countdown, no feedback until the end. 10 scenarios.':'Countdown, flags, no feedback until the end.','#/assess?type='+ty+'&mode=test&timer=ok')}</div>`+(sj?`<div class="card"><h2 class="sh">How it works</h2><p class="muted">Each scenario has four possible responses. Choose the most effective one and the least effective one. You score a mark for each. Every scenario ends with the principle behind the ranking.</p></div>`:`<div class="card"><h2 class="sh">Skills in this test</h2><div class="skillchips">${SKILLS.map(s=>`<a class="chip big" href="#/skill/${slug(s)}">${s}</a>`).join('')}</div></div>`)})()
   :`<div class="card"><h2 class="sh">This bank is being written and reviewed.</h2><p class="muted">Every question is checked by hand before you see it. You can preview the screen layout from the bar at the bottom of this preview.</p></div>`}
  </div>${panel()}</div>`;
}

/* ---- sketch charts for Home only ---- */
const SK={ink:'var(--deep)'};
const skBar=(pct,low,target,seed,W=360)=>{const r=RNG(seed),x0=3,w=W-6,fw=Math.max(6,w*pct/100),c=low?'#e8861b':'var(--brand-2)',lc=low?'#f6dcb8':'var(--tint)';
  return `<svg class="sk" viewBox="0 0 ${W} 18" fill="none" aria-hidden="true"><rect x="${x0+1.2}" y="4.2" width="${fw}" height="10" fill="${lc}"/>${PP(hach(x0+1,4,fw,10,4.5,r),c,1.4)}${PP(rrect(x0,3,w,12,r),SK.ink,1.8)}${PP(rl(x0+w*target/100,0,x0+w*target/100,18,r,.8),SK.ink,2.4)}</svg>`};
const skScale=(overall)=>{const r=RNG(11),W=720,a=24,b=696,px=v=>a+(b-a)*(v-40)/50,zones=[[40,50,'#ef8f8f'],[50,60,'#f1a96f'],[60,70,'#e8c97d'],[70,90,'var(--tint-2)']];let s='';
  zones.forEach(([f,t,c])=>{s+=`<rect x="${px(f)}" y="15" width="${px(t)-px(f)}" height="14" fill="${c}" opacity=".35"/>`+PP(hach(px(f),15,px(t)-px(f),14,6,r),c,1.5)});
  s+=PP(rrect(a,14,b-a,16,r),SK.ink,2);[50,60,70].forEach(v=>s+=PP(rl(px(v),8,px(v),36,r,.8),SK.ink,2));
  const tx=px(overall);s+=`<path d="${rell(tx,22,17,13,r)}" fill="#ffffff" stroke="${SK.ink}" stroke-width="2.2"/>`+PP(hach(tx-9,16,18,12,4,r),'var(--brand-2)',1.4);
  return `<svg class="sk" viewBox="0 0 ${W} 44" fill="none" aria-hidden="true">${s}</svg>`};
const BL={ink:'#1b3a63',b1:'#3b82c4',b2:'#9cc4ea',b3:'#d6e6f7'};
const skProgress=(vals,target)=>{const r=RNG(31),W=720,H=150,x0=46,base=112,top=14,ph=base-top,pw=W-x0-8,n=vals.length,step=pw/n,bw=step*.56,py=v=>base-ph*v/100;let s='';
  [25,50,75,100].forEach(v=>{s+=PP(`M${x0} ${py(v)}H${W-8}`,'#c9d8ea',1,'stroke-dasharray="2 5"')+`<text x="${x0-8}" y="${py(v)+4}" text-anchor="end" font-family="Bricolage Grotesque,sans-serif" font-size="11" fill="#5b6f8a">${v}%</text>`});
  s+=`<text x="${x0-8}" y="${base+4}" text-anchor="end" font-family="Bricolage Grotesque,sans-serif" font-size="11" fill="#5b6f8a">0%</text>`;
  vals.forEach((v,i)=>{const x=x0+i*step+(step-bw)/2,h=ph*v/100,y=base-h,last=i===n-1;
    s+=`<rect x="${x+1.2}" y="${y+1.2}" width="${bw}" height="${h}" fill="${last?BL.b2:BL.b3}"/>`+PP(hach(x+1,y+1,bw-1,h-1,5,r),last?BL.b1:BL.b2,1.4)+PP(rrect(x,y,bw,h,r),BL.ink,2);
    s+=`<text x="${x+bw/2}" y="${base+17}" text-anchor="middle" font-family="Bricolage Grotesque,sans-serif" font-size="12" fill="#5b6f8a">Wk ${i+1}</text>`;
    if(last)s+=`<text x="${x+bw/2}" y="${y-7}" text-anchor="middle" font-family="Bricolage Grotesque,sans-serif" font-weight="800" font-size="14" fill="${BL.ink}">${v}%</text>`});
  s+=PP(rl(x0,base,W-8,base,r),BL.ink,2)+PP(rl(x0,top-4,x0,base,r),BL.ink,2);
  s+=PP(`M${x0} ${py(target)}H${W-8}`,BL.b1,2.4,'stroke-dasharray="7 6"');
  s+=`<text x="${x0+6}" y="${py(target)-6}" font-family="Bricolage Grotesque,sans-serif" font-weight="700" font-size="12" fill="${BL.b1}">Target ${target}%</text>`;
  return `<svg class="sk" viewBox="0 0 ${W} ${H}" fill="none" role="img" aria-label="Weekly accuracy over eight weeks, rising from ${vals[0]}% to ${vals[n-1]}%, against a ${target}% target">${s}</svg>`};
const skWeek=(days)=>{const r=RNG(77),W=360,H=130,base=100;let s=PP(rl(8,base,W-8,base,r),SK.ink,2);
  days.forEach((d,i)=>{const x=22+i*49,h=Math.max(d[1]*6,0);if(h){s+=`<rect x="${x+1.2}" y="${base-h+1.2}" width="30" height="${h}" fill="var(--tint)"/>`+PP(hach(x+1,base-h+1,29,h-1,5,r),'var(--brand-2)',1.4)+PP(rrect(x,base-h,30,h,r),SK.ink,2)}
    else s+=PP(rl(x,base-3,x+30,base-3,r,.8),'#9db3aa',2);
    s+=`<text x="${x+15}" y="122" text-anchor="middle" font-family="Bricolage Grotesque,sans-serif" font-weight="700" font-size="18" fill="#4f625b">${d[0]}</text>`});
  return `<svg class="sk" viewBox="0 0 ${W} ${H}" fill="none" aria-hidden="true">${s}</svg>`};

/* ---------------- home: our components, styled in the InternCrawl / Module Manager language (sample data) ---------------- */
function home(){
  const T70=70,weak=[['Percentage points',52],['Margin vs markup',58],['Chained percentages',66]];
  const gap=v=>`${T70-v} points below the ${T70}% target`;
  const row=s=>`<a class="nwrow" href="#/skill/${slug(s[0])}"><span><b>${s[0]}</b><small>${gap(s[1])}</small></span><i>${s[1]}%</i></a>`;
  const q=(cls,t,sub,href)=>`<a class="khc lg ${cls}" href="${href}"><span><b>${t}</b><small>${sub}</small></span>${ic('arrow')}</a>`;
  const days=Math.max(0,Math.round((new Date(2026,11,25)-new Date(new Date().getFullYear()===2026?new Date():new Date(2026,11,12)).setHours(0,0,0,0))/864e5));
  return `<div class="stack" style="gap:18px">
   <section class="mmhead homehead">
     <div><h1 class="display" style="font-size:clamp(34px,4vw,52px);margin-top:6px">What to do next.</h1></div>
     <a class="pinned" href="#/tools/planner"><div><small>Pinned from Tools</small><b>${days} days</b><span>to your HSBC online test on 25 Dec</span></div><span class="go">${ic('arrow')}</span></a>
   </section>
   <div class="homerow">
   <section><div class="kcard hot lg cu"><div class="hh"><div><div class="eyebrow">From InternCrawl</div><h2>Coming up</h2></div></div>
     <div class="cu-top"><div><div class="cu-tag"><span>Online test</span><span class="b">In stage today</span></div><h4>HSBC</h4><p>Summer Analyst · cognitive test</p></div>
       <div class="cu-date"><small>Deadline</small><b>25 Dec</b></div></div>
     <div class="cu-sketch" aria-label="The four aptitude test types">${[['bars','Numerical'],['lines','Verbal'],['shapes','Logical'],['people','Situational']].map(([k,l])=>`<div class="cu-m">${motifSvg[k]}<span>${l}</span></div>`).join('')}</div>
     <div class="cu-act"><a class="btn sm" href="#/practice/tests">Choose what to revise</a><a class="tlink small" href="#/back">Open InternCrawl</a></div>
     <p class="cu-note">Practice in the common format, not the real test.</p></div></section>
   <section><div class="mmcard"><div class="hh"><div><div class="eyebrow">Your accuracy</div><h2>Needs work</h2></div><span class="muted small">Tap one for its lesson</span></div>${weak.map(row).join('')}<div class="nextline"><div><div class="mmcrumb">Practise this next</div><b>Percentage points</b><span class="small muted">52% correct, 71 s of a 60 s target</span></div><a class="btn sm" href="#/skill/percentage-points">Start lesson</a></div></div></section>
   </div>
   <div class="qgrid q3">${q('green','Continue practising','Numerical, question 9 of 25','#/assess?type=numerical&mode=practice&timer=ok')}${q('blue','Timed numerical test','25 questions, 25 minutes','#/assess?type=numerical&mode=test&timer=ok')}${q('amber','Back for review','5 questions due tomorrow','#/score')}</div>
   <div class="addrow" id="addrow">${addRow()}</div>
  </div>`;
}
const pinHref=slug=>slug==='tracker'?'#/back':'#/tools/'+slug;
function addRow(){
  return state.pins.map(sl=>{const t=TOOLS.find(x=>x[0]===sl);return `<a class="pintile" href="${pinHref(sl)}"><span class="pm">${toolSvg[t[3]]()}</span><b>${t[1]}</b></a>`}).join('')
   +`<button type="button" class="addtools" id="addtools"><span aria-hidden="true">+</span> Add tools</button>`;
}
function openToolPicker(){
  const ov=document.createElement('div');ov.className='tpov';ov.id='tpov';
  const close=()=>{ov.parentNode&&ov.parentNode.removeChild(ov);document.removeEventListener('keydown',esc)};
  const esc=e=>{if(e.key==='Escape')close()};
  const render=()=>{ov.innerHTML=`<div class="tpbox" role="dialog" aria-label="Add tools to Home"><div class="tphead"><div><div class="eyebrow">Home</div><h3>Add tools</h3></div><button type="button" class="tpx" id="tpx" aria-label="Close">×</button></div>
    <p class="muted small" style="margin:0 0 12px">Pick the tools you want one tap away on Home.</p>
    <div class="tplist">${TOOLS.map(t=>{const on=state.pins.includes(t[0]);return `<button type="button" class="tpitem${on?' on':''}" data-tp="${t[0]}"><span class="pm">${toolSvg[t[3]]()}</span><span><b>${t[1]}</b><small>${t[2]}</small></span><i class="tpck">${on?'✓':'+'}</i></button>`}).join('')}</div>
    <div class="tpfoot"><button type="button" class="btn sm" id="tpdone">Done</button></div></div>`;
    $$('[data-tp]',ov).forEach(b=>b.onclick=()=>{const k=b.dataset.tp,i=state.pins.indexOf(k);if(i<0)state.pins.push(k);else state.pins.splice(i,1);render();const r=$('#addrow');if(r)r.innerHTML=addRow();bindAdd()});
    $('#tpx',ov).onclick=close;$('#tpdone',ov).onclick=close;ov.onclick=e=>{if(e.target===ov)close()}};
  document.addEventListener('keydown',esc);render();document.body.appendChild(ov);
}
function bindAdd(){const b=$('#addtools');if(b)b.onclick=openToolPicker}

function score(){
  const sk=[['Percentage points',52,71,60,'You often pick the percentage-points trap.'],['Margin vs markup',58,88,60,''],['Chained percentages',66,64,60,''],['Reading tables',74,52,60,''],['Currency conversion',90,41,45,''],['Work rate',92,38,45,'']];
  return `<div class="stack" style="gap:18px"><section class="mmhead scorehead"><div><h1 class="display" style="font-size:clamp(30px,3.4vw,44px);margin-top:6px">How you're doing.</h1><p class="muted small" style="margin:10px 0 0;max-width:30ch">Accuracy and pace across your practice answers.</p></div>
   <div class="mmscale prog"><div class="progcap"><b>Weekly accuracy</b><span>% of answers correct, by week of practice</span></div><div class="mmsk">${skProgress([20,24,29,36,46,58,66,71],70)}</div></div></section>
   <div class="mmkpis"><div class="mmkpi"><small>Questions answered</small><b>142</b><span class="mmpill">across 13 skills</span></div><div class="mmkpi"><small>Accuracy</small><b>71%</b><span class="mmpill">+6 points on last week</span></div><div class="mmkpi"><small>Average time</small><b>52 s</b><span class="mmpill">of a 60 s target</span></div><div class="mmkpi"><small>Mock exams</small><b>3</b><span class="mmpill">best 17 of 25</span></div></div>
   <div class="cols" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start"><div class="card"><h2 class="sh">Accuracy by skill, weakest first</h2><p class="muted small" style="margin:2px 0 14px">Accuracy, with average time against the target pace.</p>
     <div class="bars">${sk.map(s=>`<div class="bar"><div class="top2"><span><b>${s[0]}</b></span><span class="muted small">${s[1]}% correct · ${s[2]} s of a ${s[3]} s target</span></div>${skBar(s[1],s[1]<70,70,s[0].length*13,700)}</div>`).join('')}</div></div>
    <div class="stack-s"><div class="card"><h2 class="sh">Mistakes you repeat</h2><ul class="list"><li>Percentage-points trap: 6 times</li><li>Divided by the new value: 4 times</li><li>Markup instead of margin: 3 times</li></ul></div>
    <div class="card"><h2 class="sh">Back for review</h2><p class="small muted" style="margin:6px 0 0">5 questions due tomorrow, 3 in a few days, 2 next week.</p><a class="tlink small" style="display:inline-block;margin-top:10px" href="#/assess?type=numerical&mode=practice&timer=ok">Start a review</a></div></div></div></div>`;
}

/* ---------------- tools: help with the application process ---------------- */
const TOOLS=[
 ['planner','Prep planner','Enter your test date and weekly hours. Get a week-by-week plan.','cal'],
 ['pace','Pace calculator','Seconds per question for any test, plus where you should be half-way.','clock'],
 ['checklist','Test-day checklist','Ten things to sort before you click the invitation link.','check'],
 ['adjustments','Adjustments request','Draft a message asking an employer about adjustments, such as extra time.','mail'],
 ['formulas','Formula sheet','The method behind each of the 13 numerical skills, on one page.','formula'],
 ['tracker','Application tracker','Your applications and test dates live in InternCrawl.','board']
];
const toolSvg={
 cal(){const r=RNG(3);let s=fillR(36,16,128,80,'#fff')+PP(rrect(36,16,128,80,r))+fillR(36,16,128,18,G3)+PP(hach(37,17,126,16,5,r),G2,1.3)+PP(rrect(36,16,128,18,r));
  [60,100].forEach(x=>s+=PP(rl(x,8,x,24,r),INK,3));
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){const x=48+i*28,y=44+j*16;if(i==2&&j==1)s+=`<path d="${rell(x+7,y+6,10,8,r)}" fill="${G3}" stroke="${INK}" stroke-width="2"/>`;else s+=PP(rl(x,y+6,x+14,y+6,r,.8),'#7f948b',2)}
  return sketch('0 0 200 110',s)},
 clock(){const r=RNG(9);let s=`<path d="${rell(100,56,38,38,r)}" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>`+PP(rl(100,56,100,32,r)+rl(100,56,118,64,r),INK,3);
  s+=PP(rl(92,12,108,12,r)+rl(100,12,100,18,r),INK,2.6)+PP(hach(66,48,10,16,4,r),G1,1.3);
  [[100,24],[132,56],[100,88],[68,56]].forEach(([x,y])=>s+=PP(rl(x,y,x+(x==132?-4:x==68?4:0),y+(y==24?4:y==88?-4:0),r,.6),INK,2));
  return sketch('0 0 200 110',s)},
 check(){const r=RNG(14);let s=fillR(50,10,100,92,'#fff')+PP(rrect(50,10,100,92,r));
  [28,52,76].forEach((y,i)=>{s+=PP(rrect(62,y,14,14,r),INK,2)+(i<2?PP(`M64 ${y+7}l4 5 8-11`,G1,3):'')+PP(rl(88,y+7,138,y+7,r),i<2?'#7f948b':INK,2.4)});
  return sketch('0 0 200 110',s)},
 mail(){const r=RNG(18);let s=fillR(30,24,140,70,'#fff')+PP(rrect(30,24,140,70,r))+PP(rl(32,26,100,66,r)+rl(100,66,168,26,r),INK,2.2);
  s+=`<path d="${rell(160,24,13,13,r)}" fill="${G3}" stroke="${INK}" stroke-width="2"/>`+PP('M154 24l4 4 8-9',G1,2.8)+PP(hach(40,70,40,18,5,r),G2,1.2);
  return sketch('0 0 200 110',s)},
 formula(){const r=RNG(22);let s=fillR(36,10,128,92,'#fff')+PP(rrect(36,10,128,92,r));
  s+=`<text x="100" y="52" text-anchor="middle" font-family="Bricolage Grotesque,sans-serif" font-weight="700" font-size="30" fill="${INK}">(b − a) ÷ a</text>`+PP(rl(60,64,140,64,r),INK,2)+`<text x="100" y="92" text-anchor="middle" font-family="Bricolage Grotesque,sans-serif" font-weight="700" font-size="26" fill="${G1}">× 100</text>`;
  return sketch('0 0 200 110',s)},
 board(){const r=RNG(27);let s='';[[24,24],[76,24],[128,24]].forEach(([x,y],i)=>{s+=PP(rrect(x,y,48,76,r),INK,2);s+=fillR(x+6,y+8,36,16,i==1?G2:G3)+PP(rrect(x+6,y+8,36,16,r),INK,1.8);if(i<2)s+=PP(rrect(x+6,y+32,36,20,r),INK,1.8)+PP(hach(x+7,y+33,34,18,5,r),G1,1.2)});
  return sketch('0 0 200 110',s)}
};
const toolHead=(k,t,lead)=>`<div><a class="tlink small" href="#/practice/employers" style="padding:0">← Back to practice</a><h1 class="h1" style="margin-top:12px">${t}</h1><p class="lead">${lead}</p></div>`;

// There is no Tools page any more: tools are added to Home with the "Add tools" button and open from there.
function toolsHub(){return home()}

function plannerOut(){
  const d=$('#pdate').value,h=+$('#phrs').value,o=$('#pout');
  if(!d||!h){o.innerHTML='';return}
  const days=Math.ceil((new Date(d+'T00:00:00')-new Date(new Date().toDateString()))/864e5);
  if(days<0){o.innerHTML='<div class="mmcard"><p class="muted" style="margin:0">That date has passed. Pick a date in the future.</p></div>';return}
  const weeks=Math.max(1,Math.min(12,Math.ceil(days/7))),learn=Math.max(1,Math.round(weeks*.4)),mock=weeks>=3?Math.max(1,Math.round(weeks*.2)):0,timed=weeks-learn-mock;
  const phase=i=>i<learn?0:i<learn+timed?1:2,names=['Learn the methods','Timed sets, weakest skill first','Full timed mocks, review every miss'],cols=['var(--tint-2)','var(--brand-2)','var(--deep)'];
  const r=RNG(55),W=Math.max(360,weeks*52),H=120,bw=Math.min(34,(W-20)/weeks-10);let s=PP(rl(6,100,W-6,100,r),INK,2);
  for(let i=0;i<weeks;i++){const x=14+i*((W-28)/weeks),hh=Math.max(14,Math.min(86,h*10));s+=`<rect x="${x+1.2}" y="${100-hh+1.2}" width="${bw}" height="${hh}" fill="var(--tint)"/>`+PP(hach(x+1,100-hh+1,bw-1,hh-1,5,r),cols[phase(i)],1.4)+PP(rrect(x,100-hh,bw,hh,r),INK,2)+`<text x="${x+bw/2}" y="116" text-anchor="middle" font-family="Bricolage Grotesque,sans-serif" font-weight="700" font-size="15" fill="#4f625b">${i+1}</text>`}
  const note=days<7?'Less than a week left. Focus on the pace calculator and one or two timed sets.':'';
  o.innerHTML=`<div class="mmgrid2"><div class="mmcard"><h3>${days} day${days===1?'':'s'} to go</h3><p class="muted small" style="margin:4px 0 14px">About ${Math.round(days/7*h)} hours of practice at ${h} hours a week. Bars show hours per week.</p><svg class="sk" viewBox="0 0 ${W} ${H}" fill="none">${s}</svg>${note?`<p class="small" style="margin:12px 0 0">${note}</p>`:''}</div>
   <div class="mmcard"><h3>Your plan</h3><div class="timeline" style="margin-top:16px">${[[0,learn],[1,timed],[2,mock]].filter(p=>p[1]>0).map(([k,n])=>`<div class="tl"><h4>${names[k]}</h4><p>${n} week${n>1?'s':''}</p></div>`).join('')}</div><p class="muted small" style="margin:6px 0 0">A rough split, not a promise. Adjust it to the skills you find hardest.</p></div></div>`;
  sketchTimelines();
}
const CHECK=['Read the invitation for the time limit and the rules.','Check what you are allowed to use: calculator, pen, scrap paper.','Find a quiet room and tell people you are not to be disturbed.','Plug in your laptop and check your internet connection.','Close other tabs and silence notifications.','Check when the test link expires.','Ask about adjustments before the test, not during it.','Have a pen and scrap paper ready.','Water nearby, and a short break before you start.','Do one timed practice set the day before.'];
function toolPage(k){
  const t=TOOLS.find(x=>x[0]===k);if(!t)return toolsHub();
  const head=toolHead(k,t[1],t[2]);
  if(k==='planner'){const d=new Date(Date.now()+21*864e5).toISOString().slice(0,10);
    return `<div class="stack">${head}<div class="mmcard"><div class="calc"><div><label for="pdate">Test date</label><input id="pdate" type="date" value="${d}"></div><div><label for="phrs">Hours per week</label><input id="phrs" type="number" value="4" min="1" max="30"></div></div></div><div id="pout"></div></div>`}
  if(k==='pace')return `<div class="stack">${head}<div class="mmcard" style="max-width:560px"><div class="calc"><div><label for="nq">Number of questions</label><input id="nq" type="number" value="25" min="1"></div><div><label for="tm">Time allowed (minutes)</label><input id="tm" type="number" value="25" min="1"></div></div><div id="calcout"></div></div></div>`;
  if(k==='checklist')return `<div class="stack">${head}<div class="mmcard" style="max-width:720px"><p class="muted small" style="margin:0 0 12px" id="chkn"></p>${CHECK.map((c,i)=>`<label class="chk"><input type="checkbox" data-c="${i}" ${state.chk.has(i)?'checked':''}><span>${c}</span></label>`).join('')}</div></div>`;
  if(k==='adjustments')return `<div class="stack">${head}<div class="mmgrid2"><div class="mmcard"><div class="stack-s" style="display:flex;flex-direction:column;gap:14px"><div><label for="an">Your name</label><input id="an" value="Your name"></div><div><label for="ae">Employer</label><input id="ae" value="the company"></div><div><label for="ar">Role</label><input id="ar" value="the graduate scheme"></div><div><label for="aw">What would help</label><select id="aw"><option>extra time on timed tests</option><option>a screen-reader-friendly version of the tests</option><option>short breaks during the tests</option><option>another adjustment, which I can explain</option></select></div></div></div>
   <div class="mmcard"><h3>Your message</h3><textarea id="aout" rows="11" readonly></textarea><div style="margin-top:12px"><button class="btn sm" id="acopy">Copy message</button></div><p class="muted small" style="margin:12px 0 0">Employers decide adjustments themselves, and some ask for evidence. Check their own guidance too.</p></div></div></div>`;
  if(k==='formulas'){const F=FORMULAS;
    return `<div class="stack">${head}<div class="mmgrid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${F.map(f=>`<a class="mmcard" href="#/skill/${slug(f[0])}"><h3 style="font-size:17px">${f[0]}</h3><p class="formula" style="margin:12px 0 0;font-size:14.5px">${f[1]}</p></a>`).join('')}</div><p class="muted small">Each links to its lesson. Always check the question for which value is the base.</p></div>`}
  return toolsHub();
}
function bindTools(){
  const h=location.hash;
  if(h==='#/tools/planner'){['pdate','phrs'].forEach(i=>$('#'+i).oninput=plannerOut);plannerOut()}
  if(h==='#/tools/pace'){bindStart()}
  if(h==='#/tools/checklist'){const f=()=>$('#chkn').textContent=`${state.chk.size} of ${CHECK.length} done`;$$('[data-c]').forEach(c=>c.onchange=()=>{c.checked?state.chk.add(+c.dataset.c):state.chk.delete(+c.dataset.c);f()});f()}
  if(h==='#/tools/adjustments'){const f=()=>$('#aout').value=`Hello,\n\nMy name is ${$('#an').value}. I am applying for ${$('#ar').value} at ${$('#ae').value} and I have been invited to complete online tests.\n\nI would like to ask about adjustments, in particular ${$('#aw').value}. I can share supporting information if you need it.\n\nCould you tell me how to request this before I start the tests, and whether my test link would need to be reissued?\n\nThank you,\n${$('#an').value}`;
    ['an','ae','ar','aw'].forEach(i=>$('#'+i).oninput=f);f();$('#acopy').onclick=async()=>{try{await navigator.clipboard.writeText($('#aout').value);$('#acopy').textContent='Copied'}catch(e){$('#aout').select()}}}
}

function bindStart(){
  const f=()=>{const n=+$('#nq').value,m=+$('#tm').value;if(!n||!m)return;const s=Math.round(m*60/n),half=Math.floor(n/2);
    $('#calcout').innerHTML=`<div class="out"><b>${s} s</b> per question<div class="small muted" style="margin-top:4px">At question ${half} of ${n}, you should be about ${Math.round(m/2)} min of ${m} min in.</div><div class="pace"><i style="left:50%"></i><em style="left:50%">Half-way marker</em></div><div style="height:18px"></div></div>`};
  $('#nq').oninput=f;$('#tm').oninput=f;f();
}

/* ---------------- assessment ---------------- */
const NAMES={numerical:'Numerical Reasoning',verbal:'Verbal Reasoning',logical:'Logical Reasoning',situational:'Situational Judgement'};
const TIMER_START={ok:24*60+58,warn:12*60+24,bad:4*60+10},TOTAL=25*60;
let T={q:8,picked:null,revealed:false,flags:new Set([5]),done:new Set([1,2,3,4,6,7]),left:0,iv:null,p:null,answers:{}};
const mmss=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
const tcls=l=>l/TOTAL>.5?'ok':l/TOTAL>.2?'warn':'bad';
const quad=(pos,fill='var(--brand-2)')=>{const q=[[40,6],[40,40],[6,40],[6,6]][pos];
  return `<svg viewBox="0 0 80 80"><defs><clipPath id="qc"><rect x="6" y="6" width="68" height="68" rx="7"/></clipPath></defs><rect x="6" y="6" width="68" height="68" rx="7" fill="#ffffff"/><rect x="${q[0]}" y="${q[1]}" width="34" height="34" fill="${fill}" clip-path="url(#qc)"/><rect x="6" y="6" width="68" height="68" rx="7" fill="none" stroke="#15231e" stroke-width="2.5"/><circle cx="40" cy="40" r="3.5" fill="#15231e"/></svg>`};
const LET='ABCD';
function opts(list,ans){
  return list.map((t,i)=>{let c='opt';if(T.picked===i)c+=' sel';if(T.revealed&&ans!==undefined){if(i===ans)c+=' right';else if(T.picked===i)c+=' wrong'}
    return `<button class="${c}" data-o="${i}"><span class="k">${LET[i]}</span><span>${t}</span></button>`}).join('');
}
function qnav(){let s='';for(let i=1;i<=25;i++)s+=`<button class="${i===T.q?'cur':T.done.has(i)?'done':''} ${T.flags.has(i)?'fl':''}" data-q="${i}" aria-label="Question ${i}${T.flags.has(i)?', flagged':''}">${i}</button>`;return `<div class="qnav">${s}</div>`}
function assess(p){
  T.p=p;clearInterval(T.iv);
  if(T.left===0||T.fresh!==p.timer){T.left=TIMER_START[p.timer];T.fresh=p.timer}
  const test=p.mode==='test';
  let left='',right='',cls='split',tgt='60 s';
  if(p.type==='numerical'){
    left=`<div class="pane"><h3>Reference data</h3><table class="data"><thead><tr><th>Store</th><th>Revenue (£m)</th><th>Staff costs (£m)</th></tr></thead><tbody><tr><td>Leeds</td><td>902</td><td>271</td></tr><tr><td>Bristol</td><td>704</td><td>190</td></tr><tr><td>Norwich</td><td>459</td><td>150</td></tr></tbody></table><p class="small muted" style="margin-top:12px">All figures are in £m for the financial year.</p></div>`;
    right=`<div class="pane"><div class="qmeta"><span class="chip blue">Target 60 s</span><span>Staff costs as a share of revenue</span></div><p class="qtext">Which store spends the highest share of its revenue on staff?</p>${opts(['Leeds, at 30.0% of revenue','Bristol, at 27.0% of revenue','Norwich, at 32.7% of revenue','Leeds, because it has the largest staff costs'],2)}<div id="fb"></div></div>`;
  } else if(p.type==='verbal'){tgt='75 s';
    left=`<div class="pane"><h3>Passage</h3><p style="margin:0 0 12px;line-height:1.7">Harbour Retail moved its customer team to a hybrid pattern last spring. Staff now spend three days a week in the office and two at home. Surveys show that most of the team prefer the new pattern, although response times to email rose slightly in the first month. The company says it will review the arrangement after a full year.</p></div>`;
    right=`<div class="pane"><div class="qmeta"><span class="chip blue">Target 75 s</span></div><p class="qtext">Statement: "Harbour Retail will end the hybrid pattern after a year."</p>${opts(['True','False','Cannot say'],2)}<div id="fb"></div></div>`;
  } else if(p.type==='logical'){cls='';tgt='45 s';
    const f=[0,1,2,3].map(i=>`<div>${quad(i)}</div>`).join('')+'<div>?</div>';
    left=`<div class="pane" style="display:flex;flex-direction:column;gap:6px"><div class="qmeta"><span class="chip blue">Target 45 s</span><span>The shaded quarter moves one step each time. Which square comes next?</span></div><div class="fig">${f}</div>
     <div class="imgopts">${[0,2,1,3].map((pos,i)=>`<button class="opt ${T.picked===i?'sel':''} ${T.revealed&&pos===0?'right':''}" data-o="${i}"><span class="k">${LET[i]}</span>${quad(pos)}</button>`).join('')}</div><div id="fb"></div></div>`;
  } else {cls='';
    left=`<div class="pane" style="grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:34px"><div><h3>Scenario</h3><p style="font-size:16.5px;line-height:1.7;margin:0">You are part of a four-person project team. A week before the deadline, a colleague tells you privately that they are behind on their section and don't want the manager to know. Their part is needed for the final report.</p></div>
     <div><h3>Which response is the most effective?</h3>${opts(['Quietly finish their section yourself and say nothing.','Offer to help with a plan, and agree to tell the manager together if it stays at risk.','Tell the manager straight away without speaking to your colleague.','Ignore it and focus on your own section.'])}<div class="sjnote">Pick the response you think is best. Employer fit notes appear on the results screen.</div></div></div>`;
  }
  $('#root').innerHTML=`<div class="frame"><div class="test"><div class="thead"><div><div class="t">${NAMES[p.type]} practice test<small>Practice in the common format, not real test questions</small></div></div><span class="sp"></span>
    <span class="mode m-${p.mode}">${test?'Test mode':'Practice mode'}</span><div class="timer ${tcls(T.left)}" id="tm">${ic('clock')}<span id="tv">${mmss(T.left)}</span><small>of 25:00</small></div>
    <button class="ib" id="me" aria-label="Account menu">${ic('menu')}</button><div class="menu" id="menu"><a href="#/practice/employers">Pause and exit</a><button class="danger" id="end">End session and see results</button></div></div>
    <div class="tbody ${cls}" style="${cls?'':'grid-template-columns:1fr'}">${left}${right}</div>
    <div class="tfoot"><div style="font-size:13px;color:var(--ink-2);white-space:nowrap">Question <b>${T.q}</b> of 25</div>${qnav()}<button class="btn alt sm" id="fl">${T.flags.has(T.q)?'Remove flag':'Flag for later'}</button><button class="btn sm" id="nx">${T.q===25?'Finish':'Next question'}</button></div></div></div>`;
  $('#me').onclick=e=>{e.stopPropagation();$('#menu').classList.toggle('open')};document.onclick=()=>$('#menu')&&$('#menu').classList.remove('open');
  $('#end').onclick=()=>{clearInterval(T.iv);location.hash='#/results'};
  $$('[data-o]').forEach(b=>b.onclick=()=>{
    if(T.revealed)return;T.picked=+b.dataset.o;
    if(!test&&(p.type==='numerical'||p.type==='verbal'||p.type==='logical')){T.revealed=true;assess(p);feedback(p)}else assess(p)});
  $$('[data-q]').forEach(b=>b.onclick=()=>{T.q=+b.dataset.q;T.picked=null;T.revealed=false;assess(p)});
  $('#fl').onclick=()=>{T.flags.has(T.q)?T.flags.delete(T.q):T.flags.add(T.q);assess(p)};
  $('#nx').onclick=()=>{if(T.q===25){location.hash='#/results';return}T.done.add(T.q);T.q++;T.picked=null;T.revealed=false;assess(p)};
  if(T.revealed)feedback(p);
  T.iv=setInterval(()=>{T.left=Math.max(0,T.left-1);const e=$('#tv');if(!e){clearInterval(T.iv);return}e.textContent=mmss(T.left);$('#tm').className='timer '+tcls(T.left);if(!T.left){clearInterval(T.iv);location.hash='#/results'}},1000);
}
function feedback(p){
  const ans={numerical:2,verbal:2,logical:2}[p.type];const picked=T.picked;
  const idx=p.type==='logical'?[0,2,1,3][picked]===0?picked:-1:picked;const ok=p.type==='logical'?[0,2,1,3][picked]===0:picked===ans;
  const m={numerical:['Staff cost ÷ revenue for each store: 30.0%, 27.0% and 32.7%. Norwich is highest.','Comparing £ amounts ignores the size of each store. Leeds has the largest cost in £ but not the largest share.'],verbal:['The passage only says the arrangement will be reviewed. It does not say what the review will decide.','Assuming a review means an ending. Stick to what the passage states.'],logical:['The shaded quarter moves clockwise one corner each step, so the next square has it in the next corner.','Counting the steps the wrong way round.']}[p.type];
  const e=$('#fb');if(!e)return;
  e.innerHTML=`<div class="fbx"><b class="${ok?'ok':'bad'}">${ok?'Correct':'Not quite'}</b> · 48 s of a 60 s target<p><b>Method.</b> ${m[0]}</p><p><b>Trap.</b> ${m[1]}</p></div>`;
}
function results(){
  if(typeof PrepRun!=='undefined'&&PrepRun&&PrepRun.has()){PrepRun.results();return}
  const sk=[['Percentage points',3,5],['Margin vs markup',4,5],['Reading tables',5,6],['Currency conversion',5,5],]; 
  $('#root').innerHTML=`<div class="frame"><div class="shell"><div class="scroll" style="grid-column:1/-1"><div class="wrap" style="max-width:980px"><div class="crumbs">Numerical Reasoning · Test mode</div><h1 class="h1" style="margin-top:0">Your results</h1>
  <div class="cols" style="grid-template-columns:200px 1fr;margin-top:18px"><div class="card" style="display:grid;place-items:center"><div class="ring" style="--p:68"><div><b>17</b><span class="small muted">of 25</span></div></div></div>
  <div class="card"><div class="mmkpis" style="grid-template-columns:repeat(3,1fr)"><div><small class="muted">Accuracy</small><b style="display:block;font-size:26px">68%</b></div><div><small class="muted">Time used</small><b style="display:block;font-size:26px">21:40 <small class="muted" style="font-size:13px;font-weight:400">of 25:00</small></b></div><div><small class="muted">Average per question</small><b style="display:block;font-size:26px">52 s <small class="muted" style="font-size:13px;font-weight:400">of 60 s</small></b></div></div><p class="small muted" style="margin:14px 0 0">A practice score is a guide to where to focus, not a prediction of a real result.</p></div></div>
  <div class="card" style="margin-top:20px"><h2 class="sh">By skill</h2><div class="bars" style="margin-top:14px">${sk.map(s=>`<div class="bar"><div class="top2"><b>${s[0]}</b><span class="muted small">${s[1]} of ${s[2]} correct</span></div><div class="track"><i class="${s[1]/s[2]<.65?'low':''}" style="width:${s[1]/s[2]*100}%"></i></div></div>`).join('')}</div></div>
  <div class="card" style="margin-top:20px"><h2 class="sh">Review every question</h2><div class="rev"><div class="row"><span class="chip red">Wrong</span><b>Question 3</b><span class="muted small">· 71 s of a 60 s target</span></div><p class="small" style="margin:8px 0 0">Your answer: 7 percentage points. Correct answer: 23 percentage points.<br><b>Method.</b> 15% − (−8%) = 23 percentage points.<br><b>Trap.</b> Subtracting 8 from 15 and ignoring the minus sign.</p></div>
   <div class="rev"><div class="row"><span class="mmpill">Correct</span><b>Question 4</b><span class="muted small">· 44 s of a 60 s target</span></div></div></div>
  <div class="row" style="margin-top:20px"><a class="btn" href="#/practice/employers">Back to practice</a></div></div></div></div></div>`;
}

/* ---------------- router ---------------- */
/* sketch markers for process timelines (employer pages, Start here plan) */
function sketchTimelines(){
  $$('.timeline').forEach((tl,ti)=>{const rows=$$('.tl',tl);rows.forEach((row,i)=>{
    const r=RNG(90+ti*10+i),off=/not covered|can't be practised/i.test(row.textContent);
    const c=`<span class="tlm"><svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="${rell(14,14,10,10,r)}" fill="${off?'#fff':'var(--tint)'}" stroke="${off?'#7f948b':'var(--deep)'}" stroke-width="2.2" ${off?'stroke-dasharray="3 3"':''}/>${off?'':PP(hach(7,7,14,14,4,r),'var(--brand-2)',1.3)}</svg></span>`;
    const l=i<rows.length-1?`<span class="tll"><svg viewBox="0 0 8 100" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="${rl(4,0,4,100,r,2.2)}" stroke="#7f948b" stroke-width="1.8" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg></span>`:'';
    row.insertAdjacentHTML('afterbegin',c+l)})});
}
function bind(){if(typeof LG!=='undefined')LG.bind();if(typeof NM!=='undefined')NM.bind();sketchTimelines();bindAdd();if($('#pvstage'))bindPreview();else fitPreview();bindTools();$$('[data-tier]').forEach(b=>b.onclick=()=>{state.tier=b.dataset.tier;const el=$('#rpanel');el.outerHTML=panel(el.dataset.cta||null,el.dataset.href||null);bind()})}
function route(){
  clearInterval(T.iv);if(typeof LG!=='undefined')LG.stop();if(typeof NM!=='undefined')NM.stop();
  if(!location.hash||location.hash==='#'){location.replace('#/practice/employers');return}
  let h=location.hash;
  if(/^#\/(home|score|start|tools)?\/?(\?.*)?$/.test(h)||/^#\/(tools|start)(\/|$)/.test(h)){location.replace('#/practice/employers');return}
  const m=h.match(/^#\/([^/?]*)\/?([^?]*)(?:\?(.*))?$/)||[];const [,r,arg,qs]=m;
  if(r==='assess'&&typeof NM!=='undefined'){const spN=new URLSearchParams(qs||'');if(spN.get('type')==='numerical'){if(spN.get('mode')==='test'){NM.runTest();return}location.replace('#/test/numerical-reasoning');return}}
  if(r==='assess'&&typeof LG!=='undefined'){const spL=new URLSearchParams(qs||'');if(spL.get('type')==='logical'){if(spL.get('mode')==='test'){LG.runTest();return}location.replace('#/test/logical-reasoning');return}}
  if(r==='assess'&&typeof PrepRun!=='undefined'&&PrepRun){const sp0=new URLSearchParams(qs||''),ty=sp0.get('type')||'numerical';if(NAMES[ty]){PrepRun.start(ty,sp0.get('mode')||'practice');PrepRun.render();return}}
  if(r==='assess'){const sp=new URLSearchParams(qs||'');if(!T.p||T.reset){}assess({type:sp.get('type')||'numerical',mode:sp.get('mode')||'practice',timer:sp.get('timer')||'ok'});return}
  if(r==='results'){results();return}
  const map={home:()=>home(),'website-overview':()=>websiteOverview(),practice:()=>practicePage(arg),tests:()=>practicePage('tests'),employers:()=>practicePage('employers'),pricing:()=>pricing(),tools:()=>arg?toolPage(arg):toolsHub(),start:()=>toolsHub(),score:()=>score(),employer:()=>employer(EMPLOYERS.flatMap(e=>e[1]).find(e=>slug(e)===arg)||title(arg)),skill:()=>skill(SKILLS.find(s=>slug(s)===arg)||title(arg)),test:()=>testPage(arg),back:()=>`<div class="card" style="text-align:center;padding:60px"><h2 class="sh">Back to InternCrawl</h2><p class="muted">The link goes here in the real build.</p></div>`};
  const fn=map[r]||map.home;
  shell(h==='#/'||!r?'#/home':(r==='tests'||r==='employers')?'#/practice/'+r:(r==='practice'&&!arg)?'#/practice/employers':h,fn());bind();
}
addEventListener('hashchange',()=>{T.left=0;T.q=8;T.picked=null;T.revealed=false;route()});
$('#pcGo').onclick=()=>{T.left=0;T.q=8;T.picked=null;T.revealed=false;location.hash=`#/assess?type=${$('#pcType').value}&mode=${$('#pcMode').value}&timer=${$('#pcTimer').value}`;route()};
route();
