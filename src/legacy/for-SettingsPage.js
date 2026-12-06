/* legacy pieces for SettingsPage (ui), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function lvlHead(title){return SettingsPage.lvlHead(title,!!S.lm)}
/* ===== Settings: one page builder for both views. Every group says in which views it is shown. To show a group (or a part of one) in another view, add that view to its list; nothing is rebuilt. ===== */
const settingsParts=()=>({sopen:S.sopen,gopen:S.gopen,org:orgBody,rules:rulesHtml,ruleCount:()=>allRules().length,skills:SKN,scale:gScale,glyph:CoachView.G});
function settingsPage(view){return SettingsPage.page(view,settingsParts())}
function settingsView(){if(S.rd)return ruleForm();return settingsPage('coach')}
function scorerSettings(){return settingsPage('scorer')}
