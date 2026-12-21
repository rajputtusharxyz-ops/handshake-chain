# Handshake Chain — UX Inspiration Notes

We studied five classic daily/trivia puzzle games to shape **Handshake Chain**'s mechanics and pacing without copying any branding, copy, or visual assets:

## 1. Wordle
- **One shared daily puzzle**: Every player receives the same Person A and Person B each day, resetting at midnight IST, which gives friends a shared puzzle to compare.
- **Calm, uncluttered pacing**: High-contrast editorial typography with a clear countdown timer and zero noisy timers or popups while thinking.
- **Emoji share grid & local streaks**: An immediately readable emoji summary (`🤝` right link, `❌` wrong try, `↩️` undo, `🏁` finish) plus locally persisted streak and stats screens.

## 2. Connections
- **Visible mistake counter**: Wrong tries are tracked openly on the board (`Wrong: N`) and visibly shake/flash when a guess fails, creating tension without ending the game abruptly.
- **Clean end-of-game summary**: A focused win card that summarizes performance against par and presents the share action cleanly.

## 3. Six Degrees of Kevin Bacon / Oracle of Bacon
- **Chain-building mental model**: Starting from one known figure and stepping outward one real-world connection at a time until reaching the target.
- **Shortest-path Par**: Automatic Breadth-First Search (BFS) computes the shortest possible path (`Par`) on the server so players know how tight their chain was compared to optimal play.

## 4. Immaculate Grid
- **Celebrity & history trivia feel**: Bridging icons from different eras and fields (e.g., Elvis Presley to Mao Zedong or Albert Einstein to Jawaharlal Nehru) rewards broad cultural memory.
- **Fast search-to-guess combobox**: Sticky thumb-friendly autocomplete with alias support (`JFK`, `Madiba`, `Gorbachev`) and fuzzy typo tolerance lets players focus on recall rather than exact spelling.

## 5. Framed / Worldle
- **Image-first reveal moments**: Portraits lead the experience from the opening Person A & Person B cards, through a dedicated side-by-side portrait reveal modal whenever a link is confirmed, to a celebratory horizontal photo strip of the entire solved chain on win.
