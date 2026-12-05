# Changelog

Follows [Semantic Versioning](https://semver.org). Newest first.

## 0.27.0

- Aces: only the serving team can score one. In the coach view the Ace button (ours) and "Their ace" are enabled only for whichever team is serving, and our Ace no longer asks who did it: it is credited to the serving player. The match rules enforce this too (only the serving team, only the serving player). A stored point with an ace that breaks this keeps its point and loses only the ace detail.

## 0.26.1

- Toss: the dropdown menus are now button groups (who won, what they choose, what the other team chooses). The other team's choice is still preselected so the home team starts on the left, and the outcome line updates as you tap.

## 0.26.0

- Coach home: a "Manage" menu with four tiles, Players, Teams, Matches and Tournaments, each showing how many there are. Players and Teams open their managers (replacing the small text links); Matches and Tournaments jump to their lists, where you can open, scout or delete them.

## 0.25.3

- Court: the captain's number is circled (this replaces the "C" mark; the libero keeps "L"), and the serving player's slot is filled and outlined in the amber of the "S" badge.

## 0.25.2

- Fix: a match saved by an earlier version could stop the home screens (and the match itself) from opening when it broke a rule added later, such as the substitution pairing rules. Stored events are now replayed leniently: one that no longer passes is skipped (and kept in `state.skipped`) instead of breaking the match. New events are still checked strictly.
- If a screen ever fails to open, the app now shows what went wrong with a "Back to the start" button, instead of silently staying on the previous screen.

## 0.25.1

- A set now records the moment of its last point as its end time (the match already recorded the first whistle as the start). The set recap shows "start – end · minutes", and every log row shows its clock time next to the set number.

## 0.25.0

- Set recap: when a set finishes, a popup shows who won it, the score, how long it took, each team's longest run, biggest lead, timeouts used and substitutions, and how many times the lead changed. Scorer and coach both get it. A "Set n recap" button between sets and after the match reopens the latest one.

## 0.24.1

- A padlock now shows in the bottom-right corner of a player who is locked out of substitutions for the set, on the court and in the scorer's "who comes off?" picker.

## 0.24.0

- Once a pair has swapped and swapped back in a set, both players are done with substitutions for the rest of that set: neither can be substituted again and neither can replace anyone else. Locked players are disabled in the "who comes off?" picker, the coach's player sheet explains why, planned substitutions involving them are dropped, and the rule is enforced in the match rules. The lock ends with the set.

## 0.23.0

- Substitution pairing, for scorer and coach: a substitute can only be replaced by the player they swapped with, and a player who went out can only return for the player who replaced them. The substitution dialogs list only the allowed players, and the rule is enforced in the match rules too. Once the pair has swapped back, both are free again.

## 0.22.1

- Court: an on-court player who has a planned substitution waiting is shaded a deeper tint of their team colour. The shade goes when the substitution is made or cancelled.

## 0.22.0

- Court: when a substitute is on court, the number of the player they replaced shows in the bottom-right corner of their slot (hover for "Replaced #n"). If the substitute is replaced in turn it still shows the original starter, and when the starter returns the marker goes away. The libero and captain marks moved to the bottom-left. Applies to both scorer and coach courts.

## 0.21.0

- Coach: how points are won and lost by the scouted team is back. Under the "Rally" buttons: for points we win, Attack, Ace, Block (each asks which of our players, or skip) and Their error; for points we lose, Their attack, Their ace, Their block and Our error (asks who made it). The plain Rally buttons still record a point with no reason.
- The Scouting tab opens with a Points card: how we won and lost points by type, and per player attacks, aces, blocks and errors. The log says how each point was won.
- Only the coach does this. The scorer still records a point as just the team that scored.

## 0.20.0

- Coach: scouting your own team only, for now. The opponent's rotation line, their scouting table, their rotation planner and planned subs, the "Scouting for" switch and notes about opposing players are hidden. What stays for the opponent is the score tally (their rally button and timeouts), because the score and rotations depend on it. `CoachView.scoutedSides()` is the one place that will later offer scouting both teams or the opponent.

## 0.19.2

- Set by set scores under the scoreboard are now a small table: one row per finished set and one column per team under its own name, the set winner in bold. It replaces the bare coloured scores.

## 0.19.1

- New match (scorer and coach): no more default "Home" and "Away" team names. Both teams must be named, and each team's heading in the form shows its own name as soon as you type it, so scores and logs always read with real team names.

## 0.19.0

- Scorer roster: each player has only a shirt number, a name, a libero tick and a captain choice (one captain per team, who cannot be the libero; at most two liberos). The new-match form uses a row per player instead of typed text; the first player starts as captain.
- L (libero) and C (captain) are marked on the court slots, in the lineup choices and when choosing who goes off or on in a substitution. The coach rule that a libero cannot be captain now applies too.

## 0.18.0

- Coach rosters carry positions and a captain. Every player of a team has a position (S setter, O opposite, H outside hitter, M middle blocker, L libero; at most 2 liberos) and one player is appointed captain. This applies to the team form and to your team in a new match. The new-match form now uses the same roster editor as the team form (pick a saved team to load its positions and captain, edit for this match only, or create a new team).
- Position and captain show in the Teams list, on each player in Players, and in the player sheet. They are saved with the match roster and copied from the saved team. Teams saved before this need positions and a captain the next time you save them.

## 0.17.1

- Scorer, Court tab: the two courts now sit side by side, left court on the left, and swap when the teams change sides, so each court is under its own team's score and +1 button.

## 0.17.0

- Coach, new match: with no user profiles yet, any coach can use any team in the coach's library. Your team is either an existing team (picked from your teams, never changed) or a new one ("＋ Create a new team"): a new team is saved to your teams, its players join the player library, and the match gets a copy. Creating a team whose name already exists is refused with a pointer to the existing one.

## 0.16.0

- Coach, new match: the coach manages only their own team's roster. A "Your team is" choice (home or away) decides which side gets the team picker and roster; the opponent is just a name, with shirt numbers 1-12 to scout by. The side you choose is remembered as "us". The scorer still enters both rosters.

## 0.15.0

- The running version is shown at the bottom of every screen ("Volley Keeper v0.15.0").
- Coach: a player library, independent of teams (`vk.players`, new Players screen, linked from the coach home and the Teams screen). A team now picks its players from the library and gives each a shirt number for that team, so one player can play for several teams. Renaming a player updates every team; deleting one removes them from every roster. New people can be created from the team form. Match and tournament rosters are still copies, keeping the same player ids.
- Teams saved by earlier versions are moved into the library automatically on first load.

## 0.14.0

- Only the coach keeps track of players. The scorer's record is now just the match: a point is only a side, and the unused point-type and credited-player code (and per-player stats) is removed from the match model. The scorer works from the match roster only; the team library and player scouting stay with the coach. Older records still open (the extra fields on old point events are ignored).

## 0.13.0

- Breadcrumbs in the match view (scorer and coach), pinned under the header. The trail fills in as the match advances: Toss › Lineup › Whistle › Set 1 › Lineup › Whistle › Set 2 … (a new Toss before the deciding set) › End. It replaces the Phases card.
- Spectator role on the role picker as a placeholder ("Coming soon"). It has no records of its own yet.

## 0.12.0

- Coach: an interactive board instead of the live display. A one-line status (set, score, sets, server, target, clock), your own court with tappable players, and the opponent as a compact rotation line you can scout from. The full live scoreboard and both watch-only courts are kept for spectators (a spectator view comes with live sync).

## 0.11.1

- Match and set start at the referee's first whistle: a new step after the lineup (toss, lineup, whistle, set). The match clock starts at the first whistle and each set records its start time.

## 0.11.0

- Scorer: one button per team adds a point. The scorer no longer picks a player or how the point was won, and the Stats tab is gone from the scorer view.

## 0.10.0

- Version number in the app (role picker, Settings → About) and an update check:
  newer version waits for the user's go-ahead, offline-safe, with a warning when saved data comes from a newer version.
- Match phases: toss, lineup, set 1, lineup, set 2 ... (new toss before the deciding set), end.
- Toss decides first serve and court side; teams swap sides every set and at 8 points in the deciding set (scorer view).
- Match details: date, venue, referee, referee team.
- Team library for the coach; match rosters are snapshots that can differ from saved teams.
- Tournaments with a team list, chosen or round-robin matches, a ruleset and a venue.
- Separate scorer and coach records over shared match info; coach scouting and set management.
- Settings: theme, view type and custom rulesets (FIVB official, Open match, SADVA and HVA templates).
