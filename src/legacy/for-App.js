/* legacy pieces for App (app), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const VER=App.versionHtml();
Feedback.load();
function renderCoach(){App.renderCoach(rdDep())}
const NAV_COACH=App.navHtml('coach');
const NAV_SCORER=App.navHtml('scorer');
function setApp(m){App.choose(apDep(),m)}
function changeView(){App.changeView(apDep())}
function goS(t){App.goScorer(apDep(),t)}
function pickView(){return App.pickHtml()}
function renderScorer(){App.renderScorer(rdDep())}
function render(){App.render(rdDep())}
/* called by App.start() while the screens still live here */
function legacyStart(){render()}
/* what the old code still owns, handed to App (changing view and score table tabs) */
const apDep=()=>({render:()=>render()});
/* what the old code still owns, handed to App (drawing the screens) */
const rdDep=()=>({S:S,VER:VER,NAV_COACH:NAV_COACH,NAV_SCORER:NAV_SCORER,get:id=>get(id),cvDep:()=>cvDep(),settingsView:()=>settingsView(),nrStatus:()=>nrStatus(),applyFx:()=>applyFx(),ruleForm:()=>ruleForm(),rulesHtml:()=>rulesHtml(),scorerSettings:()=>scorerSettings(),sttList:()=>sttList(),scorerMatches:()=>scorerMatches(),fitSheet:()=>fitSheet(),fitCrumbs:()=>fitCrumbs(),sgBind:()=>sgBind()});
