/* legacy pieces for Captaincy (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const rcapOf=(m,t)=>Captaincy.teamCaptain(m[t].pl);
const capNum=(m,t,set)=>Captaincy.onCourt(m[t].pl,set.lu[t],set.cap&&set.cap[t]);
/* a captain must always be on the court: when the captain leaves (substitution or a player who cannot continue) the coach declares the game captain; the team captain takes the role back as soon as he is on the court again */
function scCapNeed(m,t,st,out,inn){return Captaincy.mustDeclare(m[t].pl,st.pos[t],st.cap&&st.cap[t],out,inn)}
function bpCap(t,n){const m=S.sm.find(x=>x.id===S.mv.id),set=bset(m);if(set.on)return;(set.cap=set.cap||{})[t]=String(n);saveSM();if(lineupDone(m)){S.bp=null;S.mv.step='board';render();scrollTo(0,0);return}render()}
