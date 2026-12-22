// What the Settings page lists: the clubs in a bag, what each release changed, and the help answers.

/** Clubs in bag order. `d` is a typical distance in yards, shown as a hint in the empty box. */
export const CLUBS = [
  ['driver', 'Driver', 230], ['3w', '3 Wood', 210], ['5w', '5 Wood', 195], ['hy', 'Hybrid', 185],
  ['4i', '4 Iron', 175], ['5i', '5 Iron', 165], ['6i', '6 Iron', 155], ['7i', '7 Iron', 145],
  ['8i', '8 Iron', 135], ['9i', '9 Iron', 125], ['pw', 'Pitching Wedge', 110], ['gw', 'Gap Wedge', 95],
  ['sw', 'Sand Wedge', 80], ['lw', 'Lob Wedge', 65],
];

/** Newest first. One or two plain lines a golfer would care about. */
export const CHANGES = [
  [42, 'December 22, 2026', ['Captions: the app listens to your clips and puts what is said on the video as words. Switch it on in the layout or the Studio.', 'Tracer colors: black, white, red, blue, green, yellow, orange and pink.']],
  [41, 'December 22, 2026', ['Voice only recording for the intro and the closing: talk while the opening card or the final scorecard is on screen.', 'Choose an external microphone in Settings.']],
  [40, 'December 22, 2026', ['Settings page: your profile, your golf, light or dark appearance, help and version history.', 'New rounds start with your name and handicap as Player 1.', 'Simpler course pick: choose the course, tees and starting hole. The par and distance go on the video by themselves.']],
  [39, 'December 22, 2026', ['Pick your tees for a course, and fix any hole that was filled in wrong.']],
  [38, 'December 22, 2026', ['Sign in is switched on.']],
  [37, 'December 2026', ['New app icon: a golf flag that is also a play button.']],
  [36, 'December 2026', ['Sign in page added.', 'Course lookup: pick a course and the holes fill themselves in.']],
  [35, 'December 2026', ['Draw a ball tracer by hand in the Studio.', 'Handicaps: a head start, or strokes on the hardest holes.']],
  [34, 'December 2026', ['Scramble counts teammates\u2019 hits as one stroke.', 'Every format checked against how the game is really scored.']],
  [33, 'December 2026', ['Rounds, Layouts and Studio tabs.', 'Videos end with the full scorecard, then the winner.']],
];

/** Question, then the answer as short paragraphs. */
export const HELP = [
  ['How do I make a video?', ['Tap Create A Video on the Rounds tab. Pick the format and players, then the video layout.', 'On the course, pick who is hitting and tap the red button to film each shot. Enter the scores when the hole is done and tap Finish Hole.', 'After the last hole, open the round in the Studio tab and tap Build Video. Save it to your phone from there.']],
  ['Where are my clips kept?', ['On this phone only, inside Round Reel\u2019s own storage. Nothing is uploaded, and clips are not in your Photos until you build and save the video.', 'Build your video within a few days of filming, then delete the round to get the space back.']],
  ['How do I put Round Reel on my Home Screen?', ['In Safari, tap the Share button, then Add to Home Screen. It then opens full screen like any other app, and the phone is less likely to clear its saved clips.']],
  ['How do I get the newest version?', ['Open Settings and tap Update App under Version. You need a signal for this. Your rounds and clips are not touched.']],
  ['How do I find my course?', ['On the Format And Players page, type the course name and tap Search, or tap Find Courses Near Me. Tap your course, pick your tees and the hole you start on, and tap Use This Course. The par and distance of each hole then show on the video scoreboard.', 'If a par or distance is wrong, tap Something Wrong? Fix A Hole, or change it while you film.']],
  ['How do handicaps work?', ['Turn on Use Handicaps on the Format And Players page. Head Start takes strokes off the higher handicap player\u2019s total. Stroke Holes gives those strokes on the hardest holes instead.', 'Your own handicap comes from Settings. Scramble and other one ball team games do not use handicaps.']],
  ['How do I add a ball tracer?', ['Open the round in the Studio, tap the shot, and pause on the moment the ball is hit. Tap Draw The Tracer and drag from the ball to where it lands.', 'The app smooths your line into a clean arc, and you can pick its color. It works best when the phone was held still.']],
  ['Can I record my voice without filming?', ['Yes, for the intro and the closing. On the opening screen tap Film An Intro, then Record Voice Only. The opening card stays on screen while you talk.', 'For the closing, tap Film A Closing Video Or Voice after the round, then Record Voice Only. The final scorecard plays while you talk.']],
  ['How do I use an external microphone?', ['Plug it in or pair it over Bluetooth. Most phones switch to it by themselves. To be sure, open Settings, tap Find Microphones and choose it.']],
  ['How do captions work?', ['Turn on Captions in the video layout, or in the Studio. In the Studio tap Write Captions From The Sound. The app listens to every clip on your phone and writes down what is said. Nothing is uploaded.', 'The first time, it downloads a speech model of about 45 MB, so use Wi-Fi. It works in English. Tap any clip to fix a word it got wrong, one caption per line.']],
  ['Can I fix a score after the round?', ['Yes. Open the round in the Studio, tap that hole, and change the score. Every scoreboard after it updates.']],
  ['The camera will not turn on', ['The camera needs permission. In iPhone Settings, open Safari, then Camera, and choose Allow. Then reopen Round Reel.']],
  ['What does signing out do?', ['It only signs you out. Your rounds and clips stay on this phone. You need a signal to sign back in.']],
];
