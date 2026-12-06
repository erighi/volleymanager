/* legacy pieces for Fmt (base), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const ordn=i=>Fmt.ordinal(i);
const fmtT=ms=>Fmt.minutes(ms);
const todayS=()=>Fmt.today();
/* ===== Scoreboard ===== */
const hm=ms=>Fmt.clock(ms);
/* ===== Action log: separate from the scoresheet, append-only, kept with the match ===== */
const hms=ms=>Fmt.clockSeconds(ms);
