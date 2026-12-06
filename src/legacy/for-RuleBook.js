/* legacy pieces for RuleBook (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const BOOK=new RuleBook(()=>S.r);
const BUILT=BOOK.builtIn();
const allRules=()=>BOOK.all();
const copy=o=>JSON.parse(JSON.stringify(o));
const setRule=(m,si)=>BOOK.forMatch(m).setRule(si);
function ruleCount(n){syncRule();new RuleSet(S.rd).resizeSets(n);render()}
function saveRule(){syncRule();const d=S.rd,msg=BOOK.problem(new RuleSet(d));
  if(msg){alert(msg);return}
  BOOK.save(new RuleSet(d));saveR();S.rd=null;render()}
function delRule(){const d=S.rd;if(d.id&&confirm('Delete this rule set? Matches already created keep their own copy.')){BOOK.remove(d.id);saveR()}S.rd=null;render()}
