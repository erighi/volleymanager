/* legacy pieces for RuleSet (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const getRule=id=>BOOK.get(id).data();
const ruleOf=m=>BOOK.forMatch(m).data();
const ruleText=r=>new RuleSet(r).text();
const ruleSub=r=>new RuleSet(r).substitutionsPerSet();
const ruleMin=r=>new RuleSet(r).timeLimit();
const rulePl=r=>new RuleSet(r).rosterPlayers(),ruleLib=r=>new RuleSet(r).rosterLiberos();
const ruleFive=r=>new RuleSet(r).fivePlayerAllowed(),ruleRoster=r=>new RuleSet(r).rosterLimited();
/* change of courts in the deciding set: when the first team reaches 8 points the teams swap courts (rule option, on unless switched off). Derived from the point log, so undo and remove points keep it right. */
const swapRule=r=>new RuleSet(r).swapAtEight();
/* ===== End of a set: points to win, two clear points, hard limit ===== */
const scSetRule=(m,i)=>new RuleSet(m.rule).setLimits(i);
/* MVP: at the end of a match that was played out, each team nominates a player of the other team (m.mvp[t] = number of the nominated player, or '-' for no nomination) */
/* rule option: on for custom rules unless switched off; the built-in rules do not ask for it */
const mvpRule=r=>new RuleSet(r).mvpRequired();
