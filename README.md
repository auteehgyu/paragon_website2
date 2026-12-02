# Paragon

Website for **Paragon**, a timed trivia game. Slogan: *Knowledge is Power*.

Live site: https://paragon-trivia.netlify.app (Netlify deploys the `main` branch automatically).

## Files
- `index.html` — page structure: home, casual lobby, solo setup and game room.
- `styles.css` — the look: retro pixel arcade (pixel palace in a pixel sky, CRT scanlines, square navy panels with bright borders). Four themes: Day sky, Night, Emerald, Sapphire. Fonts: Silkscreen (labels, logo), Pixelify Sans (headings), Space Mono (text). Responsive: desktop ≥1280px, tablet 768–1279px, mobile ≤767px.
- `app.js` — navigation between screens, solo room settings, the game room and scoring.

## Screens
- `#home` — homepage with the game modes.
- `#casual` — casual lobby: Solo, Public room, Join room, Host room (only Solo is open so far).
- `#solo` — set up a solo room: mode, categories, difficulty and time.
  - **Classic:** choose 5–20 questions (default 10); each question has its own clock (15 sec to 5 min, or none).
  - **Time attack:** one clock for the whole round (15 sec to 5 min, or none); answer as many as you can.
- `#game` — the game room, then results. Typed answers are accepted as soon as they are correct.

## Multiplayer rooms
- `#host` — host a private room (same setup screen as solo, plus room rules); `#join` — join with a 5-character code; `#public` — browse or create public rooms; `#room` — lobby, live game and final standings.
- Everyone sees the same question at the same time. Room rules: the question changes on the **first correct answer** or once **everyone has answered** (and always when the timer runs out); the game ends at a **points target** (300, 500 or 1,000) or after a **set number of questions** (5–20).
- The server is the referee (`room_host`, `room_join`, `room_start`, `room_questions`, `room_answer`, `room_tick`, `room_sync`, `room_leave`, `public_rooms`). It pushes each new room state to players over Supabase Realtime; a slow check-in is the fallback. The whole question set is downloaded once when a game starts and pictures are preloaded.

## Points
A correct answer is worth up to 100 points: full marks within the first 3 seconds (or the first 10% of the scoring window, whichever is longer), then falling steadily to 10 points at the end of the window. Wrong or skipped answers score 0. The scoring window is the time per question in Classic (60 seconds when there is no clock) and 30 seconds in Time attack. Points are worked out in `app.js` (`pointsFor`).

A full 100-point answer shows **PARAGON** with golden lightning (`storm` in `app.js`).

## Sound
Sound effects for answers and button presses are generated in the browser with Web Audio (`Sound` in `app.js`), so there are no audio files. The **Sound** tab in the top bar switches them on and off and the choice is remembered.

Questions come from the Paragon question bank in Supabase (`get_solo_categories`, `get_solo_questions`, `check_answer`). Answers are checked on the server and are never sent to the browser in advance. Typed answers are checked leniently (one letter wrong, missing or extra is forgiven for answers of 5+ letters), except when the answer is a number.
