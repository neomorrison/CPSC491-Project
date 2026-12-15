// node pushup.test.mjs
import assert from "node:assert/strict";
import { FormSession, fullText, guessView, measure, measureFront, measureSide, passes, PLANS, summaryLines } from "./pushup.js";
import { fakeAt, fakeFront, fakeSide, FAKE_SIZE, FAULTS } from "./pushup.fake.js";

const { width: W, height: H } = FAKE_SIZE;
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, a + " is not within " + tol + " of " + b);

// ---- measuring, side view ----
let m = measureSide(fakeSide({ depth: 0 }), W, H);
assert.equal(m.side, "left", "uses the side the camera sees better");
near(m.elbow, 170, 1);
near(m.bodyLine, 180, 1);
near(m.neck, 180, 2);
near(m.knee, 180, 2);

m = measureSide(fakeSide({ depth: 1, bottomElbow: 85 }), W, H);
near(m.elbow, 85, 1);

assert.ok(measureSide(fakeSide({ depth: 0.5, sag: 0.22 }), W, H).bodyLine < 145, "sagging hips bend the body line");
assert.ok(measureSide(fakeSide({ depth: 0.5, sag: -0.22 }), W, H).bodyLine < 145, "piked hips bend it too");
assert.ok(measureSide(fakeSide({ depth: 0.5, sag: 0.08 }), W, H).bodyLine > 145, "a moderate dip is allowed");
assert.ok(measureSide(fakeSide({ kneeBend: 0.15 }), W, H).knee < 140, "bent knees are seen");
assert.ok(measureSide(fakeSide({ kneeBend: 0.08 }), W, H).knee > 140, "slightly soft knees are allowed");
assert.ok(measureSide(fakeSide({ headDrop: 120 }), W, H).neck < 125, "a hanging head is seen");
assert.ok(measureSide(fakeSide({ headDrop: 60 }), W, H).neck > 125, "a head that dips a little is allowed");
assert.equal(measureSide([], W, H), null);

// a point the camera can't see gives null, not a made-up number
let hidden = fakeSide({ depth: 0 });
hidden[13].visibility = 0.1;
hidden[14].visibility = 0.1;
assert.equal(measureSide(hidden, W, H).elbow, null);

// ---- measuring, front view ----
m = measureFront(fakeFront({ height: 1.4, handWidth: 1.3, elbowWidth: 1.5, handTurn: 0.05 }), W, H);
near(m.height, 1.4, 0.01);
near(m.handWidth, 1.3, 0.01);
near(m.elbowWidth, 1.5, 0.01);
near(m.handTurn, 0.05, 0.005);
near(m.shoulderTilt, 0, 0.001);
near(m.handsOffCenter, 0, 0.001);
near(measureFront(fakeFront({ tilt: 0.2 }), W, H).shoulderTilt, 0.2, 0.01);
near(measureFront(fakeFront({ offCenter: 0.3 }), W, H).handsOffCenter, 0.3, 0.01);
near(measureFront(fakeFront({ handWidth: 2, elbowWidth: 2 }), W, H).elbowOverWrist, 0, 0.01);
assert.ok(measureFront(fakeFront({ handWidth: 0.3, handTurn: 0.12 }), W, H).diamondGap < 0.3, "hands together read as a diamond");
assert.ok(measureFront(fakeFront({ handWidth: 1.3 }), W, H).diamondGap > 1, "hands apart do not");
// the same pose twice as far from the camera reads the same
const far = fakeFront({ height: 1.2, handWidth: 1.8 }).map((l) => ({ ...l, x: 0.5 + (l.x - 0.5) / 2, y: 0.5 + (l.y - 0.5) / 2 }));
near(measureFront(far, W, H).handWidth, 1.8, 0.01);
near(measureFront(far, W, H).height, 1.2, 0.01);

assert.equal(measure("front", fakeFront(), W, H).view, "front");
assert.equal(measure("side", fakeSide(), W, H).view, "side");

// ---- which way the camera is looking ----
assert.equal(guessView(fakeSide({ depth: 0.3 }), W, H), "side");
assert.equal(guessView(fakeFront(), W, H), "front");
assert.equal(guessView([], W, H), null);

// ---- upright and sideways pictures ----
// The same body, the same size in pixels, filmed with the phone upright (720 x 1280) and on its side
// (1280 x 720). Body points come as a share of the picture, so this only works out if the width and
// height are used the right way round.
const inPicture = (lm, width, height) =>
  lm.map((l) => ({ ...l, x: (l.x * W * 0.5 + (width - W * 0.5) / 2) / width, y: (l.y * H * 0.5 + (height - H * 0.5) / 2) / height }));
const sameMeasures = (view, lm, label) => {
  const upright = measure(view, inPicture(lm, 720, 1280), 720, 1280);
  const sideways = measure(view, inPicture(lm, 1280, 720), 1280, 720);
  assert.equal(upright.inPosition, true, label + " is in position in an upright picture");
  for (const [key, value] of Object.entries(sideways)) {
    if (typeof value === "number") near(upright[key], value, 1e-6);
    else assert.equal(upright[key], value, label + ": " + key);
  }
  assert.equal(guessView(inPicture(lm, 720, 1280), 720, 1280), view, label + ": the view is guessed from an upright picture");
  assert.equal(guessView(inPicture(lm, 1280, 720), 1280, 720), view);
};
for (const depth of [0, 0.5, 1]) {
  sameMeasures("side", fakeSide({ depth }), "side view at depth " + depth);
  sameMeasures("side", fakeSide({ depth, sag: 0.1, headDrop: 60 }), "sagging side view at depth " + depth);
}
for (const height of [1.4, 0.9, 0.45]) sameMeasures("front", fakeFront({ height, handWidth: 1.3, elbowWidth: 1.8 }), "front view at height " + height);
near(measure("side", inPicture(fakeSide({ depth: 1, bottomElbow: 85 }), 720, 1280), 720, 1280).elbow, 85, 1);

// and a whole set counts the same in both
for (const [width, height] of [[720, 1280], [1280, 720], [480, 640]]) {
  for (const view of ["side", "front"]) {
    const set = new FormSession("normal", view);
    for (let i = 0; i <= 9 * 30; i++) {
      const lm = fakeAt(view, "normal", i / 30).map((l) => ({ ...l, x: (l.x * W * 0.35 + (width - W * 0.35) / 2) / width, y: (l.y * H * 0.35 + (height - H * 0.35) / 2) / height }));
      set.update(measure(view, lm, width, height));
    }
    assert.equal(set.reps.length, 3, view + " view, " + width + " x " + height + ": three reps");
    assert.ok(summaryLines(set.summary()).every((l) => l.good !== false), view + " view, " + width + " x " + height + ": a clean set is all green");
  }
}

// ---- cue ranges ----
assert.equal(passes({ max: 95 }, 90), true);
assert.equal(passes({ max: 95 }, 100), false);
assert.equal(passes({ min: 1, max: 1.6 }, 1.3), true);
assert.equal(passes({ min: 1, max: 1.6 }, 1.7), false);
assert.equal(passes({ max: 95 }, null), false, "a number the camera couldn't read fails");

// every cue has what the page needs
for (const [variant, plan] of Object.entries(PLANS)) {
  for (const view of ["side", "front"]) {
    assert.ok(plan[view].length >= 4, variant + " " + view + " has cues");
    const ids = new Set();
    const sample = view === "side" ? measureSide(fakeSide(), W, H) : measureFront(fakeFront(), W, H);
    for (const cue of plan[view]) {
      assert.ok(cue.id && cue.text && cue.when, "cue is complete: " + JSON.stringify(cue));
      assert.ok(["always", "bottom", "top", "info"].includes(cue.when), cue.id);
      assert.ok(cue.text.length <= 34, cue.id + " text fits on the video: " + cue.text);
      assert.ok(!cue.detail || cue.detail.length <= 40, cue.id + " detail fits on the video");
      assert.ok(!ids.has(cue.id), "duplicate id " + cue.id);
      ids.add(cue.id);
      if (cue.when === "info") {
        assert.ok(cue.detail, cue.id + " says where to look instead");
        continue;
      }
      assert.ok(cue.min !== undefined || cue.max !== undefined, cue.id + " has a range");
      if (cue.when === "bottom") assert.ok(["reach", "hold"].includes(cue.need), cue.id + " says reach or hold");
      assert.ok(cue.measure in sample, cue.id + " uses a number that " + view + " view gives");
    }
  }
}

// ---- the side view cues that were asked for ----
const sideCues = PLANS.normal.side;
assert.ok(!sideCues.some((c) => /sag|pik/i.test(c.text)), "no separate sagging or piking cues");
assert.equal(fullText(sideCues.find((c) => c.id === "side-legs")), "Legs straight (knees locked in extended position)");
assert.equal(sideCues.find((c) => c.id === "side-line").text, "Legs and back in a straight line");
const handNote = sideCues.find((c) => c.id === "side-hands");
assert.equal(handNote.when, "info");
assert.match(handNote.detail, /Switch to Front view/);

// ---- following reps, side view ----
const state = (session, id) => session.cues().find((c) => c.id === id).ok;
const checked = (session) => session.cues().filter((c) => c.ok !== null);

// one smooth rep: top, down to the bottom, back up. Returns the events.
function sideRep(session, options = {}, steps = 15) {
  const events = [];
  for (let i = 0; i <= steps; i++) events.push(session.update(measureSide(fakeSide({ ...options, depth: i / steps }), W, H)));
  for (let i = steps; i >= 0; i--) events.push(session.update(measureSide(fakeSide({ ...options, depth: i / steps }), W, H)));
  return events.filter(Boolean);
}

let s = new FormSession("normal", "side");
assert.ok(checked(s).every((c) => c.ok === false), "every checked cue starts red");
assert.equal(state(s, "side-hands"), null, "the hand position note is neither red nor green");

// holding the top position turns the hold cues green, and the lockout
for (let i = 0; i < 5; i++) s.update(measureSide(fakeSide({ depth: 0 }), W, H));
assert.equal(state(s, "side-line"), true);
assert.equal(state(s, "side-legs"), true);
assert.equal(state(s, "side-lockout"), true);
assert.equal(state(s, "side-depth"), false, "depth stays red until a rep goes low enough");
assert.equal(state(s, "side-hands"), null);

for (let i = 0; i < 5; i++) assert.deepEqual(sideRep(s), ["rep"]);
assert.equal(s.reps.length, 5, "five reps are counted");
let sum = s.summary();
assert.deepEqual(sum.cues.find((c) => c.id === "side-depth"), { id: "side-depth", text: "Chest down to the floor", kind: "reps", passed: 5, of: 5 });
assert.equal(sum.cues.find((c) => c.id === "side-lockout").passed, 5);
assert.equal(sum.cues.find((c) => c.id === "side-line").percent, 100);
assert.deepEqual(summaryLines(sum).find((l) => l.id === "side-hands"), { id: "side-hands", text: "Hand position", result: "Switch to Front view to check", good: null });
assert.equal(summaryLines(sum).find((l) => l.id === "side-legs").text, "Legs straight (knees locked in extended position)");

// a shallow rep is still a rep, but the depth cue stays red for it
s = new FormSession("normal", "side");
sideRep(s, { bottomElbow: 116 });
assert.equal(s.reps.length, 1);
assert.equal(s.summary().cues.find((c) => c.id === "side-depth").passed, 0);
assert.equal(state(s, "side-depth"), false);
// the next good rep turns it green
sideRep(s);
assert.equal(state(s, "side-depth"), true);
assert.equal(s.summary().cues.find((c) => c.id === "side-depth").passed, 1);

// a rep that doesn't lock out still counts, and the lockout cue is red for it
s = new FormSession("normal", "side");
sideRep(s, { topElbow: 137 });
assert.equal(s.reps.length, 1);
assert.equal(s.summary().cues.find((c) => c.id === "side-lockout").passed, 0);

// the arm lines: red on the way down, green once deep enough, and the lockout cue doesn't hold them red at the bottom
s = new FormSession("normal", "side");
for (let i = 0; i < 5; i++) s.update(measureSide(fakeSide({ depth: 0 }), W, H));
assert.equal(s.parts().arm, false, "before the first rep the depth cue is still red");
for (let i = 0; i <= 10; i++) s.update(measureSide(fakeSide({ depth: (i / 10) * 0.6 }), W, H));
assert.equal(s.parts().arm, false, "not deep enough yet");
s.update(measureSide(fakeSide({ depth: 1 }), W, H));
assert.equal(state(s, "side-lockout"), false);
assert.equal(s.parts().arm, true, "deep enough: the arms go green even though the lockout cue is red");
for (let i = 10; i >= 0; i--) s.update(measureSide(fakeSide({ depth: i / 10 }), W, H));
assert.equal(s.parts().arm, true, "locked out at the top after a full rep");

// a tiny dip is not a rep
s = new FormSession("normal", "side");
sideRep(s, { bottomElbow: 140 });
assert.equal(s.reps.length, 0);

// the depth cue goes back to red at the start of each new rep
s = new FormSession("normal", "side");
sideRep(s);
assert.equal(state(s, "side-depth"), true, "stays green after the rep");
s.update(measureSide(fakeSide({ depth: 0.6 }), W, H)); // on the way down again, not deep enough yet
assert.equal(state(s, "side-depth"), false);

// letting the body bend turns the straight line cue red, fixing it turns it green again
s = new FormSession("normal", "side");
for (let i = 0; i < 5; i++) s.update(measureSide(fakeSide({ depth: 0 }), W, H));
assert.equal(state(s, "side-line"), true);
for (let i = 0; i < 11; i++) s.update(measureSide(fakeSide({ depth: 0, sag: 0.22 }), W, H));
assert.equal(state(s, "side-line"), true, "a short wobble (under 12 frames) doesn't turn it red");
s.update(measureSide(fakeSide({ depth: 0, sag: 0.22 }), W, H));
assert.equal(state(s, "side-line"), false, "held wrong for 12 frames, it turns red");
assert.equal(s.parts().torso, false, "the torso lines go red with it");
assert.equal(s.parts().legs, false, "and the leg lines, since the cue is about both");
for (let i = 0; i < 2; i++) s.update(measureSide(fakeSide({ depth: 0 }), W, H));
assert.equal(state(s, "side-line"), true, "fixing it turns it green within 2 frames");
assert.equal(s.parts().torso, true);
assert.equal(s.parts().legs, true);
assert.equal(s.parts().hands, undefined, "the note colors no lines");

// a body point the camera loses for a while (here the ankle) doesn't turn a green cue red
let lostAnkle = fakeSide({ depth: 0 });
lostAnkle[27].visibility = 0.1;
lostAnkle[28].visibility = 0.1;
assert.equal(measureSide(lostAnkle, W, H).bodyLine, null);
for (let i = 0; i < 40; i++) s.update(measureSide(lostAnkle, W, H));
assert.equal(state(s, "side-line"), true, "the straight line cue keeps its color while the ankle is hidden");
assert.equal(state(s, "side-legs"), true);

// stepping out of the picture turns the hold cues red and counts nothing
for (let i = 0; i < 14; i++) s.update(null);
assert.equal(state(s, "side-line"), true, "a moment out of the picture doesn't turn it red");
s.update(null);
assert.equal(state(s, "side-line"), false, "about half a second out of the picture does");
assert.equal(s.reps.length, 0);

// ---- nothing counts unless the body is in a push-up position ----
// standing up, seen from the side: the demo figure turned on its end
const standing = (opts) => fakeSide(opts).map((l) => ({ ...l, x: 0.5 + (l.y - 0.5) * 0.4, y: 0.5 - (l.x - 0.5) * 1.2 }));
assert.ok(measureSide(fakeSide({ depth: 0 }), W, H).inPosition, "the top of a push-up is in position");
assert.ok(measureSide(fakeSide({ depth: 1 }), W, H).inPosition, "so is the bottom");
assert.ok(measureSide(fakeSide({ depth: 0 }), W, H).lean < 30);
assert.ok(measureSide(standing({ depth: 0 }), W, H).lean > 60, "someone standing leans near 90 degrees");
assert.equal(measureSide(standing({ depth: 0 }), W, H).inPosition, false);

s = new FormSession("normal", "side");
for (let rep = 0; rep < 3; rep++) {
  for (const depth of [0, 0.3, 0.6, 1, 1, 0.6, 0.3, 0]) for (let i = 0; i < 4; i++) s.update(measureSide(standing({ depth }), W, H));
}
assert.equal(s.reps.length, 0, "bending an arm while standing counts no reps");
assert.ok(s.cues().every((c) => c.ok !== true), "and no cue turns green");

// getting up in the middle of a rep: it doesn't count
s = new FormSession("normal", "side");
for (let i = 0; i < 5; i++) s.update(measureSide(fakeSide({ depth: 0 }), W, H));
for (let i = 0; i < 6; i++) s.update(measureSide(fakeSide({ depth: 1 }), W, H));
for (let i = 0; i < 20; i++) s.update(measureSide(standing({ depth: 0 }), W, H));
assert.equal(s.reps.length, 0, "a rep left half way is not counted");
assert.ok(s.cues().every((c) => c.ok !== true), "and the cues go back to red");
sideRep(s);
assert.equal(s.reps.length, 1, "a real rep afterwards still counts");

// a flicker of the elbow number is not a rep
s = new FormSession("normal", "side");
for (let i = 0; i < 5; i++) s.update(measureSide(fakeSide({ depth: 0 }), W, H));
for (let i = 0; i < 2; i++) s.update(measureSide(fakeSide({ depth: 1 }), W, H));
for (let i = 0; i < 5; i++) s.update(measureSide(fakeSide({ depth: 0 }), W, H));
assert.equal(s.reps.length, 0, "two frames at the bottom is a flicker, not a rep");

// Standing close to the camera with only the head and shoulders in the picture. The pose model
// still reports elbows, wrists, hips and ankles, below the bottom edge, and rates them as visible.
const closeUp = (elbowAngle) => {
  const lm = fakeSide({ depth: 0 });
  const put = (i, x, y) => { lm[i] = { x, y, z: 0, visibility: 0.9 }; };
  for (const [side, x] of [[0, 0.3], [1, 0.7]]) {
    put(7 + side, x + (side ? -0.12 : 0.12), 0.45); // ear
    put(11 + side, x, 0.8); // shoulder, in the picture
    put(13 + side, x + (side ? 0.04 : -0.04), 1.2); // elbow, below the picture
    put(15 + side, x + (side ? 0.04 : -0.04) + Math.cos((elbowAngle * Math.PI) / 180) * 0.2, 1.2 + Math.sin((elbowAngle * Math.PI) / 180) * 0.3); // wrist
    put(23 + side, x, 1.7); // hip
    put(25 + side, x, 2.3); // knee
    put(27 + side, x + (side ? 0.9 : -0.9), 1.9); // ankle: a wild guess far off to the side
  }
  return lm;
};
assert.equal(measureSide(closeUp(90), W, H).inPosition, false, "points outside the picture are not seen");
assert.equal(measureSide(closeUp(90), W, H).elbow, null);
s = new FormSession("normal", "side");
for (let rep = 0; rep < 4; rep++) for (const a of [170, 120, 80, 80, 80, 80, 80, 120, 170, 170]) for (let i = 0; i < 3; i++) s.update(measureSide(closeUp(a), W, H));
assert.equal(s.reps.length, 0, "standing close to the camera counts no reps");
assert.ok(s.cues().every((c) => c.ok !== true), "and no cue is green");

// Sitting facing the camera, close up, in the Side view, raising the elbows into the picture.
// The worst case: the model also squeezes guessed hips and knees into the bottom of the picture.
const elbowsUp = (raise) => {
  const lm = fakeSide({ depth: 0 });
  const put = (i, x, y) => { lm[i] = { x, y, z: 0, visibility: 0.9 }; };
  for (const [side, x] of [[0, 0.3], [1, 0.7]]) {
    const out = side ? 1 : -1;
    put(7 + side, x - out * 0.12, 0.45); // ear
    put(11 + side, x, 0.85); // shoulder
    put(13 + side, x + out * 0.12, 0.85 - raise * 0.25); // elbow, lifted
    put(15 + side, x + out * 0.05, 0.85 - raise * 0.25 + (1 - raise) * 0.1 - raise * 0.2); // wrist
    put(23 + side, x, 0.97); // hip: a guess squeezed into the bottom edge
    put(25 + side, x, 0.99); // knee: the same
    put(27 + side, x, 1.4); // ankle, out of the picture
  }
  return lm;
};
for (const r of [0, 0.3, 0.6, 1]) assert.equal(measureSide(elbowsUp(r), W, H).inPosition, false, "elbows up, facing the camera: not a push-up");
assert.equal(measureSide(elbowsUp(0.5), W, H).why, "sideOn");
s = new FormSession("normal", "side");
for (let rep = 0; rep < 4; rep++) for (const r of [0, 0.3, 0.6, 1, 1, 1, 1, 0.6, 0.3, 0]) for (let i = 0; i < 3; i++) s.update(measureSide(elbowsUp(r), W, H));
assert.equal(s.reps.length, 0, "raising your elbows at the camera counts no reps");
assert.ok(s.cues().every((c) => c.ok !== true), "and no cue is green");

// The demo figure is in position for the whole rep, in both views, and each miss has a reason.
for (let t = 0; t < 1; t += 0.05) {
  assert.equal(measureSide(fakeSide({ depth: Math.sin(t * Math.PI) }), W, H).inPosition, true, "demo side figure at " + t);
  assert.equal(measureSide(fakeSide({ depth: Math.sin(t * Math.PI) }), W, H).why, null);
}
assert.equal(measureSide(closeUp(90), W, H).why, "picture");

// the same in the front view
const closeUpFront = fakeFront({ height: 1.4 });
for (const i of [13, 14, 15, 16, 19, 20, 21, 22]) closeUpFront[i] = { ...closeUpFront[i], y: 1.2 + (i > 14 ? 0.3 : 0), visibility: 0.9 };
assert.equal(measureFront(closeUpFront, W, H).inPosition, false);
s = new FormSession("normal", "front");
for (let i = 0; i < 60; i++) s.update(measureFront(closeUpFront, W, H));
assert.ok(s.cues().every((c) => c.ok !== true), "front view: arms below the picture, nothing is green");

// front view, only the head and shoulders in the picture (the arms are out of frame)
const headOnly = fakeFront({ height: 1.4 });
for (const i of [13, 14, 15, 16, 19, 20, 21, 22]) headOnly[i].visibility = 0.1;
assert.equal(measureFront(headOnly, W, H).inPosition, false);
s = new FormSession("normal", "front");
for (let i = 0; i < 6; i++) s.update(measureFront(fakeFront({ height: 1.4 }), W, H));
assert.ok(s.cues().some((c) => c.ok === true), "in position, cues can be green");
for (let i = 0; i < 20; i++) s.update(measureFront(headOnly, W, H));
assert.ok(s.cues().every((c) => c.ok !== true), "with the arms out of the picture nothing stays green");
s = new FormSession("normal", "front");
for (let i = 0; i < 60; i++) s.update(measureFront(headOnly, W, H));
assert.ok(s.cues().every((c) => c.ok !== true), "and nothing turns green to begin with");

// front view, sitting at a desk: forearms level, so the hands are not below the elbows
const atDesk = (height) => {
  const lm = fakeFront({ height });
  lm[13].y = lm[15].y - 0.01;
  lm[14].y = lm[16].y - 0.01;
  return lm;
};
assert.equal(measureFront(atDesk(1.0), W, H).inPosition, false);
s = new FormSession("normal", "front");
for (let rep = 0; rep < 3; rep++) for (const h of [1.3, 1.0, 0.8, 0.8, 1.0, 1.3]) for (let i = 0; i < 4; i++) s.update(measureFront(atDesk(h), W, H));
assert.equal(s.reps.length, 0, "moving your arms at a desk counts no reps");

// front view, standing: the hips are far below the shoulders
const standingFront = fakeFront({ height: 1.4 });
for (const i of [23, 24]) { standingFront[i].visibility = 0.9; standingFront[i].y = standingFront[11].y + 0.38; }
assert.equal(measureFront(standingFront, W, H).inPosition, false, "standing facing the camera is not a push-up position");

// ---- following reps, front view ----
function frontRep(session, top, bottom, steps = 15) {
  const at = (t) => {
    const o = {};
    for (const k of Object.keys(top)) o[k] = top[k] + (bottom[k] - top[k]) * t;
    return measureFront(fakeFront(o), W, H);
  };
  const events = [];
  for (let i = 0; i <= steps; i++) events.push(session.update(at(i / steps)));
  for (let i = steps; i >= 0; i--) events.push(session.update(at(i / steps)));
  return events.filter(Boolean);
}

// normal grip, elbows flared straight out: that cue goes red for the rep, and the arm lines with it
s = new FormSession("normal", "front");
frontRep(s, { height: 1.4, handWidth: 1.3, elbowWidth: 1.3 }, { height: 0.45, handWidth: 1.3, elbowWidth: 2.6 });
assert.equal(state(s, "normal-elbows"), false);
assert.equal(s.parts().arm, false);
assert.equal(s.summary().cues.find((c) => c.id === "normal-elbows").passed, 0);
assert.equal(state(s, "front-depth"), true);

// the same hands are right for one push-up and wrong for another
const gripOk = (variant, id, handWidth, extra = {}) => {
  const session = new FormSession(variant, "front");
  for (let i = 0; i < 4; i++) session.update(measureFront(fakeFront({ handWidth, elbowWidth: handWidth, ...extra }), W, H));
  return state(session, id);
};
assert.equal(gripOk("normal", "normal-hands", 1.3), true);
assert.equal(gripOk("normal", "normal-hands", 2.0), false, "a wide grip is wrong for a normal push-up");
assert.equal(gripOk("wide", "wide-hands", 2.0), true);
assert.equal(gripOk("wide", "wide-hands", 1.3), false, "a normal grip is wrong for a wide push-up");
assert.equal(gripOk("diamond", "diamond-hands", 0.3, { handTurn: 0.12 }), true);
assert.equal(gripOk("diamond", "diamond-shape", 0.3, { handTurn: 0.12 }), true);
assert.equal(gripOk("diamond", "diamond-hands", 1.3), false);
assert.equal(gripOk("diamond", "diamond-shape", 1.3), false);

// ---- the demo figure: every push-up, both views, every mistake ----
// Runs the stick figure for three reps the way the page does and gives back the review.
function demo(variant, view, faults = []) {
  const session = new FormSession(variant, view);
  for (let frame = 0; frame <= 9 * 30; frame++) {
    session.update(measure(view, fakeAt(view, variant, frame / 30, faults), W, H));
  }
  return { session, lines: summaryLines(session.summary()) };
}

for (const variant of Object.keys(PLANS)) {
  for (const view of ["side", "front"]) {
    const clean = demo(variant, view);
    assert.equal(clean.session.reps.length, 3, variant + " " + view + ": three reps are counted");
    const wrong = clean.lines.filter((l) => l.good === false);
    assert.deepEqual(wrong, [], variant + " " + view + ": a clean set is all green");

    // each mistake turns its own cue red, and the reps are still counted
    const covered = new Set();
    for (const fault of FAULTS[view]) {
      const id = typeof fault.breaks === "string" ? fault.breaks : fault.breaks[variant];
      const bad = demo(variant, view, [fault.id]);
      assert.equal(bad.session.reps.length, 3, variant + " " + view + " " + fault.id + ": reps still counted");
      assert.equal(bad.lines.find((l) => l.id === id).good, false, variant + " " + view + ": '" + fault.label + "' turns " + id + " red");
      covered.add(id);
    }
    // so every checked cue can be seen in both colors from the demo
    for (const cue of PLANS[variant][view]) {
      if (cue.when !== "info") assert.ok(covered.has(cue.id), variant + " " + view + ": no demo mistake for " + cue.id);
    }
  }
}

assert.throws(() => new FormSession("handstand", "side"), /unknown variant/);

console.log("pushup.js: all checks passed");
