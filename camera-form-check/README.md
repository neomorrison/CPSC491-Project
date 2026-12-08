# Live push-up form check

A web page that watches a push-up through the camera and shows each form cue in red or green
while you move. It counts reps. It is a first version: see "Known limits".

It is separate from the app's squat form check (`app/src/screens/FormCheckScreen.tsx`), which
checks an uploaded video. Nothing in the app links to this page yet.

## Run it

    cd camera-form-check
    node pushup.test.mjs          # logic tests, prints "pushup.js: all checks passed"
    python3 -m http.server 8000   # then open http://localhost:8000/pushup.html

The camera only works on localhost or HTTPS. The page needs internet to download the pose
model from Google. The video never leaves the browser and nothing is saved.

## What is on the page

- Push-up: Normal, Wide grip, Diamond.
- Camera view: Side (depth, lockout, body line, legs, head) or Front (hand spacing, fingers,
  elbows, depth, shoulders level, hands centered). Wide grip and Diamond look the same from
  the side, so the Front view is what checks the hands.
- Show: Camera, or Demo figure. The demo is a stick figure doing the push-up, with switches
  that make one mistake at a time. It shows the start position and the full range of motion.
- Record, then End and review: replays the set with the lines and cues. Nothing is stored.
- Show numbers: prints the measured angles on the picture, for tuning.

## Files

- `pushup.html`: the page (camera, drawing, controls).
- `pushup.js`: the measuring and the cue rules, with no page code, so it can be tested.
- `pushup.fake.js`: the demo figure.
- `pushup.test.mjs`: logic tests.
- `cues/`: optional pictures for the cues. See `cues/README.txt`.
- `lib/`: MediaPipe Tasks Vision (pose model runner) and the Inter font.

## How it decides

1. MediaPipe Pose Landmarker gives 33 body points for each video frame.
2. `measureSide` / `measureFront` turn them into a few numbers (elbow angle, body line, hand
   spacing in shoulder widths, and so on).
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
- Push-up only. No squat, no other exercise.
- Tested with logic tests and a few runs on one laptop camera. Not tested on phones.
- It is a form aid, not coaching or medical advice.
