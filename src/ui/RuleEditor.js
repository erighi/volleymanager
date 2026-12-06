/**
 * RuleEditor (ui): The rule set cards and the form to create and edit a rule set; the same in both views (the Tournament
 * rules group of the Settings page shows the cards, a tap on Edit or Create rule set opens the form). A rule set defines
 * the number of sets, the points to win, hard limits, time limits, timeouts, substitutions and the score table options.
 * The form works on a copy of the rule set kept in the screen state (S.rd); sync() reads what the person typed into
 * that copy, and saving, deleting and redrawing stay with the old code (saveRule, delRule, ruleCount) because they
 * change the rule book, show messages and redraw.
 */
class RuleEditor {
  /** a new rule set to fill in: the plain data of a blank rule set */
  static blank() { return RuleSet.blank().data(); }

  /** a copy of a rule set to edit, with every setting filled in (the built-in rule sets are not edited) */
  static copyOf(rule) { return new RuleSet(rule).editable().data(); }

  /** the rule sets as cards (rules: all rule sets; builtIds: ids of the built-in ones, which have no Edit button) and the button to create one */
  static list(all, builtIds) {
  let out = `<div class="mut">A rule set defines the number of sets, the points to win, hard limits and time limits. You pick one when you create a match.</div>`;
  all.forEach(r=>{const bi=builtIds.some(id=>id===r.id);
    out+=`<div class="card"><div class="row sp"><b>${Html.esc(r.name)}</b>${bi?'<span class="mut">Built in</span>':`<button onclick="editRule('${r.id}')">Edit</button>`}</div>${r.sets.map((x,i)=>`<div class="mut">Set ${i+1}: ${x.win} to win${x.hard?', hard limit '+x.hard:', win by 2'}</div>`).join('')}${new RuleSet(r).timeLimit()?`<div class="mut">Match time: ${new RuleSet(r).timeLimit()} minutes</div>`:''}<div class="mut">Timeouts: ${new TimeoutRules(r).limit()} per team per set</div><div class="mut">Substitutions: ${new RuleSet(r).substitutionsPerSet()} per team per set</div>${new RuleSet(r).rosterLimited()?'<div class="mut">Roster limit: 12 players + 1 or 2 liberos</div>':''}${r.five?'<div class="mut">Teams may play with 5 players</div>':''}${r.pts?`<div class="mut" style="white-space:pre-line">Tournament points: ${Html.esc(r.pts)}</div>`:''}</div>`});
  out+=`<button class="pri" onclick="newRule()">Create rule set</button>`;
  return out;
  }

  /** reads the form's fields into the rule set copy d (nothing happens when the form is not on the page) */
  static sync(d) {
    const g=i=>document.getElementById(i);if(!g('r-n'))return;d.name=g('r-n').value.trim();d.roster=g('r-ro').checked;d.min=parseInt(g('r-t').value,10)||null;{const v=g('r-to').value.trim();d.to=v===''?2:Math.max(0,Math.min(9,parseInt(v,10)||0))}{const v=g('r-sb').value.trim();d.sub=v===''?6:Math.max(0,Math.min(99,parseInt(v,10)||0))}{const v=g('r-pl').value.trim();d.pl=v===''?12:Math.max(6,Math.min(30,parseInt(v,10)||12))}{const v=g('r-lb').value.trim();d.lib=v===''?2:Math.max(0,Math.min(6,parseInt(v,10)||0))}
  {const e=g('r-pts');d.pts=e?e.value.trim():(d.pts||'')}
  {const e=g('r-f5');if(e)d.five=e.checked}
  {const e=g('r-sw8');if(e)d.swap8=e.checked}
  {const e=g('r-mvp');if(e)d.mvp=e.checked}
  d.sets=d.sets.map((x,i)=>({win:parseInt(g('r-w'+i).value,10)||0,hard:parseInt(g('r-h'+i).value,10)||null}))
  }

  /** the form for the rule set copy d: a new rule set when it has no id, else an edit form with a Delete button */
  static form(d) {
    
  return `<div class="row sp"><button onclick="S.rd=null;render()">Back</button>${d.id?'<button class="del" onclick="delRule()">Delete</button>':''}</div><h1 style="margin-top:10px">${d.id?'Edit rule set':'New rule set'}</h1>
  <div class="card"><label for="r-n">Name</label><input id="r-n" autocomplete="off" value="${Html.esc(d.name)}" placeholder="For example SADVA"><label for="r-c">Number of sets</label><select id="r-c" onchange="ruleCount(+this.value)">${[1,2,3,4,5].map(n=>`<option${n===d.sets.length?' selected':''}>${n}</option>`).join('')}</select>
  <label for="r-t">Match time in minutes (optional)</label><input id="r-t" inputmode="numeric" placeholder="untimed" value="${d.min||''}"><label for="r-to">Timeouts per team per set</label><input id="r-to" inputmode="numeric" value="${d.to==null?2:d.to}"><label for="r-sb">Substitutions per team per set (0 hides the counter)</label><input id="r-sb" inputmode="numeric" value="${d.sub==null?6:d.sub}"><label for="r-pl">Players on a team roster (score table, 12 if empty)</label><input id="r-pl" inputmode="numeric" value="${d.pl==null?12:d.pl}"><label for="r-lb">Liberos on a team roster (score table, 2 if empty)</label><input id="r-lb" inputmode="numeric" value="${d.lib==null?2:d.lib}">
  <label style="display:flex;gap:8px;align-items:center;color:var(--fg);font-size:16px;margin-top:14px"><input id="r-ro" type="checkbox" style="width:22px;height:22px;flex:none" ${new RuleSet(d).rosterLimited()?'checked':''}>Limit the roster to 12 players + 1 or 2 liberos</label>
  <label style="display:flex;gap:8px;align-items:center;color:var(--fg);font-size:16px;margin-top:14px"><input id="r-f5" type="checkbox" style="width:22px;height:22px;flex:none" ${new RuleSet(d).fivePlayerAllowed()?'checked':''}>Teams may play with 5 players</label><div class="mut" style="margin-top:4px">Score table. Zone 6 is greyed out for a five-player team, and every sixth rotation becomes a ghost rotation.</div>
  <label style="display:flex;gap:8px;align-items:center;color:var(--fg);font-size:16px;margin-top:14px"><input id="r-sw8" type="checkbox" style="width:22px;height:22px;flex:none" ${new RuleSet(d).swapAtEight()?'checked':''}>Teams change courts at 8 points in the deciding set</label><div class="mut" style="margin-top:4px">Score table. On for every rule unless you switch it off.</div>
  <label style="display:flex;gap:8px;align-items:center;color:var(--fg);font-size:16px;margin-top:14px"><input id="r-mvp" type="checkbox" style="width:22px;height:22px;flex:none" ${new RuleSet(d).mvpRequired()?'checked':''}>Each team nominates an MVP of the other team at the end of the match</label><div class="mut" style="margin-top:4px">Score table. Asked with the signatures when the match is played out. The nominations are written in the remarks of the scoresheet.</div></div>
  <div class="card"><label for="r-pts">How teams earn points in a tournament</label><textarea id="r-pts" rows="4" placeholder="Example: win 3-0 or 3-1 = 3 points; win 3-2 = 2 points; loss 2-3 = 1 point; loss 0-3 or 1-3 = 0 points">${Html.esc(d.pts||'')}</textarea><div class="mut" style="margin-top:6px">A note for now. Tournament standings are not calculated yet.</div></div>
  ${d.sets.map((x,i)=>`<div class="card"><b>Set ${i+1}</b><div class="row" style="flex-wrap:nowrap;margin-top:4px;align-items:flex-start"><div style="flex:1;min-width:0"><label for="r-w${i}">Points to win</label><input id="r-w${i}" inputmode="numeric" value="${x.win||''}"></div><div style="flex:1;min-width:0"><label for="r-h${i}">Hard limit</label><input id="r-h${i}" inputmode="numeric" placeholder="none" value="${x.hard||''}"></div></div></div>`).join('')}
  <div class="mut">Points to win: the team also needs a 2-point lead. Hard limit: the first team to reach it wins, even without a 2-point lead; leave empty for no limit. Match time: one countdown for the whole match. When it runs out, the team with more points wins the set in progress and the match is over. Leave empty for an untimed match.</div>
  <div style="margin-top:14px"><button class="pri" onclick="saveRule()">Save rule set</button></div>`;
  }
}
