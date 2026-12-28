<!--
  WORLD.md — the standard for the World layout's art and animation
  VERSION HISTORY
    v1  2026-12-15  Created with world.js v1: grid, palette, outline, poses, frames, timing,
                    emotes, the sprite spec, the map legend and how outside art may come in.
    v2  2026-12-15  §5 the frame budget; §7 team columns, rugs and the plaque; §10 light.
    v3  2026-12-15  §11 signs, the minimap, name tags and the walk marker; seasonal touches.
    v4  2026-12-15  §3 the blink pose; §12 talk, menu, speech bubbles and the run board.
    v5  2026-12-15  §12 the wall ticker and the cone; signs clear themselves under reduced motion.
    v6  2026-12-18  §13 full screen, the keys and the Controls page.
    v7  2026-12-20  §14 tool kiosks; §10 office lights; §12 the text box's portrait and ribbon;
                    §15 the direction for the next art pass (MK's inspiration board).
    v8  2026-12-20  §3 people are 16 by 24 with a larger head and a face; §6 round badges that
                    bob; §15 step 1 done.
    v9  2026-12-20  §15 steps 2 to 4 done: furniture with a top and a front, oval shadows, daylight
                    on the carpet, rug tassels, the run card; §16 the same faces on every layout.
    v10 2026-12-23  §17 Mail day: the one scripted scene, and the close-up over the cards.
    v11 2026-12-24  §18 where people meet, and the daily sync; §5 and §7 follow: two boardrooms.
    v12 2026-12-26  §19 the library; §7 follows: a room along the bottom.
    v13 2026-12-28  §20 the building: floors, the lift, open desks, and what a desk says about its owner.
    v14 2026-12-28  §20: the ride inside the lift, and the cutaway.
-->
# The World: art and animation standard

The World layout (`world.js`) draws MKC office as a top-down pixel office in
the spirit of an old handheld game. Every person, tile and object follows the
rules below, so anything added later looks like it was always there. All of
it is original: no characters, tiles, fonts or sounds from any game, show or
brand.

## 1. Grid and scale

- One tile is **16 x 16 art pixels**. People are one tile. Objects are whole
  tiles wide; they may rise above their first tile (a plant, a desk's
  monitor) and say so in `ART` (`[width, height, offset above]`).
- The screen shows whole tiles at a **whole-number scale** (2x on a phone,
  2x or 3x on a desktop), drawn with `image-rendering: pixelated`. Never
  scale by a fraction and never smooth.
- Light falls from the top left: highlights on top and left edges, shade on
  the bottom and right.

## 2. Colour

- Each scheme (light, dark) has one palette in `PAL`: floors, carpets, walls,
  wood, metal, screens, plants, paper, the outline and the status colours
  (good, amber, bad).
- A ramp is a base colour plus at most one highlight and one shade, made with
  `shade()` (a fraction lighter or darker). Do not add new hues for one
  object; reuse the palette.
- Shirts take the member's colour (`--c1` to `--c6`, `--pa`, `--ea` from
  `app.css`), so a bot looks the same in the World as on its card.
- Every sprite and object gets a **one-pixel outline** in the palette's
  `line` colour (`outline()`), added after drawing. Floors and walls do not.

## 3. People

A person is one 16 x 24 frame: a tile wide and a tile and a half tall, feet on
the tile, the head rising 8 pixels into the tile above (columns and rows from 0):

| Rows | Part |
|---|---|
| 5–7 | top of the hair (or cap), with one lighter streak |
| 8–14 | face (skin), ten wide: eyes two pixels tall on rows 10–11, blush on 12, mouth on 13 |
| 15 | neck |
| 16–19 | body (shirt), arms at columns 4 and 11, collar at 7–8 |
| 20–21 | legs (columns 5–6 and 9–10) |
| 22 | shoes |
| 23 | outline over the shadow |

The body, arms and legs are the 16-row drawing of v1, eight rows down, so every
pose is unchanged below the neck. Glasses sit on row 10 with one-pixel eyes
under them; a headset runs down both sides with a mic by the mouth. A standing
person casts a three-row oval shadow.

- **Directions**: down, up, left; right is left mirrored. A sheet has one
  row per direction in that order (down, up, left, right).
- **Poses** (one column each, in this order): `stand`, `walk1`, `walk2`,
  `sit1`, `sit2`, `sleep`, `carry0`, `carry1`, `carry2`, `blink`.
  - Walking cycles `walk1, stand, walk2, stand`, one frame every 8 pixels
    walked. Arms swing against the legs.
  - Sitting is drawn 1 pixel lower; the desk in front hides the body and legs
    and the whole face shows above it;
    `sit1` and `sit2` alternate the hands on the keyboard (typing).
  - `sleep` drops the head a pixel and closes the eyes.
  - Carrying holds a paper folder in front (to and from the filing cabinets).
  - `blink` is `sit1` with the eyes shut, shown for 150 ms every few
    seconds on a seated bot that is not typing.
- A shadow (two rows, `shadow` colour) sits under anyone standing or walking.
- Someone still being built is drawn at half opacity.

## 4. The sprite spec

Every person is drawn from a short spec; nobody needs new art.

```json
{ "skin": "#b97c55", "hair": "#231912", "style": "short | long | tail | cap",
  "shirt": "#5b5bd6", "pants": "#3b4256", "acc": "glasses | headset | tie | " }
```

- A bot's spec is worked out from its code (skin, hair), its voice (style)
  and its colour (shirt), with a few fixed looks by seat (`STYLE`, `ACC` in
  `world.js`): Pia long hair, Sloane a ponytail, the technical and planning
  assistants glasses, the calls assistant a headset.
- A bot may carry its own spec as `sprite` in its profile. This needs an
  `office_staff.sprite` column (jsonb), made by a named migration when MK
  wants it; the hiring desk would then offer the look as part of creating a
  bot. Until then `world.js` reads it if present and otherwise works it out.
- MK, the player, is the `ME` spec at the top of `world.js`. Change it there.

## 5. Timing and motion

| What | Rate |
|---|---|
| Walking | one tile in 250 ms (64 px a second) |
| Walk frames | every 8 px walked |
| Typing | every 260 ms |
| Emote dots, rack lights, a failing desk's light | every 380–500 ms |
| Drawing | about 30 frames a second while anyone walks, about 8 otherwise; none when the World is scrolled away, hidden or not the layout |
| A bot's errand | stays 2–4 s at the cabinet, phone, rack, screen or lead's desk |
| A directive | the sender stands at the other's desk for 26–38 s, when it is less than 30 minutes old |
| A meeting | as long as it really lasts (§18); one person speaks at a time, 3.6 s each |
| Ambient errands | one every 9–23 s at most, two bots away at a time, 45 s apart per bot |

Under reduced motion nothing animates: still frames, no errands, and MK's
moves are instant (office/CLAUDE.md rule 6).

## 6. Emotes

A round 9 x 9 badge above the head with a 5 x 5 sign, bobbing one pixel (still
under reduced motion). Needs you is a filled amber badge and failing a filled
red one, both with a white sign; the others are paper with a grey sign:

| Sign | Colour | Means |
|---|---|---|
| `!` | amber | something of this bot's waits on MK (Needs you) |
| `x` | red | failing, missed a run or gone quiet |
| `…` | ink | working (reported in the last 15 minutes), talking with MK, or in a meeting |
| `z` | grey | paused, or quiet hours (midnight to 6 am Eastern) |

A live failure or flag shows its sign for 8 seconds even if the state has
not caught up yet.

## 7. The map

Tiles in `buildMap()`: `X` wall top, `w` wall face (windows by the hour:
day, dusk, night), `d` doorway with a mat, `p` / `e` / `s` / `b` the carpets of
Pia's office, Sloane's office, the small and the large boardroom, `r` the records room's
floor, `l` the library's carpet, `H` the Hanger's bay door, `.` wood floor.

Rows: the four rooms (rows 1–7), a wall with four doors, the
MKC OFFICE plaque and a plate by each boardroom's door (row 8), the open floor of eight desk columns (each desk
row is seat, desk, aisle), then the records room, MK's desk and the bay
door, then a wall with one door (`LIBDOOR`), the library, and the outer wall. Each team keeps its own columns, Pia's on the
left, on a rug in its office's carpet colours with "TEAM <lead>" on it. The
floor adds a desk row whenever both teams, plus one spare desk (Help
wanted), no longer fit in eight columns.

Objects are listed in `relayout()`: each has a tile box, whether it blocks
walking, the view it opens (`open`), a label and a hint for the text box.
Wall objects (`wall: true`) sit on the wall face and are used from the tile
below.

## 8. Art made elsewhere

Code-drawn art keeps every angle and pose consistent, so it is the default.
If art is ever made in Canva, Flow or another tool, it comes in only as:

- a PNG sprite sheet, transparent background, no anti-aliasing or blur;
- 16 x 16 per frame, rows down, up, left, right, columns in the pose order
  of §3 (nine frames), one-pixel `line` outline, palette colours only;
- original work the owner may use, with nothing from any game, show or
  brand, and no likeness of a real person without their say;
- saved as `world/sprites/<code>.png` and wired in `sheetFor()` behind the
  same spec, so the rest of the World does not change.

## 9. Adding something

- **A bot**: nothing to do. Its desk, nameplate and look come from
  `office_staff`.
- **An object**: add its drawing to `DRAW` and its box to `ART`, place it in
  `relayout()` with a label, a hint and the view it opens, and outline it.
- **An errand**: add it to `errandsFor()`, tied to a tool or role, never
  random for its own sake.
- **A room**: change `buildMap()` and keep every door and aisle reachable;
  the browser checks walk MK to each area.

## 10. Light

- The hour is Eastern time. Day (7 am to 5 pm) has no light layer. Dusk is
  a light veil, night a deeper one, and quiet hours (midnight to 6 am) the
  deepest, with the ceiling lamps off.
- Lights cut stepped, pixel-edged pools out of the veil, three rings each,
  with a faint tint: warm for lamps and MK's desk, blue for working
  monitors (small for standby), red for a failing desk, green for Mission
  Control and the rack, amber for the Hanger while asks wait.
- The veil is one cached canvas, redrawn only when the hour band, the
  scheme or the list of lights changes; each frame draws it once. Emotes
  sit above it so they stay readable at night.

## 11. Signs, minimap and labels

- **Room signs**: a dark plate with a light border and the room's name in
  the 3x5 font slides down from the top left when MK enters a room, stays
  about 1.5 s and slides back. Names come from `roomOf()`.
- **Minimap**: 2 x 2 pixels per tile in the bottom right, rooms in their
  floor colours, desks and objects in dark wood, an amber frame for the
  view. Dots: red failing, amber waiting on MK, blue working, grey asleep or
  being built, white otherwise; MK blinks white. Its base is cached with
  the background; the dots are drawn each frame.
- **Name tags**: walking bots carry their name (3x5 font, light on a dark
  plate) above the head, or above the bubble. Seated bots have nameplates.
- **Walk marker**: four amber corners on the tile MK is walking to.
- **Seasons** (Eastern date): a holiday tree replaces the floor plant in
  December; December to February puts snow on the window sills.

## 12. Talk, menu, speech and the run board

- **Talk**: the text box shows the bot's name, then title, state, what
  waits on MK and the next run (Eastern time), its last line in quotes, and
  up to three choice buttons; the first is dark and A presses it, B closes.
- **Menu**: a pixel box over the screen's right side (paper, a 3 px ink
  border with an inner line), one icon per row from `ICONS`. Pages: the
  main list, Go to, My look. Escape or B closes it.
- **My look**: each choice steps through a fixed list (`LOOKS`): five
  skins, eight hair colours, four styles, nine shirts. The choice is kept
  in the device's storage (`mkc-world-me`) and overrides `ME`.
- **Speech**: one word or two in the 3x5 font on a paper bubble with an ink
  border and tail, 5 seconds, above the emote: STARTED, WORKING, DRAFT FOR
  YOU, DONE (green), FAILED or FLAGGED (red). It replaces the name tag
  while it shows.
- **Run board** (the large boardroom's screen): today's runs as 2 x 2 squares in time
  order, green done, amber due (blinking), red failed or missed, dark red
  not seen, grey to come.
- **Ticker** (corridor wall, 120 x 7 px inside an ink frame): one line of
  up to 29 characters in the 3x5 font, centred, a new line every 5 seconds
  with no scrolling. Amber for the name and what waits, blue for the next
  run and the day's count, red for urgent items and bots that need a look.
  Under reduced motion it shows MKC OFFICE. It is drawn after the light
  layer, so it glows at night.
- **Cone**: a 5 x 5 orange cone with a white band on the desk of a bot that
  is still being built.
- Under reduced motion a sign clears itself after 2.5 s and a speech bubble
  after 5 s, each with one redraw.

## 13. Full screen and keys

- **Full screen**: a button beside Map (shown on a desktop), F, or the
  Start menu fills the screen with the World on the left and the sheet on
  the right; where the browser gives no full screen to a page, the window
  is filled instead. F, Escape, the button or the browser's own exit leaves.
- **Scale** in full screen: still whole pixels. The whole floor when it
  fits at 3x or more, otherwise about 20 x 12 tiles; + and - step the scale
  by one, kept on the device (`mkc-world-zoom`). The screen never shows
  fewer than 8 x 6 tiles.
- **Keys**: arrows or WASD walk (the first press turns, holding walks on,
  like the pad); Shift runs at twice the walking speed; Enter, Space or E
  is A; B or Q is B; 1 to 4 pick a talk's choices; M the Start menu,
  G Go to, N the map, P Mail day, F full screen, ? the Controls page.
  In full screen the keys work from anywhere but a field, the menu, the
  talk's choices and the sheet's own controls.
- **Key strip**: in full screen on a desktop, a row of key caps (ink
  border, 3 px bottom edge, the mono font) replaces the pad. On a phone
  the pad stays and there is no Full screen button.
- Under reduced motion each walk key press is one instant step and Shift
  does nothing more.
- **Controls**: a quiet link beside Start (muted mono text and the info
  icon), ?, or the Start menu opens the Controls page in the menu box: what
  every button and tap does (pad, A, B, a tap, Map, Full screen where it
  shows, Start), then the keys where there is a keyboard or in full screen.
  Each control is a key cap (`kbd`) followed by plain words.

## 14. Tool kiosks

- MK's other tools stand as kiosks along the south wall, east of his desk: MKP's first, one empty
  tile, then JTG's. The list comes from `worldApi().tools()` (the first five of each group in
  `TOOL_LINKS`, `app.js`, then any `tool-<key>` row in the routing map); every tool, kiosk or not, is on
  the Tools sheet.
- A kiosk is one tile, 16 by 24 art pixels like a terminal. Its screen is the tool's own colour
  with two white letters in the 3 by 5 font, a lighter band on top and a darker one below. A new
  tool needs no new art: a key, a name, an address, a blurb, two letters and a colour.
- A names the tool and offers Open (a new tab, through `worldApi().tool(key)`), All tools (the
  Tools sheet) and Close. The World opens nothing by itself: a tab opens only on MK's press.
- Kiosks glow a little when the lights are by the hour (§10).

### Office lights (adds to §10)

- The office lights are on by default: the floor is as bright at midnight as at noon. Windows
  still show the hour, and quiet hours (midnight to 6 am Eastern) dim the floor a little (0.14).
- L, or the Start menu, switches to lights by the hour (the §10 darkness and pools of light) and
  back. The choice is kept on the device (`mkc-world-light`: `on` or `auto`).

### The text box (adds to §12)

- A rounded card. On its left a 32 by 32 portrait, shown at 48: the standing frame of the bot MK
  faces or talks to, the art of the thing he faces, or MK himself. The name sits in a ribbon on
  the card's top edge, in the display font. Choices are pills; the first is filled.

## 15. Where the art goes next

MK's inspiration board (Dec 20) asks for a brighter, rounder, friendlier office: soft daylight,
chunky readable objects, people with character, clear floating signs, cards that celebrate a
finished run. The board is direction only. Nothing is copied from any game, show or brand (§8):
every sprite stays original and drawn from a spec.

The next pass, in order:
1. Done in v8: people at 16 by 24 with a larger head and a face; round badges; tags and speech
   moved up. Still to come here: a two-frame idle bob.
2. Done in v9: furniture with a top face (light, a bright front edge, a little grain) and a front
   face (darker, drawers or panels), rounded corners (corner pixels cleared before the outline);
   a three-row oval shadow under everything that stands (`SHADOWED`).
3. Done in v9: lighter wood; team rugs with a border and tassels on the short ends; daylight
   through each office window falls on the carpet (white at 16% by day, warm at 13% at dusk,
   none at night). It is part of the background, redrawn only when the hour's sky changes.
4. Done in v8 and v9: round badges; a run card in the top-left corner for four seconds when a
   run finishes or fails: the bot's head, its name, DONE or FAILED and the job (a green or red
   edge). It slides in and out, and is still under reduced motion.

## 16. The same face on every layout

`MKCWorld.portrait(member)` draws a bot's World sprite (the head and shoulders of its standing
frame) on a 32 x 32 canvas, without opening the World. The Team layout's cards, avatars and the
Office layout's desks use it, so a bot looks the same everywhere. Pia and Sloane keep their drawn
portraits on the big cards. A new look (`sprite`) shows on every tab at once.

## 17. Mail day

The World's one scripted scene. It plays only when MK pages Pia, in about four and a half seconds:

1. **Page** (0.5 s): a PAGING PIA banner and a `!` over Pia. MK goes to his chair and sits.
2. **Walk** (about 2.6 s, whatever the distance): Pia crosses the floor with the mail in her hands
   and the view follows her. Her other emotes are hidden, so only the scene speaks.
3. **Zoom** (0.75 s): the view closes in on the two of them until about five tiles fill the width.
   The scale changes in whole pixels only (2x, 3x, 4x), never between; the screen keeps its size.
4. **Hold**: a MAIL DAY speech card, then app.js opens the cards. Closing them puts the view back.

- Any key or tap skips to the cards. After nine seconds they open whatever the floor is doing.
- Under reduced motion there is no scene: the cards open at once.
- **The close-up** (`MKCWorld.desk`) sits above the cards on every layout: MK at his desk facing out,
  Pia beside him, the pile one line per card and shorter with each answer. She hops when one goes.
  With nothing left the sign reads ALL CLEAR, with confetti in the palette's own colours.
- Scale 3x on a tall screen, 2x on a short one. The December tree stands in for the plant.
- The World only plays the scene. It never reads a card or sends an answer; app.js does both.

## 18. Where people meet

MK's rule (Dec 24). `roomFor(n)` in `world.js` is the only place it lives:

| People | Where |
|---|---|
| 2 | at a desk: one keeps their chair, the other comes over |
| 3 or 4 | the small boardroom: four seats, and MK's in the middle of the near side |
| 5 or more | the large boardroom: twelve seats, then standing room along both walls |

- **The daily sync always has the small boardroom**, whether or not MK comes. Another meeting there
  gives it up.
- If the small boardroom is taken, a meeting of three or four uses the large one.
- **Only real meetings show.** The list comes from `worldApi().meetings()`: the daily sync while it is
  on, and assistants whose jobs share a start time, from that time until their runs are logged (15
  minutes at most). Friday's scorecard run is the whole team's meeting.
- A meeting that began over a minute ago is already seated when the World opens. A new one walks in.
- One person speaks at a time (the `…` badge moves round the table); other badges and name tags are
  hidden while they sit. The plate by the door says MEETING in amber, or the room's name.
- The small boardroom's screen says SYNC and the time, SYNC NOW, NOTES IN, SYNC DONE or NO SYNC.

**Seats.** A person facing us hides their chair. One seen from behind has the chair's back drawn over
them, seven pixels down, so the head stays clear. One seen from the side sits in front of the chair.

**Joining the sync** is the second scripted scene and follows §17's rules (whole-pixel zoom, any key or
tap skips, a time limit, none under reduced motion): MK walks to his seat while the view follows him,
Pia and Sloane take theirs if they are not there yet, the view closes in on the table, and app.js opens
the cards. The close-up over the cards (`MKCWorld.room`) shows the two of them across the table from
MK, three dots beside whoever's card is up, and a paper for each thing that waits on him.

Daylight (§15) stops at a room's wall.

## 19. The library

A room five tiles deep under the front desk, with one door west of MK's desk and a LIBRARY plate
beside it. Its carpet is a soft green (`lib`, `libD`).

- **A bookcase per shelf** stands along its top wall, five left of the door and six right of it, in the
  order MK keeps them. It is 32 by 24 like every shelf. Its books are drawn in the shelf's own color
  (six shades of it, with a paper one between) and its plate holds up to eight letters: as many
  whole words of the shelf's name as fit. A shelf past the eleventh is on the Library sheet only. A
  case with no shelf yet has no plate.
- **STUDIES** is the last bookcase, in Sloane's teal, a plant apart from the others: it opens the
  Studies tab.
- **The reading table** holds what went quiet with work left; the sofa is only a sofa.
- **Today's chats** is a small table with a tray and a speech card, west of MK's desk.
- A opens the shelf on the sheet, nothing else. The room gets names, colors and counts from
  `worldApi().library()`, never a chat's title, so nothing private is ever drawn on the floor.
- A shelf added, renamed, moved or recolored rebuilds the floor plan, as a new hire does.

## 20. The building

The World is one floor at a time. `worldApi().floors()` hands over the rows of `office_floors`.

- **The lobby** (look `lobby`) is the plan of §7, with the lift in the wall between Sloane's office and
  the small boardroom (`LIFTX`). Its desks are the people who sit there; each team keeps its columns.
- **A floor above** (`buildFloor()`) is 22 tiles wide: a front room and a lounge along the top, the lift
  between them, a corridor, six desk columns on one rug, and a strip along the south wall. Its carpet, rug
  and edge come from the floor's one color (`tintOf()`), so a new floor needs no palette.
- **The front room** follows the floor's look (`LOOKSET`): a deal room, a studio, a client room, a server
  room, or a plain workroom. What stands there opens a part of the office that exists; nothing is
  pretended.
- **Desks fill outward from the lift**, so a phone shows the team as the doors open.
- **The lift**: a talk with a button per floor. On the way the doors close over the screen (170 ms), the
  floors go by in the two door windows, each in its own color, with the number over the doors and MK from
  behind (230 ms for one floor, 60 ms more for each further one), and the doors open (200 ms). Instant under
  reduced motion. It is the one full-screen effect, plays only when MK rides, and is drawn in the normal frame.
- **The ride never blocks.** Another floor pressed on the way turns the same car around. A tap, a key, A, B
  or the pad ends the ride at once, and a key or button then does what it always does. The Office layout
  rides the same way (`MKCWorld.ride()`, a canvas over the room).
- **The cutaway** (All beside the floor buttons, C, the lift, or Start, Floors) shows every floor at once, cut
  open from the roof down. It is part of the page (`paintCut()` in `app.js`), not of the canvas: each person is
  a button with the World's own sprite at a desk (`MKCWorld.seat()`, 22 x 21 at 2x), a name, the state in a
  word when it isn't Active, and an amber count of what waits on MK. The car (`MKCWorld.car()`) stands on
  MK's floor. A tap on a floor or a person runs the car there (250 ms) and opens the doors on that floor. It is
  never remembered: the office opens on one floor.
- **Other floors stay real.** Meetings are in the lobby's boardrooms: people from other floors come out of
  the lift for them, and on their own floor they are seen leaving by it. An errand whose thing is on another
  floor is a ride. A finished run or a draft from another floor walks out of the lift with the news.
- **A desk tells two things.** The nameplate's color says how its owner stands: paper working, blue in test
  (with a flask), amber being built (with a cone, and the owner half see-through), gray paused. The small
  sign on the desk says what runs them: C for Claude, G for Grok, T for another tool. The text box says both
  in words, so color is never the only sign.
- **An open desk** is paler wood with no screen and an OPEN plate.
- Mail day and the daily sync play in the lobby; MK is taken there first.
