// Push-up form check: the measuring and the rules, kept apart from the page so it can be tested.
// Input is the 33 body points the pose model gives for one video frame.
//
// How it fits together:
// - measureSide / measureFront turn one frame of body points into a few numbers (angles, ratios).
// - PLANS says, for each push-up variant and camera view, which cues to check. A cue is plain data:
//   which number to look at, the allowed range, and when in the rep it counts.
// - FormSession follows the reps frame by frame and keeps each cue red or green.

// MediaPipe pose point numbers
const P = {
  earL: 7, earR: 8,
  shoulderL: 11, shoulderR: 12,
  elbowL: 13, elbowR: 14,
  wristL: 15, wristR: 16,
  indexL: 19, indexR: 20,
  thumbL: 21, thumbR: 22,
  hipL: 23, hipR: 24,
  kneeL: 25, kneeR: 26,
  ankleL: 27, ankleR: 28,
};

// Shown on the page, so it is plain which version the browser is running.
export const VERSION = 7;

const SEEN = 0.5; // below this a body point is treated as not seen

// What counts as "in a push-up position", so that moving around in front of the camera isn't counted.
const MAX_LEAN = 45; // side view: the body may lean at most this many degrees from flat
const MAX_SHOULDER_GAP = 0.6; // side view: the two shoulders at most this far apart, in torso lengths. More means the chest faces the camera.
const MIN_TORSO = 0.8; // side view: the shoulder to hip length is at least this many upper arm lengths. Less means the torso isn't really in the picture.
const HANDS_BELOW_ELBOWS = 0.2; // front view: each hand at least this far below its elbow, in shoulder widths
const MAX_HIP_DROP = 1.1; // front view: hips at most this far below the shoulders, in shoulder widths
const MIN_LOW_FRAMES = 4; // a rep has to stay down at least this many frames, so a flicker isn't one
const LEFT_POSITION_FRAMES = 15; // out of position this long (about half a second): the rep in progress is dropped and every cue goes back to red

// the angle at b, in degrees, between the lines b-a and b-c
export function angle(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const len = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (len === 0) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, dot / len))) * 180) / Math.PI;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// one body point in pixels, or null if the model didn't see it well enough
function point(landmarks, index, width, height) {
  const l = landmarks[index];
  if (!l || (l.visibility ?? 0) < SEEN) return null;
  // The pose model guesses where body parts are even when they are outside the picture, and can
  // rate those guesses as visible. A point outside the picture is not seen, whatever it says.
  if (l.x < 0 || l.x > 1 || l.y < 0 || l.y > 1) return null;
  return { x: l.x * width, y: l.y * height };
}

// SIDE VIEW: the camera sees the body as a line across the picture.
// Uses whichever side of the body the camera sees better.
export function measureSide(landmarks, width, height) {
  if (!landmarks || landmarks.length < 29) return null;

  let best = null;
  for (const s of ["L", "R"]) {
    let seen = 1;
    for (const name of ["shoulder", "elbow", "wrist", "hip", "ankle"]) {
      seen = Math.min(seen, landmarks[P[name + s]]?.visibility ?? 0);
    }
    if (!best || seen > best.seen) best = { s, seen };
  }
  const s = best.s;
  const get = (name) => point(landmarks, P[name + s], width, height);
  const shoulder = get("shoulder");
  const elbow = get("elbow");
  const wrist = get("wrist");
  const hip = get("hip");
  const knee = get("knee");
  const ankle = get("ankle");
  const ear = get("ear");

  const m = { view: "side", side: s === "L" ? "left" : "right", seen: best.seen };

  // elbow bend: about 170 at the top, 90 or less at the bottom
  m.elbow = shoulder && elbow && wrist ? angle(shoulder, elbow, wrist) : null;

  // back and legs: 180 is shoulder, hip and ankle in one straight line
  m.bodyLine = shoulder && hip && ankle ? angle(shoulder, hip, ankle) : null;

  // head and neck: 180 is ear, shoulder and hip in one line
  m.neck = ear && shoulder && hip ? angle(ear, shoulder, hip) : null;

  // legs: 180 is a straight knee
  m.knee = hip && knee && ankle ? angle(hip, knee, ankle) : null;

  // how far the hand is in front of or behind the shoulder, as a share of the shoulder to hip length
  m.handOffset = shoulder && wrist && hip ? Math.abs(wrist.x - shoulder.x) / dist(shoulder, hip) : null;

  // How steeply the body leans, in degrees from flat: about 20 at the top of a push-up, near 90
  // when standing or sitting upright. Measured from the shoulder to the ankle, or to the knee if
  // the ankle is hidden.
  const far = ankle || knee;
  m.lean = shoulder && far ? (Math.atan2(Math.abs(far.y - shoulder.y), Math.abs(far.x - shoulder.x)) * 180) / Math.PI : null;

  // Nothing is judged unless this really is a push-up seen from the side. Each check below has to
  // pass. m.why says which one failed first, so the page can tell the person what to change.
  // 1. The whole body is inside the picture: shoulder, elbow, wrist, hip, and a knee or ankle.
  const whole = !!(shoulder && elbow && wrist && hip && far);
  // 2. Side on: the camera sees one shoulder in front of the other, not the chest. Also the torso
  //    has a real length, which it doesn't when the model squeezes guessed hips into the picture.
  const torso = whole ? dist(shoulder, hip) : 0;
  const other = point(landmarks, P["shoulder" + (s === "L" ? "R" : "L")], width, height);
  const sideOn = whole && torso >= MIN_TORSO * dist(shoulder, elbow) && (!other || dist(shoulder, other) <= MAX_SHOULDER_GAP * torso);
  // 3. On the floor: the body lies fairly flat, and the hand is the lowest part of the arm and
  //    no higher than the hip. Raising your elbows in front of the camera fails this.
  const onFloor = whole && m.lean <= MAX_LEAN && wrist.y > shoulder.y && wrist.y > elbow.y && wrist.y >= hip.y - 0.1 * torso;
  m.inPosition = whole && sideOn && onFloor;
  m.why = m.inPosition ? null : !whole ? "picture" : !sideOn ? "sideOn" : "position";

  return m;
}

// FRONT VIEW: the camera is on the floor in front of the head, looking at the face and both arms.
// Every distance is divided by the shoulder width, so it doesn't matter how far away the camera is.
export function measureFront(landmarks, width, height) {
  if (!landmarks || landmarks.length < 23) return null;
  const get = (name) => point(landmarks, P[name], width, height);
  const sL = get("shoulderL");
  const sR = get("shoulderR");
  const eL = get("elbowL");
  const eR = get("elbowR");
  const wL = get("wristL");
  const wR = get("wristR");

  let seen = 1;
  for (const name of ["shoulderL", "shoulderR", "elbowL", "elbowR", "wristL", "wristR"]) {
    seen = Math.min(seen, landmarks[P[name]]?.visibility ?? 0);
  }
  const m = { view: "front", seen };
  const sw = sL && sR ? dist(sL, sR) : 0; // shoulder width in pixels
  const ok = sw > 0;

  // how high the shoulders are above the hands: about 1.4 at the top, under 0.6 near the floor
  m.height = ok && wL && wR ? ((wL.y + wR.y) / 2 - (sL.y + sR.y) / 2) / sw : null;

  // hand spacing: 1 means the hands are exactly shoulder width apart
  m.handWidth = ok && wL && wR ? Math.abs(wL.x - wR.x) / sw : null;

  // elbow spacing: grows as the elbows flare out to the sides
  m.elbowWidth = ok && eL && eR ? Math.abs(eL.x - eR.x) / sw : null;

  // how far each elbow is to the side of its wrist (the worse arm). 0 is a forearm that stands straight up.
  m.elbowOverWrist = ok && eL && eR && wL && wR ? Math.max(Math.abs(eL.x - wL.x), Math.abs(eR.x - wR.x)) / sw : null;

  // one shoulder higher than the other
  m.shoulderTilt = ok ? Math.abs(sL.y - sR.y) / sw : null;

  // hands off to one side of the chest
  m.handsOffCenter = ok && wL && wR ? Math.abs((wL.x + wR.x) / 2 - (sL.x + sR.x) / 2) / sw : null;

  // Which way the fingers point, from the wrist to the index finger: above 0 they turn in toward
  // each other, below 0 they turn out, about 0 they point straight ahead. The average of both hands.
  // The pose model only guesses the finger points, so this one is rough.
  const iL = get("indexL");
  const iR = get("indexR");
  if (ok && wL && wR && iL && iR) {
    const inward = Math.sign(sR.x - sL.x) || 1; // the direction from the left shoulder to the right
    m.handTurn = ((iL.x - wL.x) * inward + (iR.x - wR.x) * -inward) / 2 / sw;
  } else {
    m.handTurn = null;
  }

  // diamond grip: the bigger of the two gaps, index to index and thumb to thumb
  const tL = get("thumbL");
  const tR = get("thumbR");
  m.diamondGap = ok && iL && iR && tL && tR ? Math.max(dist(iL, iR), dist(tL, tR)) / sw : null;

  // Reps only count while the body is in a push-up position. From the front that means both hands
  // clearly below their elbows (arms pushing into the floor, not resting on a desk), and the hips
  // either hidden behind the shoulders or close to shoulder height (someone standing has their
  // hips far below).
  const hL = get("hipL");
  const hR = get("hipR");
  const handsDown = ok && eL && eR && wL && wR ? wL.y - eL.y >= HANDS_BELOW_ELBOWS * sw && wR.y - eR.y >= HANDS_BELOW_ELBOWS * sw : false;
  const hipsDrop = ok && hL && hR ? ((hL.y + hR.y) / 2 - (sL.y + sR.y) / 2) / sw : null;
  const whole = !!(ok && eL && eR && wL && wR);
  const handsUnderShoulders = whole && wL.y > sL.y && wR.y > sR.y;
  m.inPosition = whole && handsDown && handsUnderShoulders && (hipsDrop === null || hipsDrop <= MAX_HIP_DROP);
  m.why = m.inPosition ? null : !whole ? "picture" : "position";

  return m;
}

export function measure(view, landmarks, width, height) {
  return view === "front" ? measureFront(landmarks, width, height) : measureSide(landmarks, width, height);
}

// A guess at which way the camera is looking, to warn when the wrong view is picked.
// From the side the two shoulders sit almost on top of each other. From the front they are wide apart
// and the torso points away from the camera, so it looks short.
export function guessView(landmarks, width, height) {
  if (!landmarks || landmarks.length < 25) return null;
  const px = (i) => ({ x: landmarks[i].x * width, y: landmarks[i].y * height });
  const vis = (i) => landmarks[i].visibility ?? 0;
  if (Math.max(vis(P.shoulderL), vis(P.shoulderR)) < SEEN) return null;
  const sL = px(P.shoulderL);
  const sR = px(P.shoulderR);
  const midS = { x: (sL.x + sR.x) / 2, y: (sL.y + sR.y) / 2 };
  const hL = px(P.hipL);
  const hR = px(P.hipR);
  const torso = dist(midS, { x: (hL.x + hR.x) / 2, y: (hL.y + hR.y) / 2 });
  if (torso === 0) return null;
  const ratio = dist(sL, sR) / torso;
  if (ratio < 0.35) return "side";
  if (ratio > 0.9) return "front";
  return null;
}

// ---------------------------------------------------------------------------------------------
// The cues.
//
// Each cue is one line on screen that is red until the camera sees it done, then green.
//   id       a short name. Also the picture file name: cues/<id>.png
//   text     what the user reads. Keep it short, it is drawn on the video.
//   detail   optional second line, drawn smaller under the text
//   measure  which number from measureSide / measureFront to look at
//   min/max  the allowed range (either or both)
//   when     "always"  checked on every frame: green while you hold it, red when you let it go
//            "bottom"  checked in the low part of each rep
//            "top"     checked at the top of each rep
//            "info"    not checked. A note, for something this camera view can't see.
//   need     for "bottom" cues only:
//            "reach"   green once you get there in this rep (how low you go)
//            "hold"    green unless you break it while low (where the elbows are)
//   part     which lines on the body turn red with it: arm, torso, legs, neck, hands (one, or a list)
//
// THE WORDING AND THE NUMBERS BELOW ARE STARTING VALUES. They are meant to be replaced with the
// real cues and tuned against real push-ups (turn on "Show numbers" on the page to see the values).
// ---------------------------------------------------------------------------------------------

const SIDE_CUES = [
  { id: "side-depth", text: "Chest down to the floor", measure: "elbow", max: 110, when: "bottom", need: "reach", part: "arm" },
  { id: "side-lockout", text: "Arms straight at the top", measure: "elbow", min: 140, when: "top", part: "arm" },
  { id: "side-line", text: "Legs and back in a straight line", measure: "bodyLine", min: 145, when: "always", part: ["torso", "legs"] },
  { id: "side-legs", text: "Legs straight", detail: "Knees locked in extended position", measure: "knee", min: 140, when: "always", part: "legs" },
  { id: "side-neck", text: "Head in line with your back", measure: "neck", min: 125, when: "always", part: "neck" },
  // the side view can't see how far apart the hands are or which way they point
  { id: "side-hands", text: "Hand position", detail: "Switch to Front view to check", when: "info" },
];

const FRONT_DEPTH = { id: "front-depth", text: "Chest close to the floor", measure: "height", max: 0.6, when: "bottom", need: "reach", part: "arm" };
const FRONT_LEVEL = { id: "front-level", text: "Shoulders level", measure: "shoulderTilt", max: 0.12, when: "always", part: "torso" };
const FRONT_CENTER = { id: "front-center", text: "Hands centered under your chest", measure: "handsOffCenter", max: 0.2, when: "always", part: "hands" };

// when a rep starts and ends, per view: the low zone is below lowAt, the top is above topAt
const REP = {
  side: { measure: "elbow", lowAt: 120, topAt: 135 },
  front: { measure: "height", lowAt: 0.95, topAt: 1.15 },
};

export const PLANS = {
  normal: {
    label: "Normal push-up",
    short: "Normal",
    side: SIDE_CUES,
    front: [
      { id: "normal-hands", text: "Hands just outside your shoulders", measure: "handWidth", min: 1.0, max: 1.6, when: "always", part: "hands" },
      { id: "normal-fingers", text: "Fingers point forward", measure: "handTurn", min: -0.12, max: 0.12, when: "always", part: "hands" },
      { id: "normal-elbows", text: "Elbows at 45°, not flared out", measure: "elbowWidth", max: 2.2, when: "bottom", need: "hold", part: "arm" },
      FRONT_DEPTH,
      FRONT_LEVEL,
      FRONT_CENTER,
    ],
  },
  wide: {
    label: "Wide grip push-up",
    short: "Wide grip",
    side: SIDE_CUES,
    front: [
      { id: "wide-hands", text: "Hands wide: 1.5 to 2× shoulders", measure: "handWidth", min: 1.6, max: 2.4, when: "always", part: "hands" },
      { id: "wide-fingers", text: "Fingers forward or a little out", measure: "handTurn", min: -0.3, max: 0.1, when: "always", part: "hands" },
      { id: "wide-elbows", text: "Elbows stacked over your wrists", measure: "elbowOverWrist", max: 0.3, when: "bottom", need: "hold", part: "arm" },
      FRONT_DEPTH,
      FRONT_LEVEL,
      FRONT_CENTER,
    ],
  },
  diamond: {
    label: "Diamond (narrow) push-up",
    short: "Diamond",
    side: SIDE_CUES,
    front: [
      { id: "diamond-hands", text: "Hands together under your chest", measure: "handWidth", max: 0.5, when: "always", part: "hands" },
      { id: "diamond-shape", text: "Index fingers and thumbs touch", measure: "diamondGap", max: 0.3, when: "always", part: "hands" },
      { id: "diamond-elbows", text: "Elbows stay close to your ribs", measure: "elbowWidth", max: 1.8, when: "bottom", need: "hold", part: "arm" },
      FRONT_DEPTH,
      FRONT_LEVEL,
      FRONT_CENTER,
    ],
  },
};

// true when the number is inside the cue's allowed range. A number the camera couldn't read fails.
export function passes(cue, value) {
  if (value === null || value === undefined || Number.isNaN(value)) return false;
  if (cue.min !== undefined && value < cue.min) return false;
  if (cue.max !== undefined && value > cue.max) return false;
  return true;
}

// Follows one set of push-ups, one frame at a time.
export class FormSession {
  // A cue is slow to turn red and quick to turn green, so a short wobble or one bad camera reading
  // doesn't count against you, and fixing your form shows right away.
  //   redFrames    frames in a row that must be wrong before a held cue turns red (about half a second)
  //   greenFrames  frames in a row that must be right before it turns green again
  //   holdFrames   for "bottom" cues you have to hold: frames in a row that break it for this rep
  constructor(variant, view, { redFrames = 12, greenFrames = 2, holdFrames = 3 } = {}) {
    const plan = PLANS[variant];
    if (!plan || !plan[view]) throw new Error("unknown variant or view: " + variant + " / " + view);
    this.variant = variant;
    this.view = view;
    this.rep = REP[view];
    this.redFrames = redFrames;
    this.greenFrames = greenFrames;
    this.holdFrames = holdFrames;
    // every cue starts red. A note ("info") is never red or green.
    this.states = plan[view].map((cue) => ({ cue, ok: cue.when === "info" ? null : false, streak: 0, okFrames: 0, frames: 0 }));
    this.phase = "start"; // "start" until the first rep begins, then "low" or "top"
    this.lowFrames = 0; // frames spent in the low part of the current rep
    this.awayFrames = 0; // frames in a row out of a push-up position during a rep
    this.reps = []; // one entry per finished rep: { cue id: true or false } for the bottom and top cues
    this.current = null; // the rep in progress or the one just finished
  }

  // m is what measure() returned for this frame, or null when nobody is in the picture.
  // Returns "rep" on the frame a rep is finished, otherwise null.
  update(m) {
    const depth = m ? m[this.rep.measure] : null;
    let event = null;

    // Nothing is judged unless the body is in a push-up position in front of the camera.
    // (Measures made by hand in tests have no inPosition and count as in position.)
    const inPosition = !!m && m.inPosition !== false;
    this.awayFrames = inPosition ? 0 : this.awayFrames + 1;
    if (this.awayFrames >= LEFT_POSITION_FRAMES) {
      // Not in position for about half a second: a rep in progress doesn't count, and no cue stays
      // green. A cue can only be green while the camera sees it being done.
      if (this.phase === "low") {
        this.phase = this.reps.length > 0 ? "top" : "start";
        this.current = null;
      }
      for (const s of this.states) {
        if (s.cue.when === "info") continue;
        s.ok = false;
        s.streak = 0;
      }
    }

    if (inPosition && depth !== null && depth !== undefined) {
      if (this.phase !== "low" && depth <= this.rep.lowAt) {
        // going down: a new rep starts
        this.phase = "low";
        this.lowFrames = 0;
        this.awayFrames = 0;
        this.current = { done: false, results: {} };
        for (const s of this.states) {
          if (s.cue.when === "bottom") {
            s.ok = s.cue.need === "hold"; // "hold" cues are fine until broken, "reach" cues are red until reached
            s.streak = 0;
          }
          if (s.cue.when === "top") s.ok = false;
        }
      } else if (this.phase === "low" && depth < this.rep.topAt) {
        this.lowFrames += 1;
      } else if (this.phase === "low" && this.lowFrames < MIN_LOW_FRAMES) {
        // back at the top almost at once: that was a flicker in the reading, not a rep
        this.phase = this.reps.length > 0 ? "top" : "start";
        this.current = null;
      } else if (this.phase === "low") {
        // back at the top: the rep is finished
        this.phase = "top";
        this.current.done = true;
        this.reps.push(this.current.results);
        event = "rep";
      }
    }

    for (const s of this.states) {
      if (s.cue.when === "info") continue;
      // out of position: nothing to judge. The cues keep their color for a moment, then the block
      // above turns them red.
      if (!inPosition) continue;
      const value = m[s.cue.measure];
      // In position, but the camera lost the body points this cue needs (a hidden ankle or ear).
      // That says nothing about the form, so the cue keeps its color and the frame isn't counted.
      if (value === null || value === undefined || Number.isNaN(value)) continue;
      const good = passes(s.cue, value);

      if (s.cue.when === "always") {
        // slow to turn red, quick to turn green
        if (good === s.ok) s.streak = 0;
        else if (++s.streak >= (good ? this.greenFrames : this.redFrames)) {
          s.ok = good;
          s.streak = 0;
        }
        if (this.phase !== "start") {
          s.frames += 1;
          if (s.ok) s.okFrames += 1;
        }
      } else if (s.cue.when === "bottom" && this.phase === "low") {
        if (s.cue.need === "hold") {
          // stays red for the rest of this rep once broken
          if (good) s.streak = 0;
          else if (s.ok && ++s.streak >= this.holdFrames) s.ok = false;
        } else if (good) {
          s.ok = true;
        }
      } else if (s.cue.when === "top" && this.phase !== "low") {
        if (good) s.ok = true;
      }

      // keep the rep's record up to date. The top cue can still turn green after the rep is counted.
      if (this.current && s.cue.when !== "always") this.current.results[s.cue.id] = s.ok;
    }

    return event;
  }

  // what to draw: every cue with its color. ok is true (green), false (red) or null (a note).
  cues() {
    return this.states.map((s) => ({ id: s.cue.id, text: s.cue.text, detail: s.cue.detail ?? null, ok: s.ok }));
  }

  // which body lines to draw red or green: { arm: true, torso: false, ... }. A part with no cue is left out.
  parts() {
    const out = {};
    for (const s of this.states) {
      if (!s.cue.part || s.cue.when === "info") continue;
      // a cue about the top of the rep says nothing while you are down, so it doesn't color the lines then
      if (s.cue.when === "top" && this.phase === "low") continue;
      for (const part of [].concat(s.cue.part)) out[part] = (out[part] ?? true) && s.ok;
    }
    return out;
  }

  // the review after a set
  summary() {
    return {
      variant: this.variant,
      view: this.view,
      reps: this.reps.length,
      cues: this.states.map((s) => {
        if (s.cue.when === "info") {
          return { id: s.cue.id, text: s.cue.text, kind: "info", note: s.cue.detail ?? "" };
        }
        if (s.cue.when === "always") {
          return {
            id: s.cue.id,
            text: fullText(s.cue),
            kind: "held",
            percent: s.frames === 0 ? null : Math.round((s.okFrames / s.frames) * 100),
          };
        }
        return {
          id: s.cue.id,
          text: fullText(s.cue),
          kind: "reps",
          passed: this.reps.filter((r) => r[s.cue.id]).length,
          of: this.reps.length,
        };
      }),
    };
  }
}

// the cue on one line: "Legs straight (knees locked in extended position)"
export function fullText(cue) {
  if (!cue.detail) return cue.text;
  return cue.text + " (" + cue.detail.charAt(0).toLowerCase() + cue.detail.slice(1) + ")";
}

// one line per cue for the review, in words. good is true, false, or null for a note.
export function summaryLines(summary) {
  return summary.cues.map((c) => {
    if (c.kind === "info") return { id: c.id, text: c.text, result: c.note, good: null };
    if (c.kind === "held") {
      return { id: c.id, text: c.text, result: c.percent === null ? "not seen" : "held " + c.percent + "% of the time", good: c.percent !== null && c.percent >= 80 };
    }
    return { id: c.id, text: c.text, result: c.passed + " of " + c.of + " reps", good: c.of > 0 && c.passed === c.of };
  });
}
