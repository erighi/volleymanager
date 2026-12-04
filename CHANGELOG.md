# Changelog

Follows [Semantic Versioning](https://semver.org). Newest first.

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
