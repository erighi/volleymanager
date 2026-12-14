# Changelog

Follows [Semantic Versioning](https://semver.org). Newest first.

## 0.130.0

- Log: each card entry (warning, penalty, expulsion, disqualification) shows its drawn card icon before the text, the same icons as on the Remarks buttons. Other log lines are unchanged, and the scoresheet is untouched.

## 0.129.0

- Remarks: the four card buttons show the cards drawn next to their names: a yellow card (warning), a red card (penalty), a red and a yellow card held together (expulsion) and a red and a yellow card apart (disqualification). The "Record ..." button shows the chosen card too. The icons are drawn, not emoji, so they look the same on every phone.

## 0.128.0

- Sign-in links work: when the link in a Supabase email lands on the app (tokens in the address, `?code=` or `?token_hash=`), the app finishes the sign-in, clears the address so the router never sees it, and says "Signed in", or says why not (expired link, project URL and key not entered yet). The code request now tells Supabase to come back to the app, and the README explains the 404 (Site URL and Redirect URLs must be the exact address of the app, folder included).

## 0.127.0

- Spectator board: only what a spectator needs. The pies show shirt numbers only (never player names, whatever the names setting says), under each court the timeouts and substitutions used this set, and the Sets tab shows the score of every set played with its timeouts and substitutions. The Events and Log tabs are gone from the spectator's board, and tapping a phase shows numbers, not names. The scorer reading a finished match of theirs from the server keeps the full view.
- Sharing: the public part of a match published for spectators no longer contains player names (numbers and positions only); team names stay.

## 0.126.0

- Timeout confirmation: the number of timeouts left after this one is now large (for example "1 of 2") under a small label, instead of one small line.

## 0.125.0

- Court pie: the number of a replaced player and the padlock now sit at the same place relative to the shirt number in every slice, so they do not jump to another corner when the team rotates: the replaced number at the bottom right, the padlock at the bottom left (before, the replaced number moved to a different end of the slice depending on the position, and the padlock was tied to the label box). Both stay inside every slice.

## 0.124.0

- Live sync: a note under "Email me a code" says what to do when the email only has a link (the Magic link template needs the code), and the README explains the 404 from that link and how to fix the Supabase email templates.

## 0.123.0

- The set page opened from the trail no longer lists the log ("What happened"): it shows the score, who won, the time, the longest run, timeouts and substitutions. The full log is still on the Log tab of the match.

## 0.122.0

- Everything before a set's first whistle can be changed, in any order, for the first set and for later ones. Before the whistle the card shows **Change toss** and **Change lineup**; the Toss and Lineup steps in the trail also offer a Change button. The dialogs open on what was recorded (who won, who serves, which court; the six players and the captains), and saving replaces it. A changed toss keeps the confirmed lineup. The log shows "Toss changed". After the whistle it is final, as before. The roster can still be edited until the match starts; a player in a confirmed lineup is changed in the lineup first.

## 0.121.0

- Substitution screen: the list of players who can come on now sits right next to the pie. Before, the pie was centred in a stretching area and the list was pushed to the far edge of the dialog; the pie and the list are now one group, centred together, and the list lines up with the middle of the pie.

## 0.120.0

- Scoresheet, tie-break set: the third team box has a small box next to the S/R marks for that team's own score when the teams changed sides (at 8-6 for it: 8; at 3-8: 3). It is empty until the change of sides has happened. The score at that moment is now kept in the set's record.

## 0.119.0

- Scoresheet: the sets that have not started no longer show team names. The empty boxes stay as they are (lineup grid, service, timeouts, substitutions) and the names appear when the set starts, in the order the teams are on court that set.

## 0.118.0

- Player names are no longer shown on the court pie or in the lineup and substitution pies: the shirt number is what is read during play. They can be brought back in Settings > Appearance > Player names on the court (Numbers only / Numbers and names). Bench lists and logs still show names.

## 0.117.0

- Court pie: the number of a replaced (substituted) player now sits at the bottom corner of its slice, near the rim, and is larger, instead of squeezed under the shirt number. For the front right slice (2) that is the lower right corner; each slice uses its lower end, so it never lands on the shirt number, the name or the lock marker.

## 0.116.0

- Lineup: the next empty position is selected for you. An empty pie opens with position 1 selected, and each bench player you tap goes there and moves on to position 2, 3 and so on, so a lineup is six taps. Clear lineup starts again at position 1. Tapping a position yourself still works, to place a player somewhere else or swap two.

## 0.115.0

- A scorer can still look at a match that was removed from the device. The Online tab lists them under "Finished, kept by the organizer"; View reads the match live from the server into memory only and opens it read-only. Nothing is written to the device, and reloading the app discards it. Removed matches are remembered by id only, so the next sync no longer brings them back (before this, a refresh would have copied an organizer's match onto the device again, where it would never have been removed).

## 0.114.0

- A scorer does not keep the organizer's data. A match an organizer assigned to you stays on your device while it is played (offline included); once it has ended, every event has been uploaded and an hour has passed, it is removed from the device (info, record, sync state). Until then the Online tab offers "Remove from this device" as soon as everything is uploaded. Nothing is removed while events are unsent or refused, while the match is open, or for matches you published or keep locally. Assigned matches and tournaments are left out of every export and backup for a scorer. A coach's or scout's own data is not affected.

## 0.113.0

- Online sharing is scorer-only for now. A coach's scouting data is never uploaded and stays on their device: the coach match screen no longer shows sync status, and the server function that would store coach data is switched off (the table stays for later). Coaches still read the official record live and can use their own library team for an assigned match.

## 0.112.0

- Rosters: no more filler players. A new match roster starts empty (add each player with + Add player; the numbers count up from 1, tick L for a libero, pick the captain), so six players means six rows. Tournament teams without a library team and court-plan matches also start empty and are filled in before the match. The toss is refused until both teams have at least 6 players besides the liberos. (The coach's opponent keeps a hidden numbered squad: the coach only scouts their own team and the scoring engine needs six.)

## 0.111.0

- Lineup: the pie is empty at the first set, so every player is placed on purpose (Confirm stays disabled until all six slices are filled; Suggest lineup still fills it). Later sets start from the previous set's lineup, with a **Clear lineup** button on each team to empty it. When a player has left the match (5 player rule) the ghost stays in position 6.

## 0.110.0

- Live sync through Supabase (optional; the app still works fully offline). Settings has a new "Live sync" section: project URL, public anon key, sign in with an emailed code (invited users only), "Sync now".
- Scorer: events go to the official log on the server in order, in the background. Offline they wait on the device; the match screen shows "n events not sent yet", or why the server refused them. Share live link makes a spectator link and QR code.
- Coach: reads the official log live and keeps its own scouting log on the server (own team only).
- Spectator: opening a link (#/watch/<token>) joins the match with no account; only public events are delivered, live.
- Scorer takeover: an admin reassigns the match; the new device opens it, replays the log and continues; the old device is told it is no longer the scorer and keeps its unsent events.
- Schedule (tournaments, planned matches) can sync through the server as well as Drive. A coach only receives it.
- Home screens (scorer, coach, spectator) have two tabs: **On this device** and **Online**. Local matches and tournaments stay as they are and are never sent anywhere. The Online tab holds what an organizer shared with you, what you published and what you watch by link, each labelled; it has a Refresh button and, when not signed in, a pointer to Settings.
- Publishing is explicit: "Publish online" on a local match (not yet started) or tournament, with a confirmation that names and numbers are stored on the server. Only published items are sent by the online schedule sync; if publishing fails the item stays local.
- The Online tab keeps things apart: **Personal**, one group per **Club**, **Assigned to you** and **Watching**. Where a published item belongs (personal or the club registered on the organizer account) is chosen when publishing and cannot change afterwards; the server checks the club is yours.
- Coach teams: a coach assigned to a team in an online match can use the team of the same name from their own library (same players, same stats), add it from the match's players if they have none, or copy a request asking the organizer to correct the name. Names are compared without case, accents or spacing. The link is kept in the coach's own record, so the shared match info is untouched; it can only be set before the coach records anything.
- supabase-js 2.119.0 is vendored (vendor/) and cached by the service worker. Database migration in supabase/migrations/0001_init.sql.

## 0.109.0

- Spectator: new Events tab listing timeouts, substitutions, cards and remarks, newest first, each with the set, the score and the time, for example "Set 1 · 15–15 · Yellow card for Team A player #4". Private coach notes are not shown.
- Spectator: new Sets tab, a recap of every finished set: score, winner, length, timeouts, substitutions, longest run, lead changes and what happened in that set.

## 0.108.2

- Breadcrumbs are larger (normal text size) and the › separators are bigger and bold.

## 0.108.1

- The back arrow in the top left of every screen is larger (3 rem tap target, bigger bold arrow) and has a background and border, so it is easy to see and hit.

## 0.108.0

- Coach: new Board tab, a whiteboard with a volleyball court. Tools: pen, arrow, our and their numbered player tokens, text, move (drag tokens and text), erase; four colours; undo, redo, clear. "Our lineup" places our six players at their positions, "Their six" the opponent. "Save image" downloads a PNG to show the team. The board is kept on the device with the match.
- Player ratings from the court (receive, set, attack, block) are available only at the Full scouting level; Basic and Serve flow keep the player sheet to substitutions and plans.

## 0.107.0

- Coach: three scouting levels, chosen in a "Scouting" list on the coach screen (kept on the device). Basic: only how each point was won or lost. Serve flow: when we serve, the point buttons are greyed out and only the five serve buttons work; once the serve is recorded they disappear and the point buttons come back. Full: serve flow plus receive, set, attack and block ratings from the court (greyed out while a serve waits).
- Our team's Ace is kept alongside Attack, Block and Their error; the opponent's buttons are unchanged.

## 0.106.0

- Coach: "Set" is now a fifth scouted skill (serve, receive, set, attack, block) with the same five levels. It appears in the player dialog, scouting table and set review. Older records are unaffected.

## 0.105.0

- Coach: every scouted action (serve, receive, attack, block) is rated on five levels instead of four grades: `--` Failure (a point for the opponent), `-` too easy a ball (for example an easy serve to the libero), `0` neutral, `+` a ball difficult for the opponent to play, `++` perfect (our point, or a perfect pass or set). Collection works as before: tap a player, then the skill and its level. The dialog lists what each level means.
- Averages in the scouting tables and set reviews are on the new scale (-2 to +2, shown with a sign). Marks saved with the old grades (0 Error, 1 Poor, 2 Good, 3 Perfect) still load and count as -2, -1, +1 and +2.

## 0.104.0

- Cards in the Remarks dialog follow the official sanctions: Yellow card = Warning (no sanction, no point lost); Red card = Penalty (point and serve to the opponent); Red and yellow cards together = Expulsion (out for the rest of the set); Red and yellow cards apart = Disqualification (out for the rest of the match) (new).
- The remark states the term, whether it is a sanction and the effect, with time, set, score, who and why. It is an annotation only: the score, the serve and the lineup are not changed. The form explains each card when chosen.

## 0.103.1

- 5 player rule: when a player leaves in the middle of a set, the players shuffle one position clockwise (the way a team rotates) to leave position 6 for the ghost, not anti-clockwise as in 0.103.0.

## 0.103.0

- 5 player rule (an option of custom rules, e.g. for SADVA): a team that is a player short plays on with five. A ghost takes position 6 (3 players in front, 2 at the back), rotates like a player, and when it reaches position 1 the team loses the serve and no point goes to the other team (the other team rotates and serves).
- Lineup: "Play with five players" per team (when the rules allow it): the ghost starts in position 6. A team with a player who left starts the next sets with five.
- During a set: "5 players" (scorer and coach) records the player who leaves for good (with a reason). The ghost takes position 6 and the players shuffle one position to make room (clockwise, see 0.103.1); a preview shows the result, and a new captain is appointed if the captain on court leaves. The leaver cannot return or be substituted back; an automatic remark records time, score and reason.
- Pie and lineup show a hatched "Ghost" slot that cannot be tapped; the scoresheet shows the ghost in its lineup box and leaves its serve turn without a box.
- Ruleset form: the 5 player rule switch now has its behaviour described.

## 0.102.0

- Scorer: the score box no longer lists the finished sets, so the courts and buttons stay on one screen. Set scores remain in the Log, the set and match recaps and the scoresheet. Coach and spectator views unchanged.

## 0.101.0

- Court QR codes work for coaches too. The code now opens a page that asks "Scorer" or "Coach", then the court's match list for that role (coach: "Scout" starts or opens the match for scouting). The QR link is `#/court/<data>`; older `#/scorer/court/<data>` links still work.

## 0.100.0

- File integrity (`js/core/Integrity.js`): every exported backup and every Drive schedule file carries a SHA-256 checksum of its content, so edits made outside the app are noticed.
- Optional passphrase (Settings, File protection): files are also signed with HMAC-SHA-256 (key from the passphrase, PBKDF2). Once a passphrase is set, the device refuses files that are edited, unsigned (a fixed-up checksum is not enough) or signed with another passphrase. The passphrase stays on the device; it is never in a file or in the code.
- Without a passphrase, an edited or older file can still be imported after a warning ("Import anyway"). Schedule sync skips files that fail the check and says how many; a tampered or unsigned file is replaced by a device holding the real plan, but a file signed with another passphrase is never overwritten.

## 0.99.0

- Google Drive as the shared schedule: "Sync schedule with Drive" (Settings) pulls then pushes tournaments (teams, fixtures, dates, courts) and matches not yet started, one small file each in the Drive folder, so every device sees the same plan.
- The later change wins, item by item (`updatedAt` on tournaments and match info). A device keeps the matches it started for fixtures; started matches are never overwritten. Scores and events are not synced (use the backup). Deleting is not synced.
- `ScheduleSync` model; `GoogleDrive.update()`.

## 0.98.0

- `GoogleDrive` class (`js/core/GoogleDrive.js`): sign in with Google Identity Services, find or create one dedicated folder, upload, list and read JSON files. Uses the `drive.file` scope, so the app only sees what it created. The token stays in memory; the client id and folder are remembered (`vk.drive`). Network and sign-in are injected, so it is unit tested offline.
- Settings, Backup and recovery: Google client id and folder name, "Back up to Drive" and "Restore from Drive" (pick a file, then the usual import summary).

## 0.97.0

- Backup and recovery (Settings, scorer and coach): export a role's data as a JSON file, export a single match, and import a file back in.
- Scorer file: official match records plus the shared match info, tournaments and rulesets. Coach file: scouting records, tournaments, rulesets and the player and team libraries. A file only imports into the role that made it.
- Only events are stored; importing replays them, so scores and stats are rebuilt. Files are checked first (format, version, every match replayed) and refused whole if damaged. Importing merges: matches with the same id are replaced, nothing else is removed.

## 0.96.0

- Tournament matches have a Court ("Edit date and court"); the court is copied to the match details when it starts.
- "Court QR codes" on the tournament page: one printable page per court with a QR code, the court number and its matches.
- Scanning a court's QR code opens "Court N" on the scorer's phone: the list of that court's matches with a Start button each (Score once started). The list travels inside the link, so no server is needed; teams start with a numbered default roster that the scorer edits at the toss.
- Built-in offline QR code generator (`js/core/QrCode.js`).

## 0.95.0

- Scorer: the Timeout buttons moved into the scoreboard, small, under each team's timeout counter, away from the +1 buttons (no more accidental timeouts on small screens). The confirmation popup is unchanged. Coach view unchanged.

## 0.94.0

- Scorer: asking for a timeout now opens a recap popup first: who asked and how many timeouts that team has left after this one ("Timeouts left after this one: 1 of 2"). The timeout is recorded, and the 30 second countdown starts, only when the scorer taps "Confirm timeout"; "Cancel" records nothing. The coach's Timeout button is unchanged.

## 0.93.0

- Remarks: ready-made remarks for a yellow card, a red card, or a yellow and red card. In the Remarks dialog pick the card, the team, a player or the coach, and the reason; the time, the set and the score are added by themselves: "Red card: South #4 (player). Insulting the referee. At 14:05, set 1, score North 5–3 South." It is kept like any remark: in the set and match recaps and in the REMARKS box of the scoresheet. Same for the scorer and the coach.

## 0.92.0

- When a set (or the match, with "End the match too") ends early, a remark is added by itself, with the time, the score and the reason: "Ended early at 14:05, score North 5–3 South (Forfeit: Left the court). Set awarded to North." It shows in that set's recap, in the match recap and in the REMARKS box of the scoresheet (with its set number), like any other remark. When the match ends too, the remark says who won it.

## 0.91.0

- Substitutions: the popup that opens when a sub is requested now shows the team's pie, with the player going off highlighted, and the players who can come on as a vertical column beside it, instead of a horizontal grid of buttons under the title. Same for the scorer and the coach.

## 0.90.0

- Scorer: the signatures after the match (both captains, the 1st and 2nd referee, the scorer) are now in the end-of-match recap popup, not on the match page. Confirming the end of the match keeps the popup open and turns it into the signing step; each saved signature shows the scoresheet box it went into, and the popup shows how many have signed. The "Match recap" button reopens it for anyone who has not signed yet. The coach's recap has no signatures: the scorer's report is the official one, the coach's side is for team stats. Roster signatures stay where they were (before the match).

## 0.89.0

- Scorer: the rosters can be changed until the match starts. Before the first whistle the match page has a "Team rosters" section with a button per team; it opens the same roster dialog, saves the change into the match and asks for a new signature when the roster changed (an unchanged roster keeps its signature). Once the first set starts the section is gone and rosters can no longer be changed (the rules refuse it too). A lineup that is already confirmed keeps working: its players stay and the captain cannot change until the lineup is undone.

## 0.88.0

- Scorer, new match: the two roster tables are replaced by one button per team ("Home team roster · 12 players + 0 liberos", with a Signed / Not signed tag). The coach taps their own team's button and the roster opens in a dialog; **Save roster** checks it and brings up the signature box, so the coach or captain signs what they handed in. The signature goes onto the scoresheet under that team's roster as soon as the match starts. "Sign later" skips it (the match page then asks for it), and saving a changed roster asks for a new signature.

## 0.87.0

- Dark mode: signatures are drawn in black ink, which vanished on the dark scoresheet. Each saved signature now sits on a white patch (on the scoresheet and in the "Signature saved" popup), so it reads in light and dark mode. Printing is unchanged.

## 0.86.0

- Scorer and coach: a "Remarks" button next to "Remove points" and "End set early". A remark (a delay, a ball change, a protest...) is kept with the set it was made in and with the record of whoever wrote it.
- Remarks show in the end-of-set recap and in the end-of-match recap, where more can be added. The coach now gets the match recap too when the match ends (and a "Match recap" button), with the coach's remarks in it.
- Scorer: the remarks fill the REMARKS box of the scoresheet, each one with its set. The recap's old "Notes" box is now "Remarks".

## 0.85.0

- Signatures: saving one (a roster signature, or a captain, referee or scorer signature after the match) pops up the scoresheet's rosters and signatures column with the box it went into outlined and pulsing, and a line saying which box it is. Close it with Done.
- A signature that is saved no longer stays on the toss page (or the match page): only the signatures still missing are shown, and the whole section goes when nothing is left to sign. The signatures live on the scoresheet.

## 0.84.0

- New tournament: the app no longer generates a round robin (rounds of matches). The list of matches starts empty and the organiser adds each match, choosing who plays whom. A tournament needs at least one match. The "Round robin / Choose matches" switch and "Reset to round robin" are gone. Tournaments created earlier keep their rounds.

## 0.83.0

- Dark mode: the toss (and every other segmented choice, such as the settings) was hard to read, because the chosen option was darker than the ones not chosen and the labels were grey. The chosen option is now filled with the accent colour, the others have a clear outline and normal text. Light mode gets the same, clearer look.

## 0.82.0

- Scorer: once the match is over, a "Signatures after match" section appears with a signature box for each captain, the 1st and 2nd referee and the scorer. Each signature (finger, pen or mouse, with Clear, Save and Sign again) is saved with the scorer's record, shows in the log, and is printed in the matching box of the "SIGNATURES AFTER MATCH" table under the rosters. The roster signatures stay below it.

## 0.81.0

- Scorer: a "Roster signatures" section with a signature box for each team. The coach or captain who hands in the roster signs it with a finger, pen or mouse (Clear / Save signature) and can sign again later. The signature is saved with the scorer's record of the match, shows in the log ("roster signed"), and is printed on the scoresheet in the "Captain or coach signature" box under that team's roster. Before the match it sits under the toss and lineup steps; during the match it stays below the buttons.

## 0.80.0

- Scorer: once the match is under way, the two courts (the rotation pies) sit right under the scoreboard, and the Match details box is gone. The details are still editable from a "Match details" button next to "Remove points" and "End set early". The Court tab is gone too; the Log is the only tab left. The coach screen is unchanged.

## 0.79.0

- Tournaments: every fixture shows its date and time with an "Edit date" button (scorer and coach). You can plan it before the match starts, and the match starts with that date and time (it used to take the moment you pressed Start). After the match has started, editing the date changes the match's details too, so the scoresheet follows.

## 0.78.0

- Scorer: recording a timeout opens a 30 second countdown panel in the team's colour. It is pinned to the bottom of the screen, above everything else, so the scoreboard and the scoring buttons stay visible. It flashes for the last 5 seconds, shows "Time" at zero and closes by itself a few seconds later; "Close" dismisses it earlier. Scorer view only for now.

## 0.77.0

- Scoreboard: when a point puts a team one point from winning the set, its score flashes slowly for 2 seconds. It follows the set rules (target, win by, cap) and only flashes for the team that just scored.

## 0.76.0

- Scoresheet: when a set is won on the court, the winning point is written in the serve box of the player who was serving, so the last turn of service ends with the final score instead of an open dot.

## 0.75.0

- Scorer and coach: a "Remove points" button while a set is live. Pick the team, how many points to take off, and why (rotation fault, or another reason with a note). Only that team's score goes down; the other team keeps its points, and the rotation and serve stay as they are. It is an event in the log, so nothing is undone, and undo takes it back. The scoresheet's POINTS table follows the new score.

## 0.74.0

- Scoresheet print: printers drop backgrounds and pale greys, so the sheet now prints in solid black lines. Every border is black in print; scored points in the POINTS tables are struck through with text (not a background gradient); the crossed serve boxes use a × glyph; the serving dot is a border; muted labels are darkened.

## 0.73.0

- Scorer and coach: an "End set early" button while a set is live, for a forfeit, venue or safety conditions, or another reason (with a note, required for "other"). A forfeit asks which team forfeits and awards the set to the other; the other reasons ask which team the set is awarded to (the team ahead by default). The score stays as played, the set is closed at once, with no confirmation, and the sets tally moves. The same dialog has "End the match too": the team ahead in sets wins, and when the sets are level the coach or scorer chooses who wins the match. A set that gives a team the sets it needs ends the match by itself. The scoresheet's set box says "Ended early" with the reason, the event log keeps the reason, and undo takes it back.

## 0.72.0

- Scoresheet: every set box always shows its full tables, even before the set is played: the team boxes (two, or three for the tie-break), the lineup and substitution boxes, the numbered serve boxes, the POINTS table and the timeout boxes, all empty. They fill in as the match goes. The "Not played" placeholder is gone.

## 0.71.0

- Captain on court: when the team captain returns to the court he takes the role back automatically, with no question, even when he comes on for the player who was appointed captain in his absence (before, the coach was asked to appoint someone again). A captain is still appointed whenever the captain on court is substituted out.

## 0.70.0

- A team must always have a captain on court. In the lineup form each team shows its captain on court; when the team captain is not in the lineup the form asks to appoint one of the six players on court (not the libero), and "Confirm lineup" stays disabled until that is done. The court marks the captain on court (the team captain, or the appointed player). When the captain on court is substituted out, whichever way the substitution is made (tapping the player, the player sheet or a planned substitution), the coach is asked who is captain now, among the six players on court after the change. When the team captain comes back on court he is the captain again. The appointed captain stands for the following sets until a new lineup appoints another. Tournament teams with a numbered default roster now have player 1 as captain (a team without a captain has to appoint one at every lineup). Matches saved before this version load as they were.

## 0.69.0

- Scoresheet: a REMARKS box under the signatures table, left empty to write the remarks of the match in.

## 0.68.0

- Scoresheet: the header table is more compact. Two lines of four boxes, each box with its small label above its value (Tournament, Venue, Match type, Match no. / Court, Date, Starting time, Ending time), the organizer (name and logo, or an "Organiser" placeholder) spanning both lines on the left.

## 0.67.0

- Scoresheet: the tie-break (deciding) set box has three team boxes: the team that starts on the left (its POINTS table stops at 8, the change of sides), then the other team and that same team again, each with a full POINTS table. A table now ends just above what wins the set, in columns of eight: 16 numbers for a 15-point tie-break, 32 for a 25-point set, more if the set goes on. The tie-break box takes the full width of the sheet.

## 0.66.0

- Scoresheet: on the team name line of each set, at the far right, two radio buttons one above the other: S and R. S is ticked for the team that served first in the set, R for the team that received. They are read-only; the sheet follows the match record.

## 0.65.0

- Scoresheet: a POINTS column to the right of column VI, just above the timeout boxes, for each team: the numbers 1 to the set target (and beyond when the set goes on) in columns of eight, as on the paper sheet. A number is crossed out as soon as the point has been awarded, so it follows the score and undo takes it back. The timeout title is now "T" instead of "T/O". The right-hand column is wider to give the points room.

## 0.64.0

- Scoresheet: a new row under the starting shirt numbers, empty until a substitution happens. It then shows the shirt number of the player who came in for that starter. The row below (substitution scores) and the timeout boxes keep their alignment.

## 0.63.0

- Scoresheet: the timeout boxes moved down one more row, level with the second and third rows of the serve boxes. Their "T/O" title now sits just above them, level with the first row, instead of at the top of the lineup.

## 0.62.0

- Scoresheet: the text in the small boxes now adapts to the size of its cell: scores in the substitution, timeout and serve boxes shrink to always fit (four digits and a colon, or a two-digit score), instead of spilling out of the box. The sheet is also wider on screen (it scrolls sideways on a small screen) so the boxes stay readable; printed on A3 they are larger still.

## 0.61.0

- Scoresheet: a signatures table under the set totals. A title row "SIGNATURES AFTER MATCH", then two boxes with a "Captain" watermark in the top left corner (one per team), then three boxes: 1st Referee, 2nd Referee and Scorer.

## 0.60.0

- Scoresheet: a second table under the team roster, with the totals of each set: Subs | TO | Points | Set | Points | TO | Subs (home team on the left, away team on the right, as in the roster table). There is a line for every set the rules allow, and the middle cell reads Set 1, Set 2 ... A line is filled in (substitutions, timeouts and points of each team) when the set is confirmed.

## 0.59.0

- Scoresheet: the two timeout boxes moved down, level with the first two rows of the numbered serve boxes (same height), in the T/O column to the right of the VI player.

## 0.58.0

- Scoresheet: the row of score markers (1, 2, 3 ... up to the set target) at the bottom of each team block is gone.

## 0.57.0

- Scoresheet: the numbered boxes now track the service. At the start of a set a small dot sits at the bottom left of box 1 of position I for the team serving first; the other team's box 1 of position I is crossed out. When the serving team loses the rally, the dotted box takes that team's score and, at the same time, a dot appears in the next server's box for the other team (the player who rotates in to serve). Turns go I, II ... VI, then back to position I in box 2, and so on; the team that received first starts with position II, box 1. It follows the record, so undo takes it back.

## 0.56.0

- Scoresheet: the two timeout boxes now sit just to the right of the VI player's substitution boxes, on the same lines, for both teams (labelled T/O), instead of on a row of their own below the point run.

## 0.55.0

- Scoresheet: the six numbered boxes (1, 3, 5 left; 2, 4, 6 right) are repeated under the substitution boxes of every position, not only the first.

## 0.54.0

- Scoresheet: under the substitution boxes of the first player (position I) of each team there are six empty boxes in two columns, aligned with the substitution boxes. Each has its number as a watermark in the top left corner: 1, 3, 5 in the left column and 2, 4, 6 in the right one.

## 0.53.0

- Scoresheet: the substitution recap list at the bottom of each team block is gone; substitutions are recorded in the boxes under the player numbers.

## 0.52.0

- Scoresheet: the set box no longer has the middle lines (team names with the score and duration, and the status with first serve). It is the set number, start and end time, then the two teams.

## 0.51.0

- Scoresheet: timeouts are recorded in two boxes of the same format as the substitutions (a centred colon, the team that called it on the left), under the VI player's column. The first timeout fills the first box, the second the second.

## 0.50.0

- Scoresheet: under each starting player number in the set box there are two small boxes, each split around a centred colon, to record substitutions. When a substitution happens the score is filled in: the first box for the player coming in, the second when the pair swaps back. The team that asked for the substitution has its score on the left, the other team on the right.

## 0.49.0

- Scoresheet: the "Match" block and the "Sets" table are gone; everything about a set is in its box. The box has the set number centred on top, the start time at the left edge and the end time at the right edge of the next line, then the score with the team names and the duration, then the status and first serve.

## 0.48.0

- Scoresheet: there is a box for every set the rules allow, an empty "Not played" one for each set still to come. Sets sit two to a line (best of 3: sets 1 and 2 on the first line, set 3 centred below). The recap strip now has the match date.

## 0.47.0

- Scoresheet: prints on A3 landscape. Sets are stacked one under the other, and inside each set the two teams sit side by side in court order: the team on the left of the court at the start of the set is on the left, the other on the right (it follows the side changes between sets).

## 0.46.0

- Scoresheet: each set's box now shows its start and end time (the end appears once the set is confirmed). A roster table sits on the right of the sheet: 4 columns by 18 rows with the team names, the headers, twelve player rows per team (left empty when a team has fewer players), a Liberos row, two libero rows and two signature boxes for the captain or coach. The captain is marked (C).

## 0.45.0

- Scorer: a set is now recorded when you acknowledge the end-of-set popup, like the match. The last point of a set shows the set recap with "Confirm end of set" (and "Not yet"). Until you confirm, the set is not recorded: the sets tally has not moved, the scoreboard says "To confirm", a "Set decided" banner offers "Review and end the set" and "Undo last action", no more points can be added, and the scoresheet's set box says "Decided, to be confirmed" with no end time. Confirming records the winner and the sets tally, and the set's end time is the time of the last point awarded. The deciding set shows one popup, the match recap, and confirming it records the set and the match together. Scorer matches created before this version keep closing their sets by themselves.

## 0.44.0

- Scorer: the match now ends when you confirm it, not at the last point. The last point of the deciding set shows the match recap with a "Confirm end of match" button (and "Not yet"). Until you confirm, the scoreboard says "To confirm", a "Match decided" banner offers "Review and end the match" and "Undo last action", no more points can be added, and the trail is already at End. Confirming ends the match; its end time on the scoresheet is the time of the last point awarded. Undo before confirming gives the last point back (a note you added counts as an action, so it is undone first). Spectators see "Waiting for the scorer to confirm". The coach's own record still ends by itself, and scorer matches saved before this version keep ending by themselves.

## 0.43.0

- Scoresheet header: a two-row strip across the whole width. The organizer (name and logo) spans both rows; beside it a row of labels and a row of values: tournament, venue, match type, match number, court, starting time (the first whistle) and ending time (the last point awarded, filled in once the match is over).
- New match details to fill in: organizer (name and an optional logo picked from the device, shrunk to a small image), match type (Pool, Semi-final, Final ... or your own words), match number and court. They are in the match details when you create a match and in "Edit" on the match. A tournament also takes an organizer and logo when it is created; its matches start with them, and the scoresheet falls back to the tournament's organizer, name and venue when the match leaves them blank. Matches started from a tournament get their number from the fixture order and "Round N" as the type, which you can change.

## 0.42.1

- On the pies, the shirt number is now exactly in the middle of its slice, with the name under it, and the position (1 to 6) is a small number toward the middle of the pie. The server mark, the padlock, the replaced-by number and the libero mark stay in the corners of the slice's label.

## 0.42.0

- Scorer: when the last point ends the match, a match recap pops up (instead of the usual set recap): who won and the sets score, the score of every set with the totals, the points and how long the match took, and the notes kept on the match. You can add a note right there (a delay, a ball change, a protest) and it is saved in the record. The "Match recap" button on the match-over banner opens it again, and the notes also appear on the scoresheet. Reloading a finished match does not bring the popup back. The coach and the spectator are unchanged.

## 0.41.1

- The pies are in the team colours: blue slices and rim for the home team, orange for the away team (the same in the lineup and on the court). A slice with a planned substitution is a deeper shade, the one you have tapped deeper still, and the server keeps its amber highlight.

## 0.41.0

- A team's six positions are now a pie of six slices instead of six boxes, both when you set the lineup and on the match Court. It is seen from above with the net at the top: the front row (4, 3, 2) is the upper half and the back row (5, 6, 1) the lower half, so going clockwise from the top left you read 4, 3, 2, 1, 6, 5, the way the team rotates. Each slice shows its position, the shirt number (the captain's circled), the name and the same markers as before (server, planned substitution, padlock, replaced-by, libero, scouting marks). Tapping a slice does what tapping a box did: in the lineup it picks the position to fill or swap, on the court it opens the substitution (or the coach's player sheet). The pie shrinks to fit the two courts side by side on a phone.

## 0.40.1

- The coach gets the scoresheet too, once the match is over: the "Scoresheet" link appears in the coach's breadcrumbs when the match has finished (not before). It is always the scorer's official record, not the coach's own tally, so the coach and the scorer print the same sheet. If the scorer has not recorded the match on this device, the page says so instead of showing an empty sheet. The spectator still has none.

## 0.40.0

- The scoresheet is now a page of its own in landscape, with a Print button. The breadcrumbs' "Scoresheet" link opens it (scorer only): the match and the sets table side by side on top, then one column per set with each team's lineup, point run, timeouts and substitutions. On a phone it scrolls sideways (or turn the phone); "Print" prints it on A4 landscape in black and white on a white page, without the app's bars and buttons, and it also saves as a PDF from the print dialog. It follows the record, so it stays current while the match runs.

## 0.39.0

- Scoresheet: the scorer's breadcrumbs now end with a "Scoresheet" link, always there, from before the toss to the end of the match. It opens a read-only sheet built from the record: the match (teams, rules, date, venue, referee, result), a table of the sets with points, times and totals, and for every set each team's starting lineup (positions I to VI), its point run (the points scored are filled in; tap-hold a point to see the score and time), its timeouts and its substitutions, each with the score at that moment. The coach and the spectator do not have it.

## 0.38.0

- The lineup is set on a court, the same for the scorer and the coach: each team is six position boxes where they stand (front row 4-3-2, back row 5-6-1) instead of six dropdowns. Tap a position, then a player from the bench to put them there, or tap a second position to swap the two. Position 1 is the server (marked when that team serves first), the captain's number is circled, and liberos are never offered. The coach's formation buttons and "Suggest lineup" fill the court the same way, and every box can still be changed by hand.

## 0.37.0

- Substituting works the same way for the scorer and the coach: tap the player's box on the court. The scorer's separate "Sub" button is gone; tapping a player opens the list of who can come on (the coach's tap also offers scouting and planning). A player who has already been swapped this set shows a padlock, and tapping them says so instead of showing an empty list.

## 0.36.1

- Spectator: tournaments. The Spectator home lists the tournaments, and each opens a read-only page with the ruleset, teams, live standings and fixtures. Started fixtures have a "Watch" button that opens the board; fixtures not yet started say "Not started". There is no Start or Roster button and nothing to delete.

## 0.36.0

- Spectator view: a read-only board of the scorer's match. Pick "Spectator" on the start screen, choose a match and watch: scoreboard, both courts as they stand on the floor, the phase breadcrumbs (tap a finished step to review it), the set recap and side-change popups, and the log. Before the toss and between sets it says what the scorer is getting ready. It has no buttons that change anything and no records of its own: it follows the scorer's record and updates by itself when that changes (for example a scorer in another tab on the same device). Online sync, when it exists, only has to deliver the scorer's events into that record.

## 0.35.0

- The breadcrumbs above the match are now active. Tap a finished step (Toss, Lineup, Whistle, a finished set) to open a read-only review of what happened there: who won the toss, the starting lineup (your team only in coach view), the whistle and first serve, or the set recap with the full play-by-play. The review is view-only: nothing in it can be edited, and the step you are on stays plain text. It is a shared component, ready for the Spectator view once live sharing exists (the Spectator role is still a placeholder).

## 0.34.0

- Coach lineup suggestion: picking a formation (5-1, 4-2 or 6-2) in the lineup dialog fills the six positions from your players' positions, in rotation order: 5-1 = S, H, M, O, H, M; 6-2 and 4-2 = S, H, M, S, H, M, so players who face each other across the court share a role. Liberos never start. If a role has nobody left (for example a single setter in a 6-2) someone fills in and a note says who. A "Suggest lineup" button re-applies it, and every position can still be changed by hand. The formation row is coach-only: the scorer's lineup dialog no longer shows it.

## 0.33.0

- Coach: the formation of your team can be noted as 5-1, 4-2, 6-2 or None. Pick it in the lineup dialog (it starts from what the last set used) and change it any time with the "Formation" button in the match status strip. It carries from set to set, each set keeps what was played, and every change is in the log. Scouting only: the scorer does not see it.

## 0.32.0

- A libero cannot be in the starting lineup. The lineup dialog no longer offers liberos, the default lineup is the first six players who are not liberos, and a new lineup that contains one is refused. A roster now needs at least 6 players besides its liberos. (Matches already saved replay as they were.)

## 0.31.1

- Shirt numbers are 1 to 99 (0 is no longer allowed): in the rules, the roster editors, the players list and the pasted list. A default number of 0 saved earlier is dropped when read.

## 0.31.0

- Coach new match: picking one of your teams shows its squad as a table: a tick, shirt number, player, position and captain for every player. Tick the players who are in this match's roster (the header tick selects everyone); unticked players are left out, and the counter ("7 players + 1 libero") follows. The saved team is never changed.

## 0.30.0

- Players: each player in the coach's library can carry a default shirt number and one or several positions (S, O, H, M, L). Set them when adding a player or change them in the list. Older players simply have none.
- New team: the roster editor has an "Add a list of players" box. Paste one player per line, e.g. `7 Anna Lopez S,O`. Shirt number and positions are optional, new names join your players, known names are reused. Rows start from the number and first position you typed or the player's defaults, and you can still change them per team.

## 0.29.0

- Rosters: a team is up to 12 players plus 2 liberos (14). The rules refuse a bigger roster, both roster editors (coach and scorer) stop adding at 14 and say the roster is full, and the counter reads "10 players + 2 liberos".

## 0.28.2

- Coach lineup: the "Lineup" dialog now asks only for your own team's starting six. The opponent (not scouted for now) keeps the default lineup, or last set's. The scorer still sets both.

## 0.28.1

- Coach new-match form: the "Your team is" home/away dropdown is gone. The form simply asks for your team (picked from your teams or created) and the opponent; which side that is on the court is decided by the toss. Until named, the two blocks read "Your team" and "Opponent".

## 0.28.0

- Tie break: when a deciding set reaches 8 and the teams change courts, a "Change sides" popup replaces the small toast. It shows a big graphic of the two teams swapping courts (they slide into their new sides), the tie break score, sets won, the earlier set scores, timeouts used and who serves. Scorer and coach both get it.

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
