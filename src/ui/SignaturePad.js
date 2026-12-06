/**
 * SignaturePad (ui): drawing a signature with a finger or stylus and keeping it as an SVG path, and showing a saved
 * signature (on the screen and on the scoresheet). Used by the score table: each team signs its roster, and at the end
 * of the match the captains, referees and scorer sign. Which signature is being drawn (the screen state S.sg), saving
 * it into the match, the messages and the redraw stay with the old code (sgPad, sgSave, sgSaveE, ...) until ScorerView.
 */
class SignaturePad {
  /** size of the drawing area (the units of a saved path) */
  static get W() { return 300; }
  static get H() { return 100; }

  /** a saved signature ({w,h,d,at}) as an svg; sheet: 1 for the scoresheet, 2 for its small cells, else the screen */
  static view(sig, sheet) {if(!sig||!sig.d)return'';return`<svg viewBox="0 0 ${+sig.w||SignaturePad.W} ${+sig.h||SignaturePad.H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Signature" style="display:block;width:100%;height:${sheet===2?'4.4mm':sheet?'5.6mm':'auto'}"><path d="${Html.esc(sig.d)}" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`}

  /** the drawing area with the path drawn so far (d) */
  static pad(d) { return `<svg id="sgpad" viewBox="0 0 ${SignaturePad.W} ${SignaturePad.H}" preserveAspectRatio="none" role="img" aria-label="Signature pad, draw with a finger or stylus" style="display:block;width:100%;aspect-ratio:3/1;margin-top:8px;border:1px dashed var(--mut);border-radius:8px;background:#fff;touch-action:none"><path id="sgpath" d="${Html.esc(d)}" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }

  /** a path long enough to count as a signature (at least one stroke and 40 characters) */
  static enough(d) { return d.split('M').length >= 2 && d.length >= 40; }

  /** the signature to save into the match */
  static record(d, at) { return { w: SignaturePad.W, h: SignaturePad.H, d, at }; }

  /** the name of an end-of-match signer (k: ca, cb, r1, r2, sc) */
  static signName(m, k) { return ({ca:'Captain '+m.a.name,cb:'Captain '+m.b.name,r1:'1st referee',r2:'2nd referee',sc:'Scorer'})[k]||k; }

  /** the roster signature card of team t (name: the team name; sig: the saved signature; d: the path being drawn, or null to show the saved one) */
  static rosterCard(name, t, sig, d) {
    return `<div class="card"><b>Signature: ${Html.esc(name)}</b><div class="mut">The coach or captain signs here to confirm the roster.</div>`+(d!=null?
    SignaturePad.pad(d)+`<div class="row" style="margin-top:8px"><button onclick="sgClear()">Clear</button><button class="pri" onclick="sgSave('${t}')">Save signature</button></div>`
    :`<div class="sgbox">${SignaturePad.view(sig)}</div><div class="mut" style="margin-top:4px">Signed ${Fmt.clock(sig.at)}.</div><div class="row" style="margin-top:8px"><button onclick="sgRedo('${t}')">Sign again</button></div>`)+`</div>`;
  }

  /** an end-of-match signature card (label: who signs; req: required; d: the path being drawn or null; locked: the match is signed off) */
  static finalCard(label, k, req, sig, d, locked) {
    return `<div class="card"><b>${Html.esc(label)}</b>${req?'':' <span class="mut">(if there is one)</span>'}`+(d!=null?SignaturePad.pad(d)+`<div class="row" style="margin-top:8px"><button onclick="sgClear()">Clear</button><button onclick="sgCancelE()">Cancel</button><button class="pri" onclick="sgSaveE('${k}')">Save signature</button></div>`
    :sig?`<div class="sgbox">${SignaturePad.view(sig)}</div><div class="mut" style="margin-top:4px">Signed ${Fmt.clock(sig.at)}.</div>${locked?'':`<div class="row" style="margin-top:8px"><button onclick="sgStartE('${k}')">Sign again</button></div>`}`
    :`<div class="mut" style="margin-top:4px">Not signed yet.</div>${locked?'':`<div class="row" style="margin-top:8px"><button class="pri" onclick="sgStartE('${k}')">Sign</button></div>`}`)+`</div>`;
  }

  /** attach the drawing events to the pad svg; state() gives the signature being drawn ({d}), read at every stroke */
  static bind(svg, state) {if(!svg||!state())return;const path=svg.querySelector('#sgpath');let down=false,lx=-9,ly=-9;
  const pt=e=>{const r=svg.getBoundingClientRect();return[+((e.clientX-r.left)/(r.width||SignaturePad.W)*SignaturePad.W).toFixed(1),+((e.clientY-r.top)/(r.height||SignaturePad.H)*SignaturePad.H).toFixed(1)]};
  svg.addEventListener('pointerdown',e=>{down=true;try{svg.setPointerCapture(e.pointerId)}catch(_){}const[x,y]=pt(e);lx=x;ly=y;state().d+=(state().d?' ':'')+'M'+x+' '+y+' L'+x+' '+y;path.setAttribute('d',state().d);e.preventDefault()});
  svg.addEventListener('pointermove',e=>{if(!down)return;const[x,y]=pt(e);if(Math.hypot(x-lx,y-ly)<.8)return;lx=x;ly=y;state().d+=' L'+x+' '+y;path.setAttribute('d',state().d);e.preventDefault()});
  const up=()=>{down=false};svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up)}
}
