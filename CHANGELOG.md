# Changelog

Follows [Semantic Versioning](https://semver.org). Newest first.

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
