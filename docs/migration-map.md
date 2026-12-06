# Migration map (generated)
> **Done in 1.60.1:** Html, Fmt and Store. `legacy.js` keeps one line aliases for them (`esc`, `ordn`, `fmtT`, `todayS`, `hm`, `hms`, `IC_L`, `IC_S`, `IC_V`, `DOCIC`, the key constants `K`, `PK` ... `ORGK` and the `saveP`/`saveT`/`save`/`saveR`/`saveSM`/`saveStt`/`saveTn`/`saveSkx`/`orgSave`/`tbSave` writers). They are removed when their callers are updated to call the classes directly.
>
> **Done in 1.60.2:** RuleSet and RuleBook. `legacy.js` keeps one-line aliases (`BOOK`, `BUILT`, `allRules`, `getRule`, `ruleOf`, `setRule`, `ruleText`, `ruleSub`, `ruleMin`, `rulePl`, `ruleLib`, `ruleFive`, `ruleRoster`, `swapRule`, `scSetRule`, `mvpRule`, `RD0`). The rule form screens (`ruleForm`, `syncRule`, `editRule`, `saveRule`, `delRule`, `ruleCount`) stay in legacy until `RuleEditor` is built; they now call the classes for the rules. The two views still read a set's rule differently (`setRule` clamps to the last set, `setLimits` does not); behaviour kept as it was.
>
> **Done in 1.62.2:** SubstitutionRules (the pure rules). `legacy.js` keeps one-line aliases `subRep`, `subWhy`, `libWhy`, `emWhy`, `subsUsed`, `injured`, `libSwap` and `scSubOpts`. The pieces that need the match or the screen (`subState`, `subCheck`, `libCheck`, `emCheck`, `subIn`, `subPickPid`, `pushSub`, `autoLib`, `libOut`, `libSetup`, ...) stay until the Match, Lineup and view classes exist.
>
> **Changed in 1.63.0:** an exceptional substitution (injury) is only allowed when no regular substitution is possible for the injured player (coach view; the score table has no exceptional substitution). New `regularPossible` in legacy.
>
> **Done in 1.63.1:** CourtSides. `legacy.js` keeps one-line aliases `SIDE`, `oppT`, `oppS`, `tossRes`, `tossText`, `isTB`, `tbSwapAt`, `tbSwapped`, `tbTossOk`, `tbLocked`, `sideOfT`, `sideNow` and `serveOfT`. The toss screen (`openToss`, `tsLk`, `tsWin`, `tsPick`, `tsOther`, `tsBack`, `tsClear`, `tsSave`, `tossLine`), `sideInfo` and `tcol` stay with the screens.
>
> **Done in 1.63.2:** Tournament and the new TournamentBook (coach list `TNB`, score table list `STB`). `legacy.js` keeps one-line aliases `newTn`, `tnTeams`, `tnTeamIds`, `setTnTeam`, `tnFmt`, `setTnFmt`, `renameTn`, `delTn`, `sttOf`, `sttRule` and the list sorting; the forms and lists (`tnPick`, `addTn`, `tnAddMatch`, `setTn`, `tnOpts`, `newStt`, `editStt`, `syncStt`, `sttRulePick`, `saveSttForm`, `delStt`, `sttForm`, `sttList`, `bySt`) stay with the screens. `matchBusy` is a rule about a match and waits for the Match class. Future: the organiser's tournaments should be importable by the coach; the two shapes (`fmt` and `rule`) are merged then.
>
> **Done in 1.63.3:** ActionLog (the score table's audit log in `match.alog`). `legacy.js` keeps one-line aliases `scLog`, `scLogTxt`, `scLogText` and a helper `scLogger(m)` that gives the class its three labels; the log screen and its buttons (`openLog`, `logView`, `lgCopy`, `lgDownload`) stay with the screens.
>
> **Done in 1.63.4:** Match, score table side (the pure rules). `legacy.js` keeps one-line aliases `scSetsWon`, `scMatchWinner`, `scFinWinner`, `scFinSets`, `scFinTxt`, `mvpNeeded`, `mvpDone`, `FINREQ` and a helper `scM(m)` that gives the class the running set points. Still in legacy: the coach match pieces (`tally`, `setsWon`, `matchBusy`, `finish`, `addMatch`, `del`), the match form (`HDF`, `HD0`, `SX0`, `newSM`, `editSM`, `syncSx`, `smTnPick`, `newSMT`, `sxCancel`, `saveSMatch`, `delSMatch`, `smForm`) and the dialogs (`scRem*`, `scFinAsk`, `scFinPick`, `scFinCancel`, `scFinConfirm`, `scFinReopen`, `scFinish`, `scMvp`, `mvpTxt`).
>
> **Done in 1.63.5:** Lineup (the pure rules). `legacy.js` keeps one-line aliases `SYSP`, `RC`, `RN`, `slotOk`, `lineupOf`, `sysSlots`, `sysFit`, `autoFill`, `sysEval`, `f5s`, `f5Mid`, `f5`, `lineupDone`; `setPos`, `copyPrev` and `bpPlace` call the class for their calculations. Still in legacy: `sysCheck` (the check card), `setSys`, `setServe`, `pickPos`, `setPos`, `copyPrev`, `setFive`, `declF5`, `openLineup`, `bpPick`, `bpFive`, `bpPlace`, `bpClear` (they change the match or the screen).
>
> **Done in 1.63.6:** Captaincy. `legacy.js` keeps one-line aliases `rcapOf`, `capNum` and `scCapNeed`; `bpCap` (it records the declared captain and moves on in the line-up screen) stays.
>
> **Done in 1.63.7:** Team and the new TeamBook (`TMB`, over `S.t`). `legacy.js` keeps one-line aliases `myTeam`, `myTeams`, `inTeam`, `teamByName`, `ensureTeam`; `addTeam`, `toggleMine`, `renameTeam` and `delTeam` call the class for the list changes (`delTeam` still moves or removes the team's players in legacy until Roster and Player exist). `openTeam` stays with the screens. `tmOf` was listed under Team but is about a match's `tm` data, not about teams; it stays in legacy. Note: `ensureTeam` and `addTeam` make ids in two slightly different formats (with and without a random part); kept as it was.
>
> **Done in 1.63.8:** Player. `legacy.js` keeps one-line aliases `ROLES`, `pTm`, `pNum`, `pRole`, `tv`, `prefsOf`, `freezeTm`, `syncPrimary`; `savePlayer`, `shareIn`, `archivePlayer`, `delPlayer` and `delTeam` call the class for the changes to the player data. Still in legacy: `prefSlots`, `pfChg`, `roleOptsHtml`, `editPlayer` (screens and form), `canRoleEdit` (a match rule), `RC` and `RN` (these belong to Lineup and are already aliases). Note: deleting a team leaves an empty list of other teams on the players who stay (`also: []`), while removing one player from a team deletes the list; kept as it was.
>
> **Done in 1.63.9:** Roster. `legacy.js` keeps one-line aliases `cnt`, `over`, `unplace`, `teamSigned`, `teamDone`, `rosterDone`, `teamReady`, `rosterReady`, `rxSide`; `commitTeam` uses `Roster.build` and `replace`, and the player lists use `Roster.compare` for the sort. The roster screens and their actions stay in legacy (they read forms, ask, alert and save). Note: the coach view's roster limit is fixed at 12 players and 2 liberos (`Roster.limitProblem`), while the score table takes the limits from the rule set (`RuleSet.rosterPlayers`, `rosterLiberos`); kept as it was.
>
> **Done in 1.63.10:** Rotation (the two replay engines). `curLU`, `scState` and `rotLU` stay in `legacy.js` as short functions that collect the values from the match and call the class; the engines' code was moved as it was. `SetPlay` and `ScoutStats` are what is left.
>
> **Done in 1.63.11:** ScoutStats. `legacy.js` keeps one-line aliases `T`, `TH`, `TA`, `SCDEF`, `SKN`, `SKXDEF`, `setSkx`, `gScale`, `actCount`, `fOk`; the grade scales load through `normalizeServeGrades`, and `serveStats`, `attendStats` and `serveTable` take their numbers from the class and keep only the html. Still in legacy: the grade settings (`saveScale`, `resetScale`, `saveSkx`), the scouting actions (`serve`, `advGrade`, `undo`: they change the match log, so they go with SetPlay), `actRow`, `lostTable`, `statsFilter`. Only `SetPlay` is left.
>
> **Done in 1.63.12:** SetPlay, the rules and calculations. `legacy.js` keeps one-line aliases `setWin`, `autoServe`, `curSet`, `setReady`, `setStarted`, `setBusy`, `canResetSet`, `bset`, `scWinner`, `scCnt`, `scEKey`, `scFfResult`, `scQ`, `scCanUndo`; `resetSet`, `scUndo` and `scRemove` call the class for the change to the match data, and the score table actions use `SetPlay.isOpen`. Still in legacy, because they change the screen or ask the user: `rallyDone`, `point`, `setPd`, `endSet`, `note`, `startSet`, `clearSet`, `resetBtn`, `reopenSet`, `reopenBtn`, `startSetS`, and the end, forfeit, reopen, remove, timeout, substitution and five-player dialogs and actions of the score table (`scEndAsk`, `scSetEndAsk`, `scSetFf*`, `scEnd*`, `scReopen`, `scNextSet`, `scSub`, `scRemove*`, `scTo`, `scLeave`, `scPt`, `scSwapOk`, `scUndo`). They move with `CoachView` and `ScorerView`. **All the domain classes are migrated** (Match, Lineup, Rotation, SetPlay, and so on). The other layers are still skeletons: infra (`Backup`, `Feedback`, `Organiser`, `Settings`, `Theme`), ui (`Crumbs`, `PieView`, `RuleEditor`, `Scoresheet`, `SettingsPage`, `SignaturePad`, `TacticalBoard`), views (`View`, `Screen`, `CoachView`, `ScorerView`) and app (`Router`, `UiState`).
>
> **Done in 1.64.0:** UiState and the new Library (the old `S` split in two). `S` stays in `legacy.js` as an alias over both (`UI`, `LIB`, `DATA`), so nothing else changed. Next: `App` and `Router`, then the small infra classes, the ui classes and the views.
>
> **Done in 1.64.1:** App and Router. `legacy.js` keeps `go`, `open_`, `goS`, `setApp` and `changeView` as short functions (router, then `render()` and scroll), `VER`, `NAV_COACH`, `NAV_SCORER` from `App`, and `render` asks `App.mode()`. `render`, `renderCoach`, `renderScorer` and `pickView` stay until the screens are classes. Next: the small infra classes (Theme, Organiser, Settings, Feedback, Backup), the ui classes, then CoachView and ScorerView.
>
> **Done in 1.64.2:** Theme. `legacy.js` keeps `applyTheme`, `setTheme`, `SET_THEMES` and `tbDark` as short calls and starts it with `Theme.start()`. Next in the order: Organiser, Settings, Feedback, Backup (infra), then the ui classes, then CoachView and ScorerView.
>
> **Done in 1.64.3:** Organiser. `legacy.js` keeps `orgLogoOk`, `orgSetName`, `orgClearLogo`, `orgPickLogo` as short calls and `orgBody` (html) until `SettingsPage` exists. Next in the order: Settings, Feedback, Backup (infra), then the ui classes, then CoachView and ScorerView.
>
> **Done in 1.64.4:** Settings (scouting level and scout layout). `legacy.js` keeps `setMode`, `setDefMode`, `applyLayout`, `setLayout` as short calls and `COG` for `lvlHead`. Next in the order: Feedback, Backup (infra), then the ui classes, then CoachView and ScorerView.
>
> **Done in 1.64.5:** Feedback (flash and click sound). `legacy.js` keeps `setFx` and `applyFx` as short calls because they use the screen state `S.fx` and `render()`. Next in the order: Backup (infra), then the ui classes, then CoachView and ScorerView.
>
> **Done in 1.64.6:** Backup, the last infra class. `legacy.js` keeps `exportData`, `applyBackup`, `pickImport` and `importFile` as short calls (they use `LIB`, `SC`, `SKX`, the saving functions, `S` and `render()`). Next in the order: the ui classes, then CoachView and ScorerView.
>
> **Done in 1.64.7:** SettingsPage, the first ui class. `legacy.js` keeps `lvlHead`, `toggleLM`, `settingsParts`, `settingsPage`, `settingsView` and `scorerSettings` as short calls. Next in the order: the other ui classes, then CoachView and ScorerView.
>
> **Done in 1.66.22:** App slice 13: `render`, `renderCoach`, `renderScorer` (from `for-App.js`) moved into `App`; the old names stay as one-line wrappers; the dependency object is `rdDep()`. Tests `t199.js`, `fuzz_render.js` (new: every view and screen state, the navigation bar, `aria-current`, the calls made after drawing, scroll counts), `mut/App2.json` (28 mutations, all caught).
>
> **Done in 1.66.21:** App slice 12: `setApp`, `changeView`, `goS`, `pickView` (from `for-App.js`) moved into `App` as `choose`, `changeView`, `goScorer`, `pickHtml`; the old names stay as one-line wrappers; the dependency object is `apDep()` (only `render`). `render`, `renderCoach`, `renderScorer` stay for a later slice. Tests `t198.js`, `fuzz_navigation.js` (now also counts the scrolls), `mut/App.json` (14 mutations, all caught).
>
> **Done in 1.66.20:** ScoreOutput slice 11 (new class in the views layer): the score table's scoresheet and action log pages `openSheet`, `sheetView` (from `for-Scoresheet.js`) and `openLog`, `logView`, `lgCopy`, `lgDownload` (from `for-ActionLog.js`) moved into `ScoreOutput`; the old names stay as one-line wrappers (they go in slice 13); the dependency object is `soDep()`. Tests `t197.js`, `fuzz_scoreoutput.js`, `mut/ScoreOutput.json` (32 mutations, all caught).
>
> **Done in 1.66.19:** ScoreLineup slice 10 (new class in the views layer): the score table's line-up step `openLineup`, `bpPick`, `bpFive`, `bpPlace`, `bpClear` (from `for-Lineup.js`) and `startSetS` (from `for-SetPlay.js`) moved into `ScoreLineup`; the old names stay as one-line wrappers (they go in slice 13); the dependency object is `slDep()`. Tests `t196.js`, `fuzz_scorelineup.js`, `mut/ScoreLineup.json` (27 mutations, all caught).
>
> **Done in 1.66.18:** ScoreSteps slice 9 (new class in the views layer): the score table's roster step `openRoster`, `rxSide`, `syncRx`, `commitTeam`, `rxTeam`, `saveRoster`, `rxNext` (from `for-Roster.js`) and toss step `openToss`, `tsLk`, `tsWin`, `tsPick`, `tsOther`, `tsClear`, `tsSave`, `tsBack` (from `for-CourtSides.js`) moved into `ScoreSteps`; the old names stay as one-line wrappers (they go in slice 13); the dependency object is `ssDep()`. Tests `t195.js`, `fuzz_scoresteps.js`, `mut/ScoreSteps.json` (29 mutations, all caught).
>
> **Done in 1.66.17:** ScoreForms slice 8 (new class in the views layer): the score table's match form and tournament screens `editSM`, `syncSx`, `saveSMatch`, `delSMatch`, `smForm` (from `for-Match.js`) and `saveSttForm`, `delStt`, `sttForm`, `sttList`, `bySt` (from `for-Tournament.js`) moved into `ScoreForms`; the old names stay as one-line wrappers (they go in slice 13); the dependency object is `sfDep()`. Tests `t194.js`, `fuzz_scoreforms.js`, `mut/ScoreForms.json` (20 mutations, all caught).
>
> **Done in 1.66.16:** CoachActions slice 7: the match and tournament actions `addMatch`, `finish`, `del`, `note`, `setTnTeam`, `tnPick`, `setTnFmt`, `addTn`, `tnAddMatch`, `renameTn`, `delTn`, `setTn` moved from the legacy files into `CoachActions`; the page strings call `Coach.name(...)`; `cvDep()` gained `TNB`, `ensureTeam`, `newTn`, `nrSel`, `nrStatus`, `saveTn`, `tnTeams`. Tests `t193.js`, `fuzz_coachactions2.js`, `mut/CoachActions2.json` (50 mutations, all caught).

> **Done in 1.66.15:** CoachActions slice 6 (new class in the views layer): the team and player actions `addTeam`, `delTeam`, `openTeam`, `toggleMine`, `renameTeam` (from `for-Team.js`) and `editPlayer`, `shareIn`, `archivePlayer`, `savePlayer`, `delPlayer`, `pfChg`, `prefSlots`, `roleOptsHtml` (from `for-Player.js`) are now methods of `CoachActions`; the page reaches them through `Coach.addTeam()` and so on; 13 pieces left `src/legacy`. Next: the match and tournament actions.
>
> **Done in 1.66.14:** wrapper clean-up, group 3: the page's onclick and onchange strings now call one global handler object, `Coach` (`Coach.go('teams')`, `Coach.open_(id)`, `Coach.setDate(this.value)`, `Coach.setFmt(this.value)`, `Coach.togglePM(k)`, `Coach.toggleTimer()`, `Coach.setSetView(i)`, `Coach.listPick(pid)`, `Coach.toggleLM()`), defined in `for-CoachView.js`; the nine loose wrappers are gone. The button text changed in `CoachView.js`, `SettingsPage.js`, `for-PieView.js` and the tab bar in `index.html`; `golden.json` was re-recorded and equals the old one once `Coach.` is removed from the 25 handler strings. Still wrapped: `get`, `sc`, `cnt`, `over`.
>
> **Done in 1.66.13:** wrapper clean-up, group 2: removed 15 wrappers (`G`, `pnum`, `libCard`, `panelBox`, `subLog`, `subCard`, `timeLeft`, `reAuto`, `byNum`, `listView`, `matchView`, `teamsView`, `statsView`, `rosterView`, `setView`) after changing their callers in `for-ScoutStats.js`, `for-SettingsPage.js`, `for-Lineup.js`, `for-PieView.js`, `for-SetPlay.js`, `for-Rotation.js`, `for-App.js`, `for-SubstitutionRules.js` and `for-CoachView.js` to `CoachView.name(cvDep(), ...)`. Still wrapped: `get`, `sc`, `cnt`, `over` (many callers) and `go`, `open_`, `setDate`, `setFmt`, `togglePM`, `toggleTimer`, `setSetView`, `listPick`, `toggleLM` (the page calls them).
>
> **Done in 1.66.12:** wrapper clean-up, group 1: removed 16 one-line wrappers nothing in the app called (`lockBtns`, `gateBtns`, `target`, `serveGate`, `homePts`, `toReport`, `toBoxes`, `compactTop`, `serveCard`, `elapsed`, `f5Card`, `pastSetView`, `sideList`, `tabsHtml`, `endPopup`, `snap`). Tests call `CoachView.name(cvDep(), ...)` instead. Still wrapped (called by the page or by other legacy code): `G`, `pnum`, `libCard`, `panelBox`, `subLog`, `subCard`, `timeLeft`, `togglePM`, `toggleTimer`, `byNum`, `get`, `sc`, `cnt`, `over`, `go`, `open_`, `setDate`, `setFmt`, `rosterView`, `reAuto`, `setSetView`, `listPick`, `setView`, `listView`, `toggleLM`, `matchView`, `teamsView`, `statsView`.
>
> **Done in 1.66.11:** CoachView slice 5 (the three list screens: `listView`, `teamsView`, `statsView`; no change in behaviour). `for-CoachView.js` keeps one-line wrappers; `cvDep()` also carries `TMB`, `attendStats`, `inTeam`, `myTeam`, `myTeams`, `pNum`, `prefSlots`, `prefsOf`, `roleOptsHtml`, `serveStats`, `statsFilter`, `tnFmt`, `tnTeamIds`, `tv`. All coach screens are now class methods. Next: the wrapper clean-up pass.
>
> **Done in 1.66.10:** CoachView slice 4b (the match tabs, part 2: `setView` and `matchView`; no change in behaviour). `for-CoachView.js` keeps one-line wrappers; `cvDep()` also carries `autoServe`, `f5Mid`, `f5s`, `fmtT`, `libSetup`, `lostTable`, `pieBox`, `serveTable`, `setBusy`, `setReady`, `setStarted`, `setWin`, `setsWon`, `sysCheck`, `tally`, `save`. Next: `listView`, `teamsView`, `statsView`, then the wrapper clean-up pass.
>
> **Done in 1.66.9:** CoachView slice 4a (the match tabs, part 1: `rosterView`, `pastSetView`, `sideList`, `listPick`, `setSetView`, `tabsHtml`, `toggleLM`; no change in behaviour). `for-CoachView.js` keeps one-line wrappers; `cvDep()` also carries `allRules`, `canRoleEdit`, `curSet`, `luHtml`, `matchBusy`, `pie`, `reopenBtn`, `resetBtn`, `ruleText`, `setPos`, `sysFit`, `sysSlots`, `tnOpts`. Next: slice 4b (`setView`, `matchView`), then `listView`, `teamsView`, `statsView`.
>
> **Done in 1.66.8:** CoachView slice 3 (the helpers `snap`, `get`, `sc`, `target`, `cnt`, `over`, `setDate`, `setFmt`, the navigation `go` and `open_`, and the end-of-set popup `endPopup`; no change in behaviour). `for-CoachView.js` keeps one-line wrappers; `cvDep()` also carries `router`, `copy` and `getRule`. Next: the match tabs (`setView`, `pastSetView`, `sideList`, `listPick`, `rosterView`, `setSetView`, `matchView`).
>
> **Done in 1.66.7:** CoachView slice 2 (`subCard`, `f5Card`, `togglePM`, `toggleTimer`, `reAuto`, `byNum`; no change in behaviour). `for-CoachView.js` keeps one-line wrappers; the one-second timer `setInterval` stays there. Next: the match tabs (`setView`, `pastSetView`, `sideList`, `listPick`, `rosterView`, `matchView`).
>
> **Done in 1.66.6:** CoachView slice 1 (the scouting cards and timer pieces `G`, `pnum`, `libCard`, `panelBox`, `subLog`, `homePts`, `lockBtns`, `serveGate`, `gateBtns`, `serveCard`, `compactTop`, `toReport`, `toBoxes`, `elapsed`, `timeLeft`; no change in behaviour). `for-CoachView.js` keeps one-line wrappers under the old names and `cvDep()`. Next: slice 2 (the substitution card and the match tabs), then the screens.
>
> **Done in 1.66.5:** ScorerView slice 7b (the match-finish actions `scRemAsk`, `scRemWho`, `scRemCancel`, `scRemConfirm`, `scMvp`, `scFinAsk`, `scFinPick`, `scFinCancel`, `scFinConfirm`, `scFinReopen`, `scFinish`; no change in behaviour). `for-ScorerView.js` keeps one-line wrappers with the old names. Next: CoachView.
>
> **Done in 1.66.4:** ScorerView slice 7a (the set actions `scPt`, `scUndo`, `scRemove*`, `scEndAsk`, `scEndCancel`, `scEndConfirm`, `scSetEndAsk`, `scSetFf*`, `scReopen`, `scNextSet`, `scSwapOk`; no change in behaviour). `for-ScorerView.js` keeps one-line wrappers with the old names. Next: slice 7b = `scRem*`, `scFin*`, `scMvp`, then CoachView.
>
> **Done in 1.66.3:** ScorerView slice 6 (`scSub`, `scTo`, `scLeave`; no change in behaviour). `for-SetPlay.js` keeps one-line wrappers under the old names; `scDep()` has 1 more key (`sc`). Next slice: the scoring actions that change the screen (`scPt`, `scUndo`, `scRemove*`, `scEnd*`, `scNextSet`, `scReopen`, `scFin*`, `scSwapOk`, `scRem*`, `scMvp`). ScorerView is not finished.
>
> **Done in 1.66.2:** ScorerView slice 5 (`libLine`, `scPn`, `openBoard`, `openSign`, `openSetView`, `signView`, `scSetView`; no change in behaviour). `for-ScorerView.js` keeps one-line wrappers under the old names; `scDep()` has 3 more keys. Next slice: `scSub`, `scTo`, `scLeave` and the other screen-changing actions of the scoreboard (`scPt`, `scUndo`, `scEnd*`, `scRem*`, `scFin*`). ScorerView is not finished.
>
> **Done in 1.66.1:** ScorerView slice 4 (the scoreboard `boardView`; no change in behaviour). `for-ScorerView.js` keeps the one-line wrapper `boardView`; `scDep()` has 12 more keys. Next slice: `libLine`, `signView`, `scSetView`, `openBoard`, `openSign`, `scPn`, then `scSub`/`scTo`/`scLeave`. ScorerView is not finished.
>
> **Changed in 1.66.0 (owner's request, a change in behaviour):** while a substitution is open on the score table scoreboard, only the requesting team's pie and the substitution panel (player list) are shown. The other team's column, the point, remove-point, substitution and timeout buttons, remark, end set, undo and the five-player card are hidden; cancel, confirm or the end of the set brings the whole board back. Code: `col` in `boardView` (still in `for-ScorerView.js`); tests `t179.js` (new), `t145.js` (two assertions updated), golden group `scorer.view.subpanel` re-recorded.
>
> **Done in 1.65.9:** ScorerView slice 3 (the four pages: the match list with the dispatch of the open step, the roster page, the toss page and the line-up page; no change in behaviour). `for-ScorerView.js` keeps one-line wrappers `scorerMatches`, `rosterViewS`, `tossView`, `lineupView`; `scDep()` has the extra keys for the views and helpers the old code still owns. Next slice: `libLine`, `signView`, `scSetView`, `boardView`, `scSub`/`scTo`/`scLeave`. ScorerView is not finished.
>
> **Done in 1.65.8:** ScorerView slice 2 (the step pages: `showStep`, `openMatch`, `goStep`, `matchRO`, `rosterRO`, `tossRO`, `lockedM`; no change in behaviour). `for-ScorerView.js` keeps one-line wrappers under the old names; `scDep()` has the extra keys for the steps. Next slice: `scorerMatches`, `rosterViewS`, `tossView`, `lineupView`. ScorerView is not finished.
>
> **Done in 1.65.7:** ScorerView slice 1 (the substitution, timeout and leave dialogs of the scoreboard; no change in behaviour). `for-ScorerView.js` keeps `scDep()` and one-line wrappers `scSubAsk`, `scSubPick`, `scSubCancel`, `scSubConfirm`, `scToAsk`, `scToCancel`, `scToConfirm`, `scLvOpen`, `scLvWho`, `scLvBack`, `scLvReason`; `scSub`, `scTo`, `scLeave` stay. Next slice: step pages. ScorerView is not finished.

> **Done in 1.65.6:** `legacy.js` split by destination class into `src/legacy/for-<Class>.js` (37 files, text of every piece unchanged, order kept inside each file; `S` now sits with `UiState`; the start-up statements sit with the data they read). `index.html` and `sw.js` list the files in a load order that keeps every piece that runs at load after the pieces it uses. No change in behaviour. Next: `ScorerView`.

> **Done in 1.65.5:** Scoresheet (the A5 sheet: header, roster table, set tables, result table, remarks, and the fitting to screen and printer; no change in behaviour). `legacy.js` keeps `sheetHtml` (builds the class with the replayed set state and the MVP text), one-line wrappers `fitNames`, `fitRight`, `fitSheet`; `openSheet` and `sheetView` stay until `ScorerView`.

> **Done in 1.65.4:** PieView (the shared pie drawing, the coach pie, the score table pie, the substitution marks; no change in behaviour). `legacy.js` keeps one-line wrappers `pie`, `spie`, `scSubMarks`; `pieBox` and `scoutPie` (the panel around the coach pie) stay until `CoachView`.

> **Done in 1.65.3:** TacticalBoard (the whole board: court, players, drawing, saving; no change in behaviour). `legacy.js` keeps `tbNums` (home numbers on court) and one-line wrappers `openTB`, `closeTB`, `tbTool`, `tbCol`, `tbUndo`, `tbClear`, `tbReset`.

> **Done in 1.65.2:** SignaturePad (showing and drawing signatures, the signature cards; no change in behaviour). `legacy.js` keeps one-line wrappers `SGW`, `SGH`, `sigSvg`, `sgBind`, `scSignName`, `sgPad`, `signPad`; the actions `sgClear`, `sgRedo`, `sgSave`, `sgStartE`, `sgCancelE`, `sgSaveE` stay until `ScorerView`.

> **Done in 1.65.1:** RuleEditor (the rule set cards and the rule set form; no change in behaviour). `legacy.js` keeps one-line wrappers `rulesHtml`, `RD0`, `editRule`, `syncRule`, `ruleForm`; `newRule`, `ruleCount`, `saveRule` and `delRule` stay until the views are classes.

> **Done in 1.65.0:** Crumbs (the step bar, step flags and edit lock), with one change of behaviour: the Scoreboard entry is now always the last step before the Scoresheet (golden master re-recorded: 8 groups, only the bar order differs). Going to steps and the read-only step pages stay in `legacy.js` until `ScorerView`. Next: the other ui classes, then CoachView and ScorerView.

Where every piece of the current code (`src/legacy/legacy.js`) would go. This is a **proposal**: edit the lists in `classify.js` (or tell me) and it is regenerated.

* 552 pieces, 238 KB in total. 481 are placed by name, 71 are screens or actions placed only by position and need a decision (marked **decide**).
* Layers, top to bottom: base, domain, infra, ui, views, app. A class only uses classes of its own layer or the layers above it.

| Class | Layer | Pieces | KB | Decide |
|---|---|---:|---:|---:|
| Pending | base | 0 | 0.0 | 0 |
| Html | base | 5 | 1.1 | 0 |
| Fmt | base | 5 | 0.6 | 0 |
| Player | domain | 19 | 4.7 | 0 |
| Team | domain | 11 | 1.5 | 0 |
| Roster | domain | 21 | 7.6 | 0 |
| RuleSet | domain | 10 | 0.6 | 0 |
| RuleBook | domain | 7 | 1.3 | 0 |
| Tournament | domain | 28 | 7.5 | 0 |
| Match | domain | 37 | 10.1 | 0 |
| SetPlay | domain | 48 | 12.3 | 0 |
| Lineup | domain | 23 | 6.1 | 0 |
| Rotation | domain | 3 | 5.8 | 0 |
| SubstitutionRules | domain | 27 | 8.2 | 0 |
| TimeoutRules | domain | 7 | 0.6 | 0 |
| Captaincy | domain | 4 | 0.9 | 0 |
| CourtSides | domain | 24 | 3.3 | 0 |
| ActionLog | domain | 7 | 4.4 | 0 |
| ScoutStats | domain | 24 | 12.9 | 0 |
| Store | infra | 47 | 2.5 | 0 |
| Backup | infra | 4 | 0.9 | 0 |
| Settings | infra | 4 | 0.5 | 0 |
| Theme | infra | 4 | 0.6 | 0 |
| Feedback | infra | 2 | 0.3 | 0 |
| Organiser | infra | 5 | 1.0 | 0 |
| PieView | ui | 5 | 3.1 | 0 |
| SignaturePad | ui | 13 | 2.6 | 0 |
| Crumbs | ui | 11 | 1.8 | 0 |
| TacticalBoard | ui | 1 | 0.3 | 0 |
| Scoresheet | ui | 6 | 0.8 | 0 |
| RuleEditor | ui | 6 | 0.3 | 0 |
| SettingsPage | ui | 5 | 1.1 | 0 |
| Screen | views | 0 | 0.0 | 0 |
| View | views | 0 | 0.0 | 0 |
| CoachView | views | 47 | 46.8 | 45 |
| ScorerView | views | 25 | 35.6 | 24 | (slice 1 done: dialogs)
| UiState | app | 0 | 0.0 | 0 |
| Router | app | 0 | 0.0 | 0 |
| App | app | 15 | 3.1 | 0 |

## By class

### Html (base, 1.1 KB)
Small helpers that build html strings: escaping, attributes, icons.

IC_L, IC_S, IC_V, esc, DOCIC


### Fmt (base, 0.6 KB)
Formats numbers, times and scores for display (same text in both views).

ordn, fmtT, todayS, hm, hms


### Player (domain, 4.7 KB)
A player: id, shirt number, name, preferred roles in order, libero flag, captain flag.

ROLES, pTm, pNum, pRole, tv, prefsOf, freezeTm, syncPrimary, prefSlots, pfChg, roleOptsHtml, savePlayer, shareIn, editPlayer, archivePlayer, delPlayer, RC, RN, canRoleEdit


### Team (domain, 1.5 KB)
A team: name, players, which one is "my team". Players can belong to several teams with a different number and role in each.

myTeam, myTeams, inTeam, tmOf, teamByName, ensureTeam, addTeam, openTeam, toggleMine, renameTeam, delTeam


### Roster (domain, 7.6 KB)
The players of one team for one match, with the libero and captain, and whether it is complete enough to start.

nrSel, nrStatus, luSet, unplace, luDel, luToggle, luGuest, luRow, luHtml, teamSigned, teamDone, rosterDone, rxNext, rxSide, openRoster, syncRx, commitTeam, rxTeam, saveRoster, teamReady, rosterReady


### RuleSet (domain, 0.6 KB)
One rule set as a value object. Every rule is a method, so no view reads rule fields directly.

getRule, ruleOf, ruleText, ruleSub, ruleMin, rulePl, ruleLib, swapRule, scSetRule, mvpRule


### RuleBook (domain, 1.3 KB)
All rule sets: built in and custom. Same book for both views.

BUILT, allRules, copy, setRule, ruleCount, saveRule, delRule


### Tournament (domain, 7.5 KB)
A group of matches with the participating teams and a default rule set.

TNK, saveTn, newTn, tnTeams, tnTeamIds, setTnTeam, matchBusy, tnFmt, tnPick, setTnFmt, addTn, tnAddMatch, renameTn, delTn, setTn, tnOpts, sttOf, sttRule, STD0, newStt, editStt, syncStt, sttRulePick, saveSttForm, delStt, sttForm, sttList, bySt


### Match (domain, 10.1 KB)
A match between two teams under a rule set: header data, roster per team, toss, sets, signatures, result.

addMatch, finish, del, tally, setsWon, HDF, HD0, SX0, newSM, editSM, syncSx, smTnPick, newSMT, sxCancel, saveSMatch, delSMatch, smForm, scSetsWon, scMatchWinner, scRemAsk, scRemWho, scRemCancel, scRemConfirm, FINREQ, mvpNeeded, mvpDone, mvpTxt, scMvp, scFinTxt, scFinWinner, scFinSets, scFinAsk, scFinPick, scFinCancel, scFinConfirm, scFinReopen, scFinish


### SetPlay (domain, 12.3 KB)
One set: line-ups, the point log, substitutions, timeouts, five-player events, remarks. State is always replayed from the logs.

rallyDone, setWin, point, autoServe, setPd, endSet, note, curSet, setReady, startSet, setStarted, clearSet, setBusy, canResetSet, resetSet, resetBtn, reopenSet, reopenBtn, bset, startSetS, scSc, scWinner, scCnt, scEKey, scEndAsk, scFfResult, scSetEndAsk, scSetFfPick, scSetFfCancel, scSetFfMatch, scSetFfConfirm, scEndCancel, scEndConfirm, scReopen, scNextSet, scQ, scSub, scRemoveAsk, scRemoveN, scRemoveCancel, scRemoveConfirm, scRemove, scTo, scLeave, scPt, scCanUndo, scSwapOk, scUndo


### Lineup (domain, 6.1 KB)
The six court positions and the roles: placing players, the team system (5-1, 6-2, 4-2), auto fill, the five-player layout.

f5s, f5Mid, setSys, setServe, pickPos, setPos, copyPrev, setFive, declF5, SYSP, slotOk, sysSlots, sysFit, autoFill, sysEval, sysCheck, f5, lineupDone, openLineup, bpPick, bpFive, bpPlace, bpClear


### Rotation (domain, 5.8 KB)
Replays the point log into positions, who serves and ghost rotations. One engine for the coach and the score table.

curLU, rotLU, scState


### SubstitutionRules (domain, 8.2 KB)
Who can replace whom: pairs, return once, substitute once, libero, injury, injured players. Already shared (subRep, subWhy, libWhy, emWhy).

subsUsed, subOpen, subPickPid, sbRole, subOut, pnp, subRep, subWhy, libWhy, emWhy, subState, roleIn, injured, emCheck, subCheck, libCheck, subIn, libsOf, alOf, setAL, libSwap, pushSub, autoLib, libOut, libSetup, scSubMax, scSubOpts


### TimeoutRules (domain, 0.6 KB)
Timeouts: the limit comes from the rule set, both views count what a team used in the set.

toLimit, toUsed, toLeft, ruleTO, callTO, scToMax, scToLeft


### Captaincy (domain, 0.9 KB)
The game captain: the team captain whenever on court, otherwise the declared one; who must be declared after a substitution or a player who cannot continue.

rcapOf, capNum, scCapNeed, bpCap


### CourtSides (domain, 3.3 KB)
Toss, first serve, court sides per set, the deciding set toss and the change of courts at 8 points.

SIDE, oppT, oppS, tossRes, tossText, tossLine, openToss, tsLk, tsWin, tsPick, tsOther, tsBack, tsClear, tsSave, isTB, tbSwapAt, tbSwapped, tbTossOk, tbLocked, sideOfT, sideNow, serveOfT, tcol, sideInfo


### ActionLog (domain, 4.4 KB)
Append-only log kept with the match: what happened, when, at which score.

scLog, scLogTxt, scLogText, openLog, logView, lgCopy, lgDownload


### ScoutStats (domain, 12.9 KB)
Scouting: serve and skill grades, lost points, per player statistics with filters.

T, TH, TA, SCDEF, SC, SKN, SKXDEF, SKX, setSkx, saveSkx, gScale, saveScale, resetScale, serve, undo, serveTable, advGrade, actRow, actCount, lostTable, serveStats, statsFilter, fOk, attendStats


### Store (infra, 2.5 KB)
The only place that touches localStorage: load and save JSON by key, one key per kind of data.

K, PK, TK, THK, saveP, saveT, save, SK, SKXK, GRK, RK, saveR, TBK, TBC, tbSave, MDK, ADVK, DMK, LYK, FXK, APPK, SCK, saveSM, STK, saveStt, ORGK, orgSave

20 start-up statement(s) (loading saved data, event listeners).


### Backup (infra, 4.0 KB)
Export, import and transfer of all data between devices.

exportData, applyBackup, pickImport, importFile


### Settings (infra, 1.7 KB)
The user settings of both views: theme, layout, default scout level, feedback, organiser, and which groups each view shows.

setMode, setDefMode, applyLayout, setLayout

3 start-up statement(s) (loading saved data, event listeners).


### Theme (infra, 0.6 KB)
Auto, light and dark theme.

themeMode, applyTheme, setTheme, SET_THEMES


### Feedback (infra, 1.6 KB)
Flash and sound feedback on taps.

setFx, applyFx

2 start-up statement(s) (loading saved data, event listeners).


### Organiser (infra, 1.6 KB)
Organiser name or logo shown on the scoresheet.

orgLogoOk, orgSetName, orgClearLogo, orgPickLogo, orgBody


### PieView (ui, 8.7 KB)
The line-up pie: geometry, slice, number, lock, replaced numbers. Already shared (pieGeom, pieSlice, pieCorner, pieSvg) with two adapters (coach, score table).

pieBox, ANG, RL, scoutPie, lockIcon, PIE_R, PIE_C, PIE_F, pieGeom, pieCorner, pieSlice, pieSvg, pie, spie, scSubMarks


### SignaturePad (ui, 4.9 KB)
Drawing a signature and keeping it as a vector path.

SGW, SGH, sigSvg, sgPad, sgBind, sgClear, sgRedo, sgSave, scSignName, sgStartE, sgCancelE, sgSaveE, signPad


### Crumbs (ui, 5.1 KB)
The steps at the top of a match (Match, Roster, Toss, Line-up, Scoreboard, sets, Signatures).

STEPS, boardStarted, stepsDone, editLocked, crumbs, showStep, goStep, stepHead, stepSoon, roLine, roNote, matchRO, rosterRO, tossRO, lockedM, startedTxt, fitCrumbs


### TacticalBoard (ui, 6.8 KB)
The white court tactical board with drawing tools.

TB, tbEl, tbDark, tbIc, tbHome, tbDefault, tbLoad, tbKey, openTB, closeTB, tbInk, tbTok, tbDraw, tbBind, tbTool, tbCol, tbUndo, tbClear, tbReset


### Scoresheet (ui, 12.5 KB)
The A5 landscape scoresheet built from the match data.

sheetHtml, openSheet, sheetView, fitPt, fitNames, fitRight, fitSheet


### RuleEditor (ui, 6.3 KB)
The form to create and edit a rule set; same form in both views.

rulesHtml, RD0, newRule, editRule, syncRule, ruleForm


### SettingsPage (ui, 6.5 KB)
Builds the Settings page from the groups the current view shows.

lvlHead, settingsParts, settingsPage, settingsView, scorerSettings


### CoachView (views, 46.8 KB)
The coach view: teams, matches, scouting, statistics. Uses the same domain classes as the score table.

**decide** (screens and actions placed by position, still in `for-CoachView.js` since 1.66.6): S

2 start-up statement(s) (loading saved data, event listeners).


### ScorerView (views, 35.6 KB)
The score table view: matches, tournaments, rules, settings, scoreboard and scoresheet.

**decide** (screens and actions placed by position): rosterViewS, scorerMatches, tossView, openMatch, libLine, openBoard, lineupView, openSign, signView, openSetView, scSetView, scPn, scSubAsk, scSubPick, scSubCancel, scSubConfirm, scToAsk, scToCancel, scToConfirm, scLvOpen, scLvWho, scLvBack, scLvReason, boardView

1 start-up statement(s) (loading saved data, event listeners).


### App (app, 3.1 KB)
The only entry point: index.html calls App.start().

VER, renderCoach, appMode, NAV_COACH, NAV_SCORER, setApp, changeView, goS, pickView, renderScorer, render

4 start-up statement(s) (loading saved data, event listeners).

