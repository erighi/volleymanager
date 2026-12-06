/* legacy pieces for TournamentBook (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const TNB=new TournamentBook(()=>S.tn,{ruleField:'fmt',rules:BOOK,idPrefix:'t',teamIds:()=>S.t.map(x=>x.id)});
const STB=new TournamentBook(()=>S.stt,{ruleField:'rule',rules:BOOK,idPrefix:'u'});
if(!Array.isArray(S.tn))S.tn=[];
