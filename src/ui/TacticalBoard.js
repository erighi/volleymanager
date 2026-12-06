/**
 * TacticalBoard (ui): the white court tactical board with drawing tools (coach view, Set and Scout tabs). A full-screen
 * layer over the page: drag the players and the ball, draw with the pen or arrows in four colours, undo, clear, reset
 * players. Follows the app theme. The board (player places and drawings) is saved on the device (Store key 'board').
 * The only thing it needs from the match is the numbers of the home players on court, given by a function (tbNums in
 * the old code). The buttons call the old names (closeTB, tbTool, ...), which are one-line wrappers of these methods.
 */
class TacticalBoard {
  /** the open board: b (tokens, drawings, tool, colour), el (the layer), nums (gives the home numbers) */
  static _st = { b: null, el: null, nums: null };
  static get KEY() { return Store.key('board'); }
  static get COLOURS() { return ['#111827','#d33','#1f6feb','#16a34a']; }
  /** home places of positions 1 to 6 (index 0 unused) */
  static get HOME() { return [null,[260,520],[260,370],[180,370],[100,370],[100,520],[180,520]]; }
  /** a colour as drawn: black turns light in the dark theme */
  static ink1(c) { return Theme.isDark()&&c==='#111827'?'#f1f5f9':c; }
  static onKey(e) { if(e.key==='Escape')TacticalBoard.close(); }
  static isOpen() { return !!TacticalBoard._st.el; }
  /** the players and the ball in their home places; nums: numbers of the home players in positions 1 to 6 (null shows P1 to P6) */
  static tokens(nums){
  const tok={};for(let p=1;p<=6;p++){const [x,y]=TacticalBoard.HOME[p],n=nums&&nums[p-1];tok['h'+p]={x,y,n:n?n:'P'+p};tok['a'+p]={x:360-x,y:630-y,n:String(p)}}
  tok.b={x:180,y:315,n:''};return tok}

  /** the saved board (players moved, drawings) over the home places */
  static load(nums){const sv=Store.read(TacticalBoard.KEY,null);
  const d=TacticalBoard.tokens(nums);if(sv&&sv.tok&&Array.isArray(sv.ink)){Object.keys(d).forEach(k=>{if(sv.tok[k]&&isFinite(sv.tok[k].x)&&isFinite(sv.tok[k].y)){d[k].x=sv.tok[k].x;d[k].y=sv.tok[k].y}});return{tok:d,ink:sv.ink,tool:'move',col:TacticalBoard.COLOURS[0]}}
  return{tok:d,ink:[],tool:'move',col:TacticalBoard.COLOURS[0]}}
  static save(){Store.write(TacticalBoard.KEY,{tok:TacticalBoard._st.b.tok,ink:TacticalBoard._st.b.ink})}

  /** opens the board over the page; nums() gives the numbers of the home players on court */
  static open(nums){if(TacticalBoard._st.el)return;const st=TacticalBoard._st;st.nums=nums;st.b=TacticalBoard.load(nums());st.el=document.createElement('div');TacticalBoard._st.el.id='tb';TacticalBoard._st.el.className='tbx';TacticalBoard._st.el.setAttribute('role','dialog');TacticalBoard._st.el.setAttribute('aria-modal','true');TacticalBoard._st.el.setAttribute('aria-label','Tactical board');
  document.body.appendChild(TacticalBoard._st.el);document.body.style.overflow='hidden';document.addEventListener('keydown',TacticalBoard.onKey);TacticalBoard.draw()}

  static close(){if(!TacticalBoard._st.el)return;TacticalBoard._st.el.remove();TacticalBoard._st.el=null;document.body.style.overflow='';document.removeEventListener('keydown',TacticalBoard.onKey)}

  /** the drawings as svg */
  static ink(){return TacticalBoard._st.b.ink.map(i=>{if(i.k==='p')return`<path d="${i.d}" fill="none" stroke="${TacticalBoard.ink1(i.c)}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const a=Math.atan2(i.y2-i.y1,i.x2-i.x1),h=14,p1=[i.x2-h*Math.cos(a-.45),i.y2-h*Math.sin(a-.45)],p2=[i.x2-h*Math.cos(a+.45),i.y2-h*Math.sin(a+.45)];
  return`<line x1="${i.x1}" y1="${i.y1}" x2="${i.x2}" y2="${i.y2}" stroke="${TacticalBoard.ink1(i.c)}" stroke-width="4" stroke-linecap="round"/><polygon points="${i.x2},${i.y2} ${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}" fill="${TacticalBoard.ink1(i.c)}"/>`}).join('')}

  /** one player (h1-h6 home, a1-a6 away) or the ball (b) as svg */
  static token(id){const t=TacticalBoard._st.b.tok[id],c=id[0]==='h'?'#1f6feb':id[0]==='a'?'#d33':'#f59e0b',r=id==='b'?11:17;
  return`<g class="tk" data-id="${id}" transform="translate(${t.x.toFixed(1)} ${t.y.toFixed(1)})" style="cursor:grab"><circle r="${r}" fill="${c}" stroke="#fff" stroke-width="2"/>${t.n?`<text text-anchor="middle" dominant-baseline="central" fill="#fff" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="${t.n.length>2?13:16}" pointer-events="none">${Html.esc(t.n)}</text>`:''}</g>`}

  /** draws the whole board */
  static draw(){if(!TacticalBoard._st.el)return;
  const dk=Theme.isDark(),P=dk?{bg:'#0f172a',ct:'#1e293b',ln:'#e2e8f0',hi:'#64748b'}:{bg:'#eef2f7',ct:'#fff',ln:'#111827',hi:'#cbd5e1'};TacticalBoard._st.el.className='tbx'+(dk?' tbd':'');
  const tool=(k,l)=>`<button aria-pressed="${TacticalBoard._st.b.tool===k}" onclick="tbTool('${k}')">${l}</button>`,sw=TacticalBoard.COLOURS.map(c=>`<button class="sw" style="background:${TacticalBoard.ink1(c)}" aria-label="Colour ${c}" aria-pressed="${TacticalBoard._st.b.col===c}" onclick="tbCol('${c}')"></button>`).join('');
  const hints=[1,2,3,4,5,6].map(p=>`<text x="${TacticalBoard.HOME[p][0]}" y="${TacticalBoard.HOME[p][1]+30}" text-anchor="middle" fill="${P.hi}" font-size="12" font-family="Arial,sans-serif">P${p}</text>`).join('');
  TacticalBoard._st.el.innerHTML=`<div class="tbr"><b style="font-size:18px;margin-right:auto">Tactical board</b><button onclick="closeTB()" id="tb-x">Close</button></div><div class="tbr">${tool('move','Move')}${tool('pen','Pen')}${tool('arrow','Arrow')}<span style="width:6px"></span>${sw}</div><div class="tbr"><button onclick="tbUndo()">Undo drawing</button><button onclick="tbClear()">Clear drawings</button><button onclick="tbReset()">Reset players</button></div>
<svg viewBox="0 0 360 630" preserveAspectRatio="none" role="img" aria-label="Volleyball court. Drag the players, draw with the pen or arrow."><rect width="360" height="630" fill="${P.bg}"/><rect x="45" y="45" width="270" height="540" fill="${P.ct}" stroke="${P.ln}" stroke-width="3"/><line x1="45" y1="225" x2="315" y2="225" stroke="${P.ln}" stroke-width="2"/><line x1="45" y1="405" x2="315" y2="405" stroke="${P.ln}" stroke-width="2"/><line x1="30" y1="315" x2="330" y2="315" stroke="${P.ln}" stroke-width="6"/><circle cx="30" cy="315" r="5" fill="${P.ln}"/><circle cx="330" cy="315" r="5" fill="${P.ln}"/>${hints}<g id="tb-ink">${TacticalBoard.ink()}</g><g id="tb-tok">${Object.keys(TacticalBoard._st.b.tok).map(TacticalBoard.token).join('')}</g></svg>`;
  TacticalBoard.bind();const x=document.getElementById('tb-x');if(x&&x.focus)x.focus()}

  /** dragging players and drawing with the pen or arrow */
  static bind(){const svg=TacticalBoard._st.el.querySelector('svg'),ink=svg.querySelector('#tb-ink');let drag=null,cur=null,prev=null;
  const pt=e=>{const r=svg.getBoundingClientRect(),w=r.width||360,h=r.height||630;return[Math.max(0,Math.min(360,(e.clientX-r.left)/w*360)),Math.max(0,Math.min(630,(e.clientY-r.top)/h*630))]};
  const NS='http://www.w3.org/2000/svg';
  svg.addEventListener('pointerdown',e=>{const[x,y]=pt(e);try{svg.setPointerCapture(e.pointerId)}catch(_){}
    if(TacticalBoard._st.b.tool==='move'){const g=e.target.closest&&e.target.closest('.tk');if(g){const t=TacticalBoard._st.b.tok[g.dataset.id];drag={id:g.dataset.id,g,dx:t.x-x,dy:t.y-y};e.preventDefault()}}
    else{cur={k:TacticalBoard._st.b.tool==='pen'?'p':'a',pts:[[x,y]]};prev=document.createElementNS(NS,TacticalBoard._st.b.tool==='pen'?'path':'line');prev.setAttribute('stroke',TacticalBoard.ink1(TacticalBoard._st.b.col));prev.setAttribute('stroke-width','4');prev.setAttribute('fill','none');prev.setAttribute('stroke-linecap','round');ink.appendChild(prev);e.preventDefault()}});
  svg.addEventListener('pointermove',e=>{const[x,y]=pt(e);
    if(drag){const t=TacticalBoard._st.b.tok[drag.id];t.x=Math.max(17,Math.min(343,x+drag.dx));t.y=Math.max(17,Math.min(613,y+drag.dy));drag.g.setAttribute('transform','translate('+t.x.toFixed(1)+' '+t.y.toFixed(1)+')')}
    else if(cur){if(cur.k==='p'){cur.pts.push([x,y]);prev.setAttribute('d','M'+cur.pts.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' L'))}else{const p0=cur.pts[0];prev.setAttribute('x1',p0[0]);prev.setAttribute('y1',p0[1]);prev.setAttribute('x2',x);prev.setAttribute('y2',y);cur.end=[x,y]}}});
  const end=()=>{if(drag){drag=null;TacticalBoard.save()}
    if(cur){if(cur.k==='p'&&cur.pts.length>1)TacticalBoard._st.b.ink.push({k:'p',c:TacticalBoard._st.b.col,d:'M'+cur.pts.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' L')});
      else if(cur.k==='a'&&cur.end&&Math.hypot(cur.end[0]-cur.pts[0][0],cur.end[1]-cur.pts[0][1])>12)TacticalBoard._st.b.ink.push({k:'a',c:TacticalBoard._st.b.col,x1:+cur.pts[0][0].toFixed(1),y1:+cur.pts[0][1].toFixed(1),x2:+cur.end[0].toFixed(1),y2:+cur.end[1].toFixed(1)});
      if(prev&&prev.parentNode)prev.parentNode.removeChild(prev);cur=null;prev=null;ink.innerHTML=TacticalBoard.ink();TacticalBoard.save()}};
  svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end)}

  static tool(k){if(TacticalBoard._st.b){TacticalBoard._st.b.tool=k;TacticalBoard.draw()}}
  static colour(c){if(TacticalBoard._st.b){TacticalBoard._st.b.col=c;if(TacticalBoard._st.b.tool==='move')TacticalBoard._st.b.tool='pen';TacticalBoard.draw()}}
  static undo(){if(TacticalBoard._st.b){TacticalBoard._st.b.ink.pop();TacticalBoard.save();TacticalBoard.draw()}}
  static clear(){if(TacticalBoard._st.b){TacticalBoard._st.b.ink=[];TacticalBoard.save();TacticalBoard.draw()}}
  static reset(){if(TacticalBoard._st.b){TacticalBoard._st.b.tok=TacticalBoard.tokens(TacticalBoard._st.nums());TacticalBoard.save();TacticalBoard.draw()}}
}
