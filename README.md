# Round Reel

Film a golf round on your phone, tap in the scores as you go, and export one video with a broadcast style scoreboard, an opening card, a full scorecard after every hole, and a final card.

Everything happens on the device. Clips are stored in the browser, the video is built in the browser, and nothing is uploaded.

## Two workspaces

Round Reel opens in one of two workspaces, and **Phone** and **Crew** at the top of the home page switch between them.

- **Phone** is the app described below: one person films a round and gets a finished video.
- **Crew** (the `crew/` folder) is for a shoot with a film crew. Save players, crew and vendors once, set up an event in six steps with any format and its rules, then log shots, notes, cameras and mics while filming. It also has crew task lists and a day overview to print or share.

A brand new user picks a workspace on a front door before anything else. The choice is kept in localStorage under `round-reel-workspace` (`phone` or `crew`), and the app opens where it was left. Crew keeps its own data under `round-reel-crew-v1` and reads the appearance and color set from the Phone workspace, so the two always match.

## How it works

1. **Create a video.** Pick one of nine formats (stroke play, match play, best ball, scramble, shamble, alternate shot, skins, Stableford, modified Stableford) or design a Custom one with its own scoring, 9 or 18 holes, solo or teams, and up to 12 players with optional photos.
2. **Video Layout.** Four scoreboard styles, 20 board colors, 20 accent colors, four typefaces, icons, a label, and switches for par, yardage, shot counter, photos and the end of hole card. Looks can be saved as templates.
3. **Film.** Record with the in-app camera or upload videos already on the phone. Pick who is hitting so shots are counted per player, film an intro or extras with no scoreboard, use a start timer when filming alone. Set par and yardage, enter scores, finish the hole.
4. **Studio.** Review the timeline, trim clips, fix scores, add background music and set its level part by part, then build the video and save it.

The footage is never changed. The scoreboard is drawn from the scores when the video is built, so a score fixed later updates every graphic after it.

## Run it

There is no build step.

```
npm start              # serves the folder at http://localhost:8766
npm test               # scoring, graphics data and camera zoom rules
npm run test:app       # full walk through in a browser with a fake camera (needs Playwright and ffmpeg)
npm run test:taps      # touch screen sweep: every choice works with one tap
npm run test:zoom      # the camera starts on the standard lens, never goes wider, and zooms while recording
npm run test:tracer    # the shot tracer: three taps, matching the ball, the line in the built video (needs ffmpeg)
npm run test:voice     # voice only intro and closing
npm run test:login     # sign in, with the account service stood in for
npm run test:crew      # the front door, the switch, and a Crew event from setup to the timeline
npm run test:captions  # captions from speech (needs espeak-ng and a connection for the speech model)
```

The camera only works on `https` or `localhost`.

## Files

| File | What it does |
| --- | --- |
| `js/engine.js` | Scoring rules for every format and the data behind each graphic. No DOM, fully tested. |
| `js/graphics.js` | Draws the scoreboard and cards on a canvas. Used by the previews and by the export, so they match. |
| `js/capture.js` | The in-app camera, its zoom and the recorder. |
| `js/settings.js` | Version history and the Help Center guides. |
| `js/courses.js` | Course lookup from OpenGolfAPI. |
| `js/captions.js` | Captions written from the sound, on the device. |
| `js/account.js` | Sign in. |
| `js/export.js` | Builds the MP4 with [Mediabunny](https://mediabunny.dev) (WebCodecs). |
| `js/music.js` | Eight built-in tracks (drums and bass first), made by code on the device (no audio files), plus decoding of the user's own file. |
| `js/store.js` | Rounds in localStorage, clips in IndexedDB. |
| `js/app.js` | The screens. |
| `crew/` | The Crew workspace: `js/app.js` (screens), `js/formats.js` (formats, rules, task lists), `js/scoring.js` (standings for every format), `js/store.js`, `js/log.js`, and `crew.css`. Every class starts with `c-`. |
| `sw.js` | Lets the app open with no signal. |
| `vendor/` | Mediabunny 1.66.5 and its AAC encoder (MPL-2.0), copied in so the app has no install step. |

## Known limits

- Camera quality in a web app is set by the browser, and on iPhone it is lower than the Camera app. For the best picture today, film in the Camera app and use **Upload Video**. A native iPhone build (Capacitor) is the plan once the design is settled.
- The shot tracer is made by hand in the Studio with three taps (the ball, where it lands, the top of the flight). The app finds the hit by its sound but does not track the ball.
- Rounds and clips live on one device. The account signs you in and nothing is synced.
