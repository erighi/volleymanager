/* legacy pieces for RuleEditor (ui), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function rulesHtml(){return RuleEditor.list(allRules(),BUILT.map(b=>b.id))}
const RD0=()=>RuleEditor.blank();
function newRule(){S.rd=RD0();render()}
function editRule(id){S.rd=RuleEditor.copyOf(S.r.find(r=>r.id===id));render()}
function syncRule(){RuleEditor.sync(S.rd)}
function ruleForm(){return RuleEditor.form(S.rd)}
