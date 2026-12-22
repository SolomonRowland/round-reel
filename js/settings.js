// What the Settings pages list: what each release changed, and the Help Center guides.

/** Newest first. Plain lines a golfer would care about. */
export const CHANGES = [
  [43, 'December 22, 2026', [
    'The camera starts on the standard 1× lens every time, and the wider 0.5 lens can no longer be used.',
    'Zoom while you film: tap 2×, 3× or 5× on the picture, or spread two fingers, before a clip or while it records.',
    'New filming page: who is hitting sits at the top, and a Saved card after each clip has Redo, Wrong Player, Highlight and notes. Turn the phone sideways and the picture sits beside the buttons.',
    'Note the distance and the club for a shot and they show on the scoreboard. With your club distances in Settings, the app points out the club.',
    'Settings has a page for each section, and the Help Center has guides, with a Shot Tracer guide.',
    'The Rounds and Studio tabs show the course, the game and where each round stands.',
    'Every delete asks first, with Cancel and Delete.',
    'Fixed: the scorecard was empty for a round that started on a hole other than 1.',
  ]],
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

/**
 * The Help Center. Each topic is its own page: `steps` is a numbered walk through (a short name for
 * the step, then what to do), `tips` are short pointers, and `qa` is questions with their answers as
 * short paragraphs. Button names are written the way they read in the app.
 */
export const HELP = [
  {
    id: 'start', title: 'Make Your First Video', blurb: 'From the first tee to a video saved on your phone',
    steps: [
      ['Start a round', 'On the Rounds tab, tap Create A Video. After your first round the button reads Start A New Round.'],
      ['Pick the game and the players', 'Choose the format and type each player\u2019s name. To have par and distance fill in by themselves, find your course on the same page. Then tap Next: Video Layout.'],
      ['Pick the look', 'Choose landscape or portrait, a scoreboard style and your colors. The picture at the top shows what you will get. Tap Start Filming.'],
      ['Film each shot', 'Tap Turn On Camera. Tap the player who is hitting, then the red button to start and again to stop. Each clip is saved under that player.'],
      ['Score the hole', 'Under Scores, set each score with \u2212 and +, then tap Finish Hole. The scorecard for that hole plays in your video.'],
      ['Build the video', 'After the last hole tap Finish The Round, then Review And Export The Video. In the Studio tap Build The Video, and when it is done, Save To This Phone.'],
    ],
    qa: [
      ['What do I need?', ['A phone with Safari or Chrome and some free space. Clips are large, and a full round can take a few GB until you build the video and delete the round.', 'You do not need a signal on the course once the app has been opened. Finding a course, signing in and writing captions for the first time do need one.']],
      ['Can I stop and carry on later?', ['Yes. Everything is saved as you go. Open the Rounds tab and tap Continue Filming.', 'You can also end early with End The Round Here. The final scorecard then covers the holes you played.']],
      ['How do I put Round Reel on my Home Screen?', ['In Safari, tap the Share button, then Add to Home Screen. It then opens full screen like any other app, and the phone is less likely to clear its saved clips.']],
    ],
  },
  {
    id: 'film', title: 'Filming A Round', blurb: 'The right player, zoom, notes, extras and the start timer',
    qa: [
      ['How do I film for the right player?', ['Under Who Is Hitting, tap the player before you record. The scoreboard on the video marks that player and counts the shot for them.', 'If a clip went under the wrong name, tap Wrong Player on the Saved card right after it and pick the right one. It can also be changed later in the Studio.']],
      ['How do I zoom?', ['1× is the phone\u2019s standard lens, and the camera starts there every time. Tap 2×, 3× or 5× on the picture, or spread two fingers on it. You can zoom before a clip or while it records.', 'The wider 0.5 lens is not used. There is a slider under Camera Settings as well.']],
      ['Which way do I hold the phone?', ['Sideways for a landscape video and upright for a portrait one. When the phone is the wrong way round, a yellow note on the picture says so.', 'Held sideways, the picture fills the left of the screen and the buttons sit on the right.']],
      ['What is the Saved card?', ['After each clip it shows what was saved and for whom. Redo deletes the take so you can film it again. Wrong Player moves it to someone else. Highlight marks it with a star. Add Note keeps a few words with the clip, such as Fairway or Long putt.']],
      ['How do I show the distance and the club?', ['Open Shot Details before you record. Type the distance to the pin and tap the club. They show on the scoreboard for that shot only.', 'With your club distances filled in under Settings, My Golf, the app points out the club for the distance.']],
      ['What is an Extra?', ['A clip that is not a golf shot: a walk, a reaction, the view. Tap Extra under Who Is Hitting. It plays with no scoreboard and does not count as a shot.', 'After a hole\u2019s scorecard you can add more with Film An Extra.']],
      ['How do I film myself?', ['Open Camera Settings and pick a Start Timer. Tap the red button, walk to the ball, and the clip starts after beep, beep, ding.']],
      ['Can I use a video I already filmed?', ['Yes. Tap Upload Video at the bottom of the filming page and pick it from your phone. It goes on the hole and the player that are selected.']],
      ['Can I film an intro or a closing?', ['Yes. On the opening screen tap Film An Intro First. After the round tap Film A Closing Video Or Voice, and the final scorecard plays over it. Both can be your voice only.']],
    ],
  },
  {
    id: 'tracer', title: 'Shot Tracer Guide', blurb: 'Draw the ball\u2019s flight on any shot, step by step',
    steps: [
      ['Open the shot', 'Open the round on the Studio tab and tap the shot in the timeline.'],
      ['Find the hit', 'Play the clip and pause it on the moment the club meets the ball.'],
      ['Tap Draw The Tracer', 'It is in the Ball Tracer box. The picture gets an outline to show it is ready for your finger.'],
      ['Trace the flight', 'Put your finger on the ball and drag along its path to where it lands, in one go. It does not have to be neat. The app turns it into a smooth arc.'],
      ['Watch it', 'Play the clip. The line starts on the moment you paused on and flies along your path.'],
      ['Fine tune', 'Move Time In The Air until the line lands when the ball does. Pick a color. Draw It Again starts over, and Remove takes the tracer off.'],
    ],
    tips: [
      'Film from behind the player, looking down the line of the shot, and keep the phone still. Leaning it on the bag or the cart works well.',
      'Leave sky above the player so the ball has room to climb.',
      'Do not zoom or move the phone while the ball is in the air. The line is drawn on the picture, so it would drift off the ball.',
      'One color is used for every tracer in a video. White or yellow stands out against trees, and black or red against a bright sky.',
    ],
    qa: [
      ['The tracer is missing from my video', ['Tracers have to be on for that video. Open a traced shot in the Studio. If it says tracers are turned off, tap Turn Tracers On, then build the video again.']],
      ['Does the app find the ball by itself?', ['No. You draw the path with one drag, which takes a few seconds, and the line ends exactly where you want it.']],
      ['Can I trace a chip or a putt?', ['Yes. Drag from the ball to where it stops and set a short Time In The Air.']],
      ['Can I change a tracer later?', ['Yes, until you delete the round. Open the shot in the Studio, change it, and build the video again.']],
    ],
  },
  {
    id: 'score', title: 'Scores, Games And Handicaps', blurb: 'Entering scores, the games it can score, and strokes',
    qa: [
      ['How do I enter scores?', ['On the filming page, under Scores, each player starts on par. Use \u2212 and + to set what they made, then tap Finish Hole. The scoreboard for the next hole updates by itself.']],
      ['Can I fix a score after the round?', ['Yes. Open the round in the Studio, tap anything on that hole in the timeline, and change the score. Every scoreboard after it updates.']],
      ['Which games can it score?', ['Stroke Play, Match Play, Best Ball, Scramble, Shamble, Alternate Shot, Skins, Stableford and Modified Stableford, for single players or teams.', 'Custom lets you design your own game: strokes to par, points, holes won or skins.']],
      ['How do handicaps work?', ['Turn on Use Handicaps on the Format And Players page. Head Start takes strokes off the higher handicap player\u2019s total. Stroke Holes gives those strokes on the hardest holes instead.', 'Your own handicap comes from Settings, My Golf. Scramble and other one ball team games do not use handicaps.']],
      ['How does a scramble count shots?', ['The team plays one ball, so when teammates hit from the same spot it stays on one stroke. It moves to the next stroke by itself when a player hits again. If the number is wrong for the next clip, fix it with \u2212 and +.']],
      ['Can I start on a hole other than 1?', ['Yes. When you pick your course, choose the Starting Hole. A nine hole round that starts on 10 plays 10 to 18, and the scorecard shows those holes.']],
    ],
  },
  {
    id: 'course', title: 'Courses', blurb: 'Finding your course, tees, and fixing a hole',
    qa: [
      ['How do I find my course?', ['On the Format And Players page, type the course name and tap Search, or tap Find Courses Near Me. Tap your course, pick your tees and the hole you start on, and tap Use This Course.', 'The par and distance of each hole then show on the video scoreboard. You do not have to type them.']],
      ['My course does not come up', ['Search with one word from its name, such as Edgebrook, and leave out the town and words like golf club. Find Courses Near Me works when you are at the course.', 'If it is still missing, tap Enter The Holes By Hand, or set par and yards for each hole as you film.']],
      ['A par or a distance is wrong', ['Tap Something Wrong? Fix A Hole on the Format And Players page, or open the Hole box on the filming page and change it there. Put The Course\u2019s Numbers Back undoes your changes.']],
      ['Where does the course data come from?', ['From OpenGolfAPI, a free public list of about 16,800 courses in the United States, built on OpenStreetMap. Nearly all have par and tee ratings. Some are missing the distance for a few holes, and you can type those in.']],
    ],
  },
  {
    id: 'look', title: 'Video Layouts And Music', blurb: 'Scoreboard styles, colors, photos and music',
    qa: [
      ['How do I change how the video looks?', ['On the Video Layout page, when you set up a round: orientation, scoreboard style, position, colors, lettering, icon, and what shows on the video. The picture at the top changes as you tap, and the buttons under it show the opening, play, hole end, final and winner screens.']],
      ['Can I save a look and use it again?', ['Yes. Name it under Save This Layout, or make one on the Layouts tab. Saved layouts show as buttons at the top of the Video Layout page.']],
      ['How do I add music?', ['Turn on Background Music on the Video Layout page or in the Studio. Tap play to hear a track and Choose to use it, or tap Use My Own Music File. Music is added when the video is built, never while filming.', 'In the Studio, Music On This Part sets how loud it is for the part picked in the timeline. Songs from Spotify or Apple Music cannot be used, because those apps do not allow it.']],
      ['How do I put player photos on the video?', ['On the Format And Players page, tap a player\u2019s circle to pick or take a photo, then move and zoom it to fit. Photos can show on the scoreboard and on the opening and final cards.']],
    ],
  },
  {
    id: 'sound', title: 'Captions, Voice And Microphones', blurb: 'Words on screen, voice only recordings, external microphones',
    qa: [
      ['How do captions work?', ['Turn on Captions in the video layout, or in the Studio. In the Studio tap Write Captions From The Sound. The app listens to every clip on your phone and writes down what is said. Nothing is uploaded.', 'The first time, it downloads a speech model of about 45 MB, so use Wi-Fi. It works in English. Tap any clip to fix a word it got wrong, one caption per line.']],
      ['Can I record my voice without filming?', ['Yes, for the intro and the closing. On the opening screen tap Film An Intro First, then Record Voice Only. The opening card stays on screen while you talk.', 'For the closing, tap Film A Closing Video Or Voice after the round, then Record Voice Only. The final scorecard plays while you talk.']],
      ['How do I use an external microphone?', ['Plug it in or pair it over Bluetooth. Most phones switch to it by themselves. To be sure, open Settings, Microphone, tap Find Microphones and choose it.']],
    ],
  },
  {
    id: 'save', title: 'Building And Saving The Video', blurb: 'Trim clips, build the video and save it to your phone',
    qa: [
      ['How do I build and save the video?', ['Open the round on the Studio tab and tap Build The Video. Keep Round Reel open and on screen while it works.', 'Then tap Save To This Phone and choose Save Video, which puts it in your Photos. On a computer, tap Download The File.']],
      ['How long does building take?', ['On a recent phone, about as long as the video runs, sometimes less. Smaller, Faster makes a 720p file in roughly half the time.']],
      ['How do I trim or delete a clip?', ['Tap the clip in the Studio timeline. Drag Start and End to trim it, or tap Delete This Clip.']],
      ['Can I build the video again?', ['Yes, as often as you like while the round is on the phone. Change a score, a trim, the music or a tracer, and build again.']],
      ['Where are my clips kept?', ['On this phone only, inside Round Reel\u2019s own storage. Nothing is uploaded, and clips are not in your Photos until you build and save the video.', 'Build your video within a few days of filming, then delete the round on the Rounds tab to get the space back.']],
      ['What kind of file do I get?', ['Safari on iPhone makes an MP4, which plays everywhere. A few other browsers make a WebM file instead.']],
    ],
  },
  {
    id: 'account', title: 'Account, Updates And Storage', blurb: 'Signing in, the newest version and free space',
    qa: [
      ['How do I get the newest version?', ['Open Settings, Version History, and tap Update App. You need a signal for this. Your rounds and clips are not touched.']],
      ['What does signing out do?', ['It only signs you out. Your rounds and clips stay on this phone. You need a signal to sign back in. Sign Out is under Settings, Profile And Account.']],
      ['Do my rounds follow me to another phone?', ['No. Rounds and clips stay on the phone that filmed them. Your account signs you in and nothing more.']],
      ['How do I free up space?', ['Save your finished video, then delete the round on the Rounds tab. Settings, Storage shows how much room Round Reel is using.']],
    ],
  },
  {
    id: 'fix', title: 'Something Not Working?', blurb: 'Camera, sound, space and building problems',
    qa: [
      ['The camera will not turn on', ['The camera needs permission. In iPhone Settings, open Safari, then Camera, and choose Allow. Then reopen Round Reel.']],
      ['The picture looks zoomed in or cut off', ['Look at the zoom buttons on the picture. 1× is the standard lens, and that is where the camera starts.', 'If a yellow note says to turn the phone, the phone is held the other way from the video\u2019s shape, so the edges are being cut off.']],
      ['There is no sound on my clips', ['The phone asks for the microphone along with the camera. Allow it in iPhone Settings, under Safari, then Microphone. If you chose an external microphone, check it under Settings, Microphone.']],
      ['A clip went under the wrong player', ['Right after filming, tap Wrong Player on the Saved card. Later, open the clip in the Studio and pick the player under Who Hit This Shot.']],
      ['The app says it is out of room', ['Save any finished video, then delete rounds you no longer need on the Rounds tab. Clips are the big part.']],
      ['Building the video stops or fails', ['Keep Round Reel open and on screen until it finishes. If the phone is short on space or memory, close other apps, pick Smaller, Faster and build again.']],
    ],
  },
];
