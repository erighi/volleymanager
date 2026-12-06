/**
 * App (app): The entry point and the root of the app: it makes the two parts of the app state (the screen state and
 * the data lists), the router, and knows which view the device uses (coach view or score table) and the version.
 * index.html calls App.start(). While the screens still live in legacy.js, start hands over to them.
 *
 * Every screen is drawn by render (the old name stays as a one-line wrapper in for-App.js).
 */
class App {
  /** the version shown on every screen (the cache name in sw.js and the file versions in index.html carry it too) */
  static version() { return '1.66.22'; }

  /** the version line at the bottom of every screen */
  static versionHtml() { return '<div class="mut" style="text-align:center;margin-top:28px;font-size:12px">Version ' + App.version() + '</div>'; }

  /** the screen state, made once */
  static ui() { return App._ui || (App._ui = new UiState()); }
  /** the data lists, made once */
  static library() { return App._library || (App._library = new Library()); }
  /** the router over the screen state, made once */
  static router() { return App._router || (App._router = new Router(App.ui())); }

  /** the view this device uses: 'coach', 'scorer', or null when it has not been chosen yet (read from the device once) */
  static mode() {
    if (App._mode === undefined) { const r = Store.text(Store.key('appMode')); App._mode = r === 'coach' || r === 'scorer' ? r : null; }
    return App._mode;
  }

  /** chooses the view for this device and remembers it on the device; null forgets the choice */
  static setMode(mode) {
    App._mode = mode;
    if (mode === null) Store.remove(Store.key('appMode')); else Store.setText(Store.key('appMode'), mode);
  }

  /**
   * the buttons of the navigation bar of a view. The coach view's buttons are the ones in index.html (read once,
   * before the bar is first replaced); the score table's come from ScorerView.tabs().
   */
  static navHtml(mode) {
    if (mode === 'scorer') return ScorerView.prototype.tabs().map(([k, label]) => '<button id="t-s' + k + '" onclick="goS(\'' + k + '\')">' + label + '</button>').join('');
    if (App._coachNav === undefined) App._coachNav = document.getElementById('mainnav').innerHTML;
    return App._coachNav;
  }

  /** the device is told which view it is used for (coach view or score table): remembered, then the screen is drawn from the top. d: {render} */
  static choose(d, mode) { App.setMode(mode); App.router().chooseMode(mode); d.render(); scrollTo(0, 0); }

  /** back to the choice of view (from Settings) */
  static changeView(d) { App.setMode(null); App.router().changeMode(); d.render(); scrollTo(0, 0); }

  /** a tab of the score table */
  static goScorer(d, tab) { App.router().goScorer(tab); d.render(); scrollTo(0, 0); }

  /** the page where the device is told which view it is used for */
  static pickHtml() {const b=(k,t,d)=>`<button onclick="setApp('${k}')" style="display:block;width:100%;text-align:left;padding:16px;margin:12px 0;font-size:16px"><b style="font-size:18px">${t}</b><div class="mut" style="margin-top:4px">${d}</div></button>`;
  return`<h1>VolleyScout</h1><div class="mut">Choose how this device will be used. The choice is remembered. You can change it later in Settings.</div>${b('coach','Coach view','Your own team: roster, line-ups, rotation, substitutions and scouting.')}${b('scorer','Score table','Official scoring of a match between two teams. Set the match up in advance, then score it.')}`}

  /** draws the whole screen: the choice page, or the coach view or the score table with its navigation bar. d: what the old code still owns {S, VER, NAV_COACH, NAV_SCORER, get, cvDep, ...} */
  static render(d) {const nav=document.getElementById('mainnav'),app=document.getElementById('app');
  const appMode=App.mode();
  if(appMode===null){nav.style.display='none';app.innerHTML=App.pickHtml()+d.VER;return}
  nav.style.display='';
  if(appMode==='scorer'){if(nav.dataset.m!=='s'){nav.innerHTML=d.NAV_SCORER;nav.dataset.m='s'}App.renderScorer(d);return}
  if(nav.dataset.m!=='c'){nav.innerHTML=d.NAV_COACH;nav.dataset.m='c'}
  App.renderCoach(d)}

  /** the coach view */
  static renderCoach(d) {
  const m=d.S.cur&&d.get(d.S.cur);
  document.getElementById('app').innerHTML=(m?CoachView.matchView(d.cvDep(),m):d.S.tab==='stats'?CoachView.statsView(d.cvDep()):d.S.tab==='settings'?d.settingsView():d.S.tab==='teams'||d.S.tab==='opps'?CoachView.teamsView(d.cvDep()):CoachView.listView(d.cvDep()))+d.VER;
  ['matches','teams','stats','settings'].forEach(t=>{const b=document.getElementById('t-'+t);if((d.S.tab===t||(t==='teams'&&d.S.tab==='opps'))&&!m)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});d.nrStatus();d.applyFx()}

  /** the score table */
  static renderScorer(d) {const t=d.S.stab;
  document.getElementById('app').innerHTML=(t==='rules'?(d.S.rd?d.ruleForm():'<h1>Rules</h1>'+d.rulesHtml()):t==='settings'?d.scorerSettings():t==='tournaments'?d.sttList():d.scorerMatches())+d.VER;
  ['matches','tournaments','rules','settings'].forEach(k=>{const b=document.getElementById('t-s'+k);if(!b)return;if(t===k)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});d.fitSheet();d.fitCrumbs();d.sgBind()}

  /** The only call index.html makes. While the screens still live in legacy.js it hands over to them. */
  static start() {
    if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    legacyStart();
  }
}
