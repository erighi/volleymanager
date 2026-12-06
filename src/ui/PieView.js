/**
 * PieView (ui): the line-up pie, a circle of six slices (positions 1 to 6). The geometry, the slice, the number, the lock
 * and replaced-number mark in a slice's corner, the P label and the interactive attributes live here once; the coach pie
 * (forCoach) and the score table pie (forScorer) only decide what each slice shows. Used in the coach Line-up card and
 * in the score table's line-up, toss and substitution steps.
 * What the old code still owns: the panel around the coach pie (pieBox, scoutPie: buttons, libero and substitution
 * panels), which picks the arguments from the screen state; the one-line wrappers pie, spie and scSubMarks call this class.
 * The slices call old functions only by name in onclick text (pickPos, scSubPick, bpPick, ...).
 */
class PieView {
  static get R() { return 140; }
  static get C() { return 150; }
  static get F() { return 'font-family="Barlow Condensed,Arial Narrow,sans-serif"'; }
  /** angle of the middle of each position's slice, in degrees */
  static get ANG() { return {3:0,2:60,1:120,6:180,5:240,4:300}; }
  /** role to the letter shown in the slice */
  static get ROLES() { return {'Setter':'S','Opposite':'O','Middle blocker':'M','Outside hitter':'H','Libero':'L','Defensive specialist':'D'}; }

  /** a small padlock at x, y in colour c */
  static lock(x, y, c) { return `<g transform="translate(${(+x-9).toFixed(1)} ${(+y-9).toFixed(1)})" aria-hidden="true"><rect x="3" y="8" width="12" height="9" rx="2" fill="${c}"/><path d="M5.5 8V6a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="${c}" stroke-width="2"/></g>`; }

  /** the points of position p's slice (corners, centre of the number, the P label and the role letter) */
  static geom(p) {const R=PieView.R,C=PieView.C,pt=(a,r)=>{const t=a*Math.PI/180;return[(C+r*Math.sin(t)).toFixed(1),(C-r*Math.cos(t)).toFixed(1)]},a=PieView.ANG[p],[x1,y1]=pt(a-30,R),[x2,y2]=pt(a+30,R),[tx,ty]=pt(a,R*.58),[lx,ly]=pt(a,R*.87),[rx,ry]=pt(a,R*.2);return{p,a,R,C,pt,x1,y1,x2,y2,tx,ty,lx,ly,rx,ry}}

  /** the mark in the slice's bottom corner: an optional lock and the number(s) of the player(s) replaced */
  static corner(G, c, tc) {if(!c||(!c.lock&&!(c.parts&&c.parts.length)))return'';const parts=c.parts||[],has=parts.length>0,tw=has?parts.join('').length*7.5+(parts.length-1)*4:0,gw=(c.lock?18:0)+(c.lock&&has?4:0)+tw,[kx,ky]=G.pt(G.a+(c.lock&&has?15:20),G.R*.82),gx=+kx-gw/2;
  return`${c.lock?PieView.lock(gx+9,ky,tc):''}${has?`<text x="${(gx+(c.lock?22:0)+tw/2).toFixed(1)}" y="${ky}" text-anchor="middle" dominant-baseline="central" fill="${tc}" opacity=".85" ${PieView.F} font-weight="600" font-size="${c.fs||16}">${Html.esc(parts.join(' '))}</text>`:''}`}

  /** one slice. c: label, inter, hnd, dim, fill, stroke, sw, dash, off, tc, num, numSize, corner{lock,parts,fs}, mid (after the number), rest (after the corner), tail (after the P label) */
  static slice(G, c) {const{p,C,R,x1,y1,x2,y2,tx,ty,lx,ly}=G;
  return`<g role="${c.inter?'button':'img'}"${c.inter?' tabindex="0"':''}${c.dim?' opacity=".4"':''} aria-label="${c.label}"${c.inter?` onclick="${c.hnd}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();${c.hnd}}" style="cursor:pointer"`:''}><path d="M${C} ${C}L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z" fill="${c.fill}" stroke="${c.stroke}" stroke-width="${c.sw}"${c.dash?' stroke-dasharray="7 5"':''} stroke-linejoin="round"${c.off?' opacity=".55"':''}/><text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" fill="${c.tc}" ${PieView.F} font-weight="700" font-size="${c.numSize}">${c.num}</text>${c.mid||''}${PieView.corner(G,c.corner,c.tc)}${c.rest||''}<text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="central" fill="${c.tc}" font-size="13">P${p}</text>${c.tail||''}</g>`}

  /** the six slices (inner) in the pie's svg */
  static svg(inner, label) { return `<svg viewBox="-14 -14 328 328" role="group" aria-label="${label}" style="width:100%;max-width:340px;display:block;margin:0 auto">${inner}</svg>`; }

  /** the coach pie. m: the match; cur: player ids by position; hl: {pid, st} the server or receiver; ro: read only; dots, was, rl: service dots, replaced players, roles; ex: extras (lock, off6, act, blocked, selPid); pick: the selected position */
  static forCoach(m, cur, hl, ro, dots, was, rl, ex, pick) {  const g=[1,2,3,4,5,6].sort((a,b)=>(a===pick)-(b===pick)).map(p=>{
    const G=PieView.geom(p),{a,pt,R}=G,e=m.lu.h.find(x=>x.pid===cur[p-1]),sel=pick===p||!!(ex&&e&&ex.selPid===e.pid);
    const st=e&&hl&&hl.pid===e.pid?hl.st:'',col=st==='serving'?'var(--yel)':st==='receiving'?'var(--bad)':'',tc=e?(st==='serving'?'var(--onyel)':'var(--onc)'):'var(--mut)';
    const dd=e&&dots&&dots[e.pid]?dots[e.pid].slice(0,4):[],ns=dd.filter(c=>c==='g').length;
    const wd=e&&was&&was[e.pid]?was[e.pid].slice(-2).map(id=>{const w=m.lu.h.find(x=>x.pid===id);return w&&w.num?w.num:'?'}):[],er=e?((rl&&rl[e.pid])||e.role):'';
    const off=!!(ex&&ex.off6&&p===6),act=!!(ex&&ex.act),bl=!!(e&&ex&&ex.blocked&&ex.blocked.includes(e.pid)),lk=!!(e&&ex&&ex.lock&&ex.lock.includes(e.pid)),inter=off?false:act?!!(e&&!bl):!ro,hnd=act?(e?`${ex.act}('${e.pid}')`:''):`pickPos(${p})`,hasL=lk||bl;
    return PieView.slice(G,{p,inter,hnd,dim:act&&!inter,off,tc,
      label:`Position ${p}, ${e?'player '+Html.esc(e.num||'')+' '+Html.esc(e.name)+(er?', '+Html.esc(er):''):off?'not used, five players':'empty'}${st?', '+st:''}${(lk||bl)?', cannot be substituted again':''}${wd.length?', replaced '+Html.esc(wd.join(', ')):''}${ns?', '+ns+(ns===1?' service':' services'):''}`,
      fill:off?'var(--line)':e?(col||(er==='Libero'?'var(--lib)':'var(--home)')):'var(--card)',
      stroke:sel?'var(--fg)':(act&&inter)?'var(--fg)':col||'var(--line)',sw:sel?6:(act&&inter)?3:col?5:2,dash:act&&inter&&!sel,
      num:e?Html.esc(e.num||'?'):off?'':'+',numSize:e?46:32,
      corner:{lock:hasL,parts:wd,fs:wd.length>1?14:16},
      rest:e&&PieView.ROLES[er]?`<text x="${G.rx}" y="${G.ry}" text-anchor="middle" dominant-baseline="central" fill="${tc}" ${PieView.F} font-weight="700" font-size="22">${PieView.ROLES[er]}</text>`:'',
      tail:dd.map((c,i)=>{const[dx,dy]=pt(a+[-18,-6,6,18][i],153);return`<circle cx="${dx}" cy="${dy}" r="6" fill="${c==='g'?'var(--good)':'var(--bad)'}"/>`}).join('')})}).join('');
  return PieView.svg(g,'Starting line-up')}

  /** the score table pie of team t in a set. o: ro, serving, pos (player numbers by position), five, sx (substitution marks, see subMarks), ax (substitution picking: sel, outs), cn (captain number), bp (the selected {t,p}), colour (the team colour) */
  static forScorer(m, t, set, o) {const {ro,serving,pos,five,sx,ax,cn,bp,colour}=o,lu=pos||set.lu[t],nm=Html.esc(m[t].name);
  const g=[1,2,3,4,5,6].map(p=>{const G=PieView.geom(p),n=lu[p-1],pl=n&&m[t].pl.find(q=>q.n===n),sel=!!(bp&&bp.t===t&&bp.p===p)||!!(ax&&n&&ax.sel===String(n)),srv=!!(serving&&p===1&&n),cap=!!(n&&String(n)===(cn!==undefined?cn:Captaincy.onCourt(m[t].pl,set.lu[t],set.cap&&set.cap[t]))),off=p===6&&(five===undefined?Lineup.fiveInSet(set,t):five),sk=n&&sx?sx[String(n)]:null,
    tc=n?(srv?'var(--onyel)':'var(--onc)'):'var(--mut)',inter=ax?!!(n&&!off&&ax.outs.includes(String(n))):!ro&&!off,hnd=ax?`scSubPick('o','${Html.esc(n)}')`:`bpPick('${t}',${p})`;
    return PieView.slice(G,{p,inter,hnd,dim:!!ax&&!inter,off,tc,
      label:`${nm} position ${p}, ${off?'not used, five players':n?'player '+Html.esc(n)+(pl&&pl.name?' '+Html.esc(pl.name):'')+(cap?', captain':'')+(srv?', serving':'')+(sk?(sk.lock?', substitution done, replaced '+Html.esc(sk.w)+', cannot be substituted again':', replaced '+Html.esc(sk.w)):''):'empty'}`,
      fill:off?'var(--line)':n?(srv?'var(--yel)':colour):'var(--card)',
      stroke:sel||(ax&&inter)?'var(--fg)':'var(--line)',sw:sel?6:ax&&inter?3:2,dash:!!ax&&inter&&!sel,
      num:off?'':n?Html.esc(n):'+',numSize:n?46:32,
      mid:cap?`<circle cx="${G.tx}" cy="${G.ty}" r="33" fill="none" stroke="${tc}" stroke-width="4"/>`:'',
      corner:sk?{lock:sk.lock,parts:[sk.w]}:null})}).join('');
  return PieView.svg(g,`${nm} line-up`)}

  /** substitution marks for the pie: a substitute shows the number of the starter he replaced in the slice's bottom corner; a starter who came back shows the substitute's number and a lock (the substitution pair is complete) */
  static subMarks(t, st) {const o={},orig=st.starts[t]||[],sm=st.subm[t]||{};Object.keys(sm).forEach(c=>{const r=sm[c],w=orig[c-1];if(!r||r.no==null||w==null)return;if(r.b)o[String(w)]={w:String(r.no),lock:true};else o[String(r.no)]={w:String(w),lock:false}});return o}
}
