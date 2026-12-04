# Changelog

Follows [Semantic Versioning](https://semver.org). Newest first.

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
