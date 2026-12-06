/**
 * Scoresheet (ui): the A5 landscape scoresheet of the score table, built from the match data (new Scoresheet(m, dep).html()).
 * The roster table, the result table, the remarks and the set tables (two sets per table, the tie break with three team
 * blocks) are methods; the static fit methods scale the sheet to the screen and the printer.
 * What the old code still owns: opening the sheet page (openSheet, sheetView), the print and resize listeners, and the two
 * helpers passed in as dep (the replayed state of a set, the MVP text).
 */
class Scoresheet {
  static get GROUP() { return `<div class="sg">${['I','II','III','IV','V','VI','POINTS'].map(x=>`<span>${x}</span>`).join('')}</div>`; }
  static get XS() { return '<svg class="xx" viewBox="0 0 10 8" preserveAspectRatio="none"><line x1="0" y1="8" x2="10" y2="0" stroke="#000" stroke-width="0.8"/></svg>'; }

  /**
   * m: the score table match. dep: what still lives in the old code: state(i) gives the replayed state of set i
   * (points, marks, timeouts, substitutions) and mvp() gives the MVP text for the remarks.
   */
  constructor(m, dep) {
    this.m = m; this.dep = dep;
    const N=(m.rule&&m.rule.sets&&m.rule.sets.length)||3,rows=Math.max(12,this.players('a').length,this.players('b').length),lrows=Math.max(2,this.liberos('a').length,this.liberos('b').length);
    this.N = N; this.rows = rows; this.lrows = lrows;
    const rhn=Math.max(2.4,Math.min(5.2,(129-63)/(rows+lrows+N)-.25)),rh=rhn.toFixed(2)+'mm',fs=rhn>=4.6?8:rhn>=3.2?7:6.2;
    this.rh = rh; this.fs = fs;
    this.LW = 210 - 12 - 57 - 4;
  }

  /** the whole sheet */
  html() {
    const N = this.N, rows = this.rows, lrows = this.lrows, rh = this.rh, fs = this.fs;
    const table=this.rosterTable(), result=this.resultTable(), remarks=this.remarksTable(), tabs=this.setTables();
    return`<div class="sheet">${this.header()}<div class="sbody"><div class="sets">${tabs.join('')}</div><div class="right" data-rows="${rows+lrows+N}" style="--rh:${rh};--fs:${fs}pt">${table}${result}${remarks}</div></div></div>`;
  }

  /** the team's players without liberos, by number */
  players(t) {
    const m = this.m;
return m[t].pl.filter(p=>!p.lib).sort((a,b)=>+a.n-+b.n);
  }

  /** the team's liberos, by number */
  liberos(t) {
    const m = this.m;
return m[t].pl.filter(p=>p.lib).sort((a,b)=>+a.n-+b.n);
  }

  /** one player's three cells (MVP, number, name); flag: a libero (the captain circle is not used) */
  cell(p, flag) {
return p?`<td></td><td class="n">${p.cap&&!flag?`<span class="cap">${Html.esc(p.n)}</span>`:Html.esc(p.n)}</td><td>${Html.esc(p.name||'')}</td>`:'<td></td><td></td><td></td>';
  }

  /** the roster table at the right: team names, 12 player lines, liberos, signatures before the match */
  rosterTable() {
    const m = this.m, rows = this.rows, lrows = this.lrows;
let body='';
for(let i=0;i<rows;i++)body+=`<tr>${this.cell(this.players('a')[i])}${this.cell(this.players('b')[i])}</tr>`;
let lib='';
for(let i=0;i<lrows;i++)lib+=`<tr>${this.cell(this.liberos('a')[i],1)}${this.cell(this.liberos('b')[i],1)}</tr>`;
const table=`<table class="rt"><colgroup><col style="width:7mm"><col style="width:5.5mm"><col><col style="width:7mm"><col style="width:5.5mm"><col></colgroup>
<tr><th colspan="3" style="font-size:${Scoresheet.fitPt('Team: '+m.a.name,34.4,7,5,1)}pt">Team: ${Html.esc(m.a.name)}</th><th colspan="3" style="font-size:${Scoresheet.fitPt('Team: '+m.b.name,34.4,7,5,1)}pt">Team: ${Html.esc(m.b.name)}</th></tr>
<tr class="h"><td>MVP</td><td>#</td><td>Name</td><td>MVP</td><td>#</td><td>Name</td></tr>${body}
<tr class="sep"><td colspan="6">LIBERO PLAYERS</td></tr>${lib}
<tr class="sep"><td colspan="6">SIGNATURES BEFORE MATCH</td></tr>
<tr class="sig"><td colspan="3">${SignaturePad.view(m.sig&&m.sig.a,1)}</td><td colspan="3">${SignaturePad.view(m.sig&&m.sig.b,1)}</td></tr></table>`;
return table;
  }

  /** the result table: a 24-unit grid so halves (12) and thirds (8) line up with the roster table; per set the subs, timeouts and points, the winner and the signatures after the match */
  resultTable() {
    const m = this.m, N = this.N;
let setRows='';
for(let i=1;i<=N;i++){const z=m.sets&&m.sets[i-1],e=z&&(z.end||(m.fin&&z.on?this.dep.state(i-1).pts:null)),pe=e&&!(m.fin&&m.fin.reason==='susp'&&!z.end);setRows+=`<tr><td colspan="3">${e?SetPlay.count(z,'subs','a'):''}</td><td colspan="4">${e?SetPlay.count(z,'tos','a'):''}</td><td colspan="3">${pe?e.a:''}</td><td colspan="4" class="n">Set ${i}</td><td colspan="3">${pe?e.b:''}</td><td colspan="4">${e?SetPlay.count(z,'tos','b'):''}</td><td colspan="3">${e?SetPlay.count(z,'subs','b'):''}</td></tr>`}
const win=m.fin?Html.esc((m.res&&m.res.winner&&m[m.res.winner]?m[m.res.winner].name:'No winner')+(m.fin.reason==='win'?'':' ('+({time:'time limit',ffa:'forfeit',ffb:'forfeit',ffboth:'both forfeit',cancel:'cancelled',susp:'suspended, court unavailable'})[m.fin.reason]+')')):'';
const result=`<table class="rs"><colgroup>${'<col>'.repeat(24)}</colgroup>
<tr class="h"><td colspan="3">Subs</td><td colspan="4">Timeouts</td><td colspan="3">Points</td><td colspan="4">Results</td><td colspan="3">Points</td><td colspan="4">Timeouts</td><td colspan="3">Subs</td></tr>${setRows}
<tr class="wn"><td colspan="10">WINNER:</td><td colspan="14">${win}</td></tr>
<tr class="sep"><td colspan="24">SIGNATURES AFTER MATCH</td></tr>
<tr class="sig"><td colspan="12">${SignaturePad.view(m.sigE&&m.sigE.ca,1)}</td><td colspan="12">${SignaturePad.view(m.sigE&&m.sigE.cb,1)}</td></tr>
<tr class="rf"><td colspan="8"><span class="cp">1st referee</span>${SignaturePad.view(m.sigE&&m.sigE.r1,2)}</td><td colspan="8"><span class="cp">2nd referee</span>${SignaturePad.view(m.sigE&&m.sigE.r2,2)}</td><td colspan="8"><span class="cp">Scorer</span>${SignaturePad.view(m.sigE&&m.sigE.sc,2)}</td></tr></table>`;
return result;
  }

  /** the REMARKS table */
  remarksTable() {
    const m = this.m;
const remarks=`<table class="rm"><tr><td><span>REMARKS</span>${(m.rem||[]).length||this.dep.mvp()?`<div class="rmt">${(m.rem||[]).map(r=>`<div>S${r.set+1} ${r.sc[0]}:${r.sc[1]} ${r.t?Html.esc(m[r.t].name)+': ':''}${Html.esc(r.text)}</div>`).join('')}${this.dep.mvp()?`<div>${this.dep.mvp()}</div>`:''}</div>`:''}</td></tr></table>`;
return remarks;
  }

  /** start time of set i (0 based) or a colon */
  startTime(i) {
    const m = this.m;
return m.sets&&m.sets[i]&&m.sets[i].t0?Fmt.clock(m.sets[i].t0):':';
  }

  /** end time of set i (0 based), the end of the match for the set in play, or a colon */
  endTime(i) {
    const m = this.m;
return m.sets&&m.sets[i]&&m.sets[i].end?Fmt.clock(m.sets[i].end.ts):(m.fin&&m.sets&&m.sets[i]&&m.sets[i].on?Fmt.clock(m.fin.ts):':');
  }

  /** the Start / SET n / End row of a set box */
  setTitle(n) {
return `<div class="shr"><span class="sm"><b>Start</b></span><span class="sm">${this.startTime(n-1)}</span><span class="bg">SET ${n}</span><span class="sm"><b>End</b></span><span class="sm">${this.endTime(n-1)}</span></div>`;
  }

  /** the team on the left side of the court in set n is written in the left block of its set table: [left, right] */
  order(n) {
    const m = this.m;
if(!m.toss||!m.toss.sides)return['a','b'];const L=['a','b'].find(t=>new CourtSides(m).sideAtStart(t,n-1)==='L')||'a';return[L,L==='a'?'b':'a']
  }

  /** who serves first in set n ('a' or 'b'), null when unknown or for a deciding set without its own toss */
  serving(n) {
    const m = this.m, N = this.N;
return (!m.toss||!m.toss.serve||(N>=3&&n===N&&!new CourtSides(m).decidingTossDone()))?null:new CourtSides(m).firstServer(n-1);
  }

  /** second row of a set box: team name with R and S (receive / serve) circled, the one that applies is filled; the deciding set needs its own toss, so it stays unmarked */
  teamCell(t, n, w, x, sep) {
    const m = this.m;
const sv=this.serving(n),nm=t?m[t].name:'',fs=Scoresheet.fitPt('Team: '+nm,((sep?w*6/7.8:w)-2-3.9)*.86,8,5,2);return`<div class="tn${sep?'':' one'}"><span class="tl"><span class="nm" style="font-size:${fs}pt"><b>Team:</b> ${Html.esc(nm)}</span><span class="rs2"><i class="cir${t&&sv&&sv!==t?' on':''}">R</i><i class="cir${t&&sv===t?' on':''}">S</i></span></span>${sep?`<span class="pt">${x!=null?`<i class="swn">${x}</i>`:''}</span>`:''}</div>`
  }

  /** the highest score of set n (for the printed numbers rows) */
  limit(n) {
    const m = this.m;
const r=m.rule&&m.rule.sets&&m.rule.sets[n-1];return r?(+r.hard||+r.win||25):25
  }

  /** one half of a split cell: the number, a cross, a dot or the score written */
  half(num, mk) {
return `<i${mk&&mk.x?' class="cx"':''}><b class="no">${num}</b>${mk&&mk.x?Scoresheet.XS:''}${mk&&mk.dot?'<u class="dt"></u>':''}${mk&&mk.score!=null?`<s class="scn${String(mk.score).length>1?' w2':''}">${mk.score}</s>`:''}</i>`;
  }

  /** the cells under the roman numbers of a team block: 2 empty rows, 2 with a colon, then rows with each cell split in two; the 7th column stays open (the POINTS column) */
  gcells(k, r, R, d, tm, tt, tx) {
const to=d<2&&tt&&tt[1-d],f=d===2?'<span class="f2 tt">T</span>':d<2?(to?`<span class="f2 co ts">${to}</span>`:'<span class="f2 co">:</span>'):'<span class="f"><i></i><i></i><i></i></span>';
    if(k==='h')return Array.from({length:6},(_,c)=>{const col=(tm&&tm[c+1])||{};return`<span class="hf">${this.half(r+1,col[r+1])}${this.half(R+r+1,col[R+r+1])}</span>`}).join('')+f;return Array.from({length:6},(_,j)=>{const x=tx?tx(j+1):'';return k==='c'?(x?`<span class="co ts">${x}</span>`:'<span class="co">:</span>'):`<span${x?' class="nn"':''}>${x}</span>`}).join('')+f
  }

  /** label column of row i (Starting players, Player No, Score at change, Subs) */
  label(i) {
return i===0?'<span class="lb lw">Starting players</span>':i===1?'<span class="lb ls"></span><span class="lb lt">Player No</span>':i===2?'<span class="lb ls nt"></span><span class="lb lt">Score at</span>':i===3?'<span class="lb ls nt"></span><span class="lb lt">change</span>':'<span class="lb lw"></span>';
  }

  /** the grid of a set box: rows under the roman numbers and the printed point numbers over the open part of the 7th column (three columns of equal length, 8/8/7 for a set to 21 (23), 6/6/5 for a set to 15 (17), 12 each up to 36 for a set to 25; the numbers from the winning score on are bold); q: 3 for the tie break */
  grid(n, q) {
    const m = this.m;
const set=m.sets&&m.sets[n-1],stt=set&&set.on&&m.toss&&m.toss.serve?this.dep.state(n-1):null,R=this.limit(n)>=25?4:3,ks=['e','e','c','c'].concat(Array(R).fill('h')),T=ks.length,rs=(m.rule&&m.rule.sets&&m.rule.sets[n-1])||{},win=+rs.win||25,M=win>=25?36:Math.max(win+2,+rs.hard||0),per=Math.ceil(M/3),fs=per>=12?3.3:per>=8?3.7:4,
    swp=q===3&&new CourtSides(m).swapped(n-1),tm=bi=>bi<2?this.order(n)[bi]:(swp?this.order(n)[0]:null),
    txf=(t,i)=>c=>{const x=(stt&&stt.subm[t][c])||{},v=i===0?set.lu[t][c-1]:i===1?x.no:i===2?x.a:x.b;return v==null?'':Html.esc(String(v))},
    blk=(t,bi)=>{const pts=stt&&t?stt.pts[t]:0,tb1=q===3&&bi===0,tb3=q===3&&bi===2&&new RuleSet(m.rule).swapAtEight(),p3=Math.max(1,Math.ceil((M-8)/3)),cols=Array.from({length:3},(_,c)=>tb3?`<span class="pcol">${Array.from({length:p3},(_,j)=>{const v=8+c*p3+j+1;return v<=M?`<b class="${[v>=win?'pb':'',v<=pts?'cx':''].join(' ').trim()}">${v}</b>`:'<b></b>'}).join('')}</span>`:tb1?`<span class="pcol">${Array.from({length:c?per:8},(_,j)=>c?'<b></b>':`<b${j+1<=pts?' class="cx"':''}>${j+1}</b>`).join('')}</span>`:`<span class="pcol">${Array.from({length:per},(_,j)=>{const v=c*per+j+1;return v<=M?`<b class="${[v>=win?'pb':'',v<=pts?'cx':''].join(' ').trim()}">${v}</b>`:'<b></b>'}).join('')}</span>`).join('');return`<div class="pnb"><span class="pns"></span><span class="pnc">${cols}</span></div>`};
    return`<div class="sgw"><div class="sgrid">${ks.map((k,i)=>`<div class="gr">${this.label(i)}${Array(q||2).fill(0).map((_,bi)=>`<div class="sg">${this.gcells(k,i-4,R,T-1-i,stt&&tm(bi)?stt.marks[tm(bi)]:null,stt&&tm(bi)?stt.tos[tm(bi)]:null,i<4&&tm(bi)&&set&&set.lu?txf(tm(bi),i):null)}</div>`).join('')}</div>`).join('')}</div><div class="pnr" style="height:${(100*(T-3)/T).toFixed(3)}%;font-size:${fs}pt"><span class="pl"></span>${Array.from({length:q||2},(_,bi)=>blk(tm(bi),bi)).join('')}</div><div class="ovs" style="top:${(100/T).toFixed(3)}%;height:${(300/T).toFixed(3)}%"><b>Subs</b></div></div>`
  }

  /** team row and Service Order row of a set box; normal set boxes hold 2 teams; the tie break table holds 3 team blocks (the third repeats the first team: the teams change courts at 8 points) */
  setTeams(n, k) {
    const m = this.m, LW = this.LW;
const o=this.order(n),ts=k===3?[o[0],o[1],o[0]]:o,w=k===3?(LW-.5-6.6)/3:((LW-2)/2-.5-6.6)/2;const sw=k===3&&new CourtSides(m).swapped(n-1)?(m.sets[n-1].pts||[]).slice(0,new CourtSides(m).swapPoint(n-1)).filter(p=>p===ts[2]).length:null;return`<div class="shs"><span class="lb lw"></span>${ts.map((t,bi)=>this.teamCell(t,n,w,bi===2?sw:null,k===3&&bi===2)).join('')}</div><div class="sv"><span class="lb lw">Service Order</span>${ts.map(()=>Scoresheet.GROUP).join('')}</div>`
  }

  /** the set tables at the left, as a list: two sets per table, the tie break last */
  setTables() {
    const N = this.N;
const tabs=[],normal=N>=3?N-1:N;
for(let i=0;i<normal;i+=2){const a=i+1,b=i+2<=normal?i+2:0;tabs.push(`<div class="stable" data-sets="${a}${b?','+b:''}"><div class="sbox">${this.setTitle(a)}${this.setTeams(a)}${this.grid(a)}</div><div class="sbox${b?'':' none'}">${b?this.setTitle(b)+this.setTeams(b)+this.grid(b):''}</div></div>`)}
if(N>=3)tabs.push(`<div class="stable tie" data-sets="${N}">${this.setTitle(N)}${this.setTeams(N,3)}${this.grid(N,3)}</div>`);
return tabs;
  }

  /** the table along the top: organiser, venue, match, match number, court, date, time, referee team */
  header() {
    const m = this.m;
const dmy=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d.slice(8)+'/'+d.slice(5,7)+'/'+d.slice(0,4):String(d||''),
    hcell=(t,k,w,val)=>{const v=val!=null?val:String((m.hd&&m.hd[k])||'');return`<div class="hr"><span class="ht">${t}</span><span class="hd" style="font-size:${Scoresheet.fitPt(v,w,7,4.5,1)}pt">${Html.esc(v)}</span></div>`};
  const org=Organiser.logoOk()?`<img src="${Organiser.logo()}" alt="Organiser logo">`:Organiser.name()?Html.esc(Organiser.name()):'<span class="ph">Organiser</span>';
return`<div class="shead"><div class="org">${org}</div><div class="hc h2">${hcell("Venue","venue",52)}${hcell("Match","match",52)}</div><div class="hc h3">${hcell("Match #","no",26)}${hcell("Court","court",26)}</div><div class="hc h4">${hcell("Date","",28,dmy(m.date))}${hcell("Time","",28,m.sets&&m.sets[0]&&m.sets[0].t0?Fmt.clock(m.sets[0].t0):'')}</div><div class="hc h5">${hcell("Referee Team","ref",42)}</div></div>`;
  }

  /** the largest font size (pt) from max down to min at which txt fits the width (mm) in the given number of lines */
  static fitPt(txt, w, max, min, lines){for(let f=max;f>=min;f-=.25){const L=Math.ceil(String(txt).length*.58*f*.3528*1.08/Math.max(1,w));if(L<=lines&&L*f*.3528*1.1<=6.2)return f}return min}

  /** shrinks the names that do not fit their cell (in the printed sheet) */
  static fitNames(){document.querySelectorAll('.sheet .nm,.sheet .rt th,.sheet .hd').forEach(el=>{let f=parseFloat(el.style.fontSize)||7;for(let i=0;i<16&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)&&f>4.5;i++){f-=.25;el.style.fontSize=f+'pt'}})}

  /** shrinks the row height of the right side tables until they fit the sheet */
  static fitRight(){const r=document.querySelector('.sheet .right'),b=document.querySelector('.sheet .sbody');if(!r||!b||!b.clientHeight)return;const rows=+r.getAttribute('data-rows')||19;let rh=parseFloat(r.style.getPropertyValue('--rh'))||3;
  for(let i=0;i<6&&r.scrollHeight>b.clientHeight+1;i++){rh=Math.max(2.2,rh-(r.scrollHeight-b.clientHeight)/3.7795/rows-.02);r.style.setProperty('--rh',rh.toFixed(2)+'mm');r.style.setProperty('--fs',(rh>=4.6?8:rh>=3.2?7:6.2)+'pt')}}

  /** fits the sheet to the screen (scale) and to the printer (rows and names) */
  static fit(){Scoresheet.fitRight();Scoresheet.fitNames();const w=document.querySelector('.sheetwrap');if(!w)return;const sh=w.firstElementChild,k=w.clientWidth?Math.min(1,w.clientWidth/793.7):1;sh.style.transformOrigin='0 0';sh.style.transform='scale('+k+')';w.style.height=(559.4*k)+'px'}
}
