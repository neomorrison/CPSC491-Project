# Live push-up form check

A page that watches a push-up through the phone's camera and shows each form cue in red or green
while you move. It counts reps. It is a first version: see "Known limits".

In the app it is Workouts > "Live form check (push-ups)". The app shows this page inside its own
screen (`app/src/screens/LiveFormCheckScreen.tsx` on phones, `LiveFormCheckScreen.web.tsx` on the
web), because the pose model is a web library. It is separate from the squat form check
(`app/src/screens/FormCheckScreen.tsx`), which checks an uploaded video.

`.github/workflows/pages.yml` publishes this folder next to the web app, at
https://neomorrison.github.io/CPSC491-Project/form-check/pushup.html.

## Run it

    cd camera-form-check
    node pushup.test.mjs          # logic tests, prints "pushup.js: all checks passed"
    python3 -m http.server 8000   # then open http://localhost:8000/pushup.html

On some Windows computers Python serves `.mjs` files as plain text, and the camera then stops at
"needs the internet to get ready". Any other static server works, or use this one:

    python -c "import http.server as h; h.SimpleHTTPRequestHandler.extensions_map['.mjs']='text/javascript'; h.test(h.SimpleHTTPRequestHandler, port=8000)"

The camera only works on localhost or HTTPS. The page needs internet to download the pose
model from Google. The video never leaves the device and nothing is saved.

To make the app use your copy, start it with
`EXPO_PUBLIC_FORM_CHECK_URL=http://localhost:8000/pushup.html`.

Options in the address:

- `?app=1`: for inside the app. Leaves out the page's own header.
- `?demo=side` or `?demo=front`: opens on the demo figure.

## What is on the page

It is one phone-wide column at every window size. On a phone held sideways the picture takes the
height and the rest sits next to it.

- Setup (tap to open): push-up type (Normal, Wide grip, Diamond), camera view, camera or demo
  figure, and Show numbers.
  - Side view checks depth, lockout, body line, legs and head. Front view checks hand spacing,
    fingers, elbows, depth, level shoulders and centered hands. Wide grip and Diamond look the
    same from the side, so the Front view is what checks the hands.
  - Show numbers lists the measured values under the cues, for tuning. They are also drawn on the
    picture in full screen and in recordings.
- The camera picture with the body lines and the rep count. It opens the front camera, drawn like
  a mirror. The flip button shows when there is a second camera.
- The cue list under it. Full screen and recordings have the cues in a panel next to the picture
  instead, so they never cover the body.
- Demo figure: a stick figure doing the push-up, with switches that make one mistake at a time.
- Record, then End and review: replays the set with the lines and cues. Nothing is stored.

## Files

- `pushup.html`: the page (camera, drawing, controls).
- `pushup.js`: the measuring and the cue rules, with no page code, so it can be tested.
- `pushup.fake.js`: the demo figure.
- `pushup.test.mjs`: logic tests.
- `cues/`: optional pictures for the cues. See `cues/README.txt`.
- `lib/`: MediaPipe Tasks Vision (pose model runner) and the Inter font.

When you change `pushup.js` or `pushup.fake.js`, raise `VERSION` in `pushup.js`, and `PAGE_VERSION`
and the two `?v=` numbers in `pushup.html`. The page says so if they don't match.

## Talking to the app

- The page sends `{"from":"form-check","type":"..."}` with the type `ready`, `camera-on` or
  `camera-problem`. `app/src/lib/liveFormCheck.ts` reads it.
- The app turns the camera off with `window.ascendStopCamera()`, or by posting the message
  `ascend-stop-camera` from the page around it. Leaving the page turns it off too.

## How it decides

1. MediaPipe Pose Landmarker gives 33 body points for each video frame.
2. `measureSide` / `measureFront` turn them into a few numbers (elbow angle, body line, hand
   spacing in shoulder widths, and so on). They use the real size of the picture, so an upright
   and a sideways phone measure the same.
3. Nothing is judged until the body is in a push-up position:
   - Side view: shoulder, elbow, wrist, hip and a knee or ankle are inside the picture, the
     body is side on and within 45 degrees of flat, and the hand is below the shoulder,
     elbow and hip.
   - Front view: both arms are in the picture, hands below the elbows and shoulders.
   The message on the picture says which of these is missing.
4. A rep is elbow angle (side) or shoulder height (front) going down past one line and back
   up past another. Each cue is a range on one number, checked at the bottom, at the top, or
   all the time. The ranges are near the top of `PLANS` in `pushup.js`.

## Known limits

- The cue ranges are loose on purpose and have not been tuned on enough real push-ups.
- Front view can count a rep and show "Chest close to the floor" in green when the chest did
  not go down. The front view judges depth from shoulder height over the hands, which is rough.
- The pose model guesses body parts it cannot see. Bad light, loose clothes or a camera that
  is too close give wrong readings.
- The picture has to be the right way up. If the phone is on its side but the page stays upright
  (rotation lock, or inside the phone app, which is upright only), nothing is counted.
- Push-up only. No squat, no other exercise.
- It is a form aid, not coaching or medical advice.

## What has been tested

- `pushup.test.mjs`, including the same body in upright and sideways pictures.
- The page in desktop Chromium set to phone sizes (320 to 430 wide, and 844 x 390), with
  Chromium's fake camera and with a made-up upright camera picture: starting, turning, flipping,
  recording (webm and mp4), review, full screen, and the camera, permission and internet messages.
- An earlier version had a few runs on one laptop camera.
- This version has not been tried on a real iPhone or Android phone yet.
