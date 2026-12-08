// Made-up body points for a stick figure doing push-ups, in the same shape the pose model gives.
// Used by the tests, and by the page's "Demo figure" source to try everything without a camera.

const W = 1280;
const H = 720;

function blank() {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
}

function put(lm, index, p, visibility = 0.95) {
  lm[index] = { x: p.x / W, y: p.y / H, visibility };
}

const lerp = (a, b, t) => a + (b - a) * t;

// A push-up seen from the side, head on the left.
//   depth       0 at the top, 1 at the bottom
//   bottomElbow the elbow angle at the bottom (90 is a good rep, 120 is shallow)
//   topElbow    the elbow angle at the top (170 is locked out)
//   sag         how far the hips drop below the body line (0.1 sags, -0.1 pikes)
//   kneeBend    how far the knees drop
//   headDrop    how far the head hangs, in pixels
export function fakeSide({ depth = 0, bottomElbow = 80, topElbow = 170, sag = 0, kneeBend = 0, headDrop = 0 } = {}) {
  const lm = blank();
  const upper = 150;
  const fore = 140;
  const theta = (lerp(topElbow, bottomElbow, depth) * Math.PI) / 180;
  const reach = Math.sqrt(upper * upper + fore * fore - 2 * upper * fore * Math.cos(theta));

  const wrist = { x: 420, y: 600 };
  const shoulder = { x: 420, y: 600 - reach };
  const along = (upper * upper - fore * fore + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const elbow = { x: shoulder.x + out, y: shoulder.y + along };

  const ankle = { x: 1100, y: 590 };
  const len = Math.hypot(ankle.x - shoulder.x, ankle.y - shoulder.y);
  const on = (t, drop) => ({ x: lerp(shoulder.x, ankle.x, t), y: lerp(shoulder.y, ankle.y, t) + drop * len });
  const hip = on(0.45, sag);
  const knee = on(0.72, kneeBend);
  const ear = {
    x: shoulder.x - ((ankle.x - shoulder.x) / len) * 70,
    y: shoulder.y - ((ankle.y - shoulder.y) / len) * 70 + headDrop,
  };

  // the left side faces the camera. The right side is behind it and seen less well.
  for (const [vis, i] of [[0.95, 0], [0.3, 1]]) {
    put(lm, 7 + i, ear, vis);
    put(lm, 11 + i, shoulder, vis);
    put(lm, 13 + i, elbow, vis);
    put(lm, 15 + i, wrist, vis);
    put(lm, 19 + i, { x: wrist.x - 25, y: wrist.y + 5 }, vis);
    put(lm, 21 + i, { x: wrist.x - 12, y: wrist.y + 5 }, vis);
    put(lm, 23 + i, hip, vis);
    put(lm, 25 + i, knee, vis);
    put(lm, 27 + i, ankle, vis);
  }
  put(lm, 0, { x: ear.x - 25, y: ear.y + 15 });
  return lm;
}

// A push-up seen from the front, camera on the floor in front of the head.
// The numbers are in shoulder widths, the same as measureFront gives back.
export function fakeFront({ height = 1.4, handWidth = 1.3, elbowWidth = 1.3, tilt = 0, offCenter = 0, handTurn = 0 } = {}) {
  const lm = blank();
  const cx = 640;
  const sw = 180;
  const floor = 600;
  const top = floor - height * sw;

  // an unmirrored camera shows the person's left side on the right of the picture
  const sL = { x: cx + sw / 2, y: top + (tilt * sw) / 2 };
  const sR = { x: cx - sw / 2, y: top - (tilt * sw) / 2 };
  const wL = { x: cx + offCenter * sw + (handWidth * sw) / 2, y: floor };
  const wR = { x: cx + offCenter * sw - (handWidth * sw) / 2, y: floor };
  const eL = { x: cx + (elbowWidth * sw) / 2, y: (top + floor) / 2 };
  const eR = { x: cx - (elbowWidth * sw) / 2, y: (top + floor) / 2 };
  const inward = -1; // for the left hand, toward the middle of the picture

  put(lm, 0, { x: cx, y: top - 40 });
  put(lm, 7, { x: cx + 45, y: top - 50 });
  put(lm, 8, { x: cx - 45, y: top - 50 });
  put(lm, 11, sL);
  put(lm, 12, sR);
  put(lm, 13, eL);
  put(lm, 14, eR);
  put(lm, 15, wL);
  put(lm, 16, wR);
  put(lm, 19, { x: wL.x + handTurn * sw * inward, y: wL.y + 12 });
  put(lm, 20, { x: wR.x - handTurn * sw * inward, y: wR.y + 12 });
  put(lm, 21, { x: wL.x + 0.08 * sw * inward, y: wL.y + 5 });
  put(lm, 22, { x: wR.x - 0.08 * sw * inward, y: wR.y + 5 });
  // the hips are hidden behind the shoulders
  put(lm, 23, { x: cx + 55, y: top + 20 }, 0.2);
  put(lm, 24, { x: cx - 55, y: top + 20 }, 0.2);
  return lm;
}

// The mistakes the stick figure can make, and the cue each one should turn red.
// The page shows these as switches in demo mode, so every cue can be seen in both colors.
export const FAULTS = {
  side: [
    { id: "shallow", label: "Shallow reps", breaks: "side-depth" },
    { id: "lockout", label: "No lockout", breaks: "side-lockout" },
    { id: "line", label: "Hips sagging", breaks: "side-line" },
    { id: "knees", label: "Bent knees", breaks: "side-legs" },
    { id: "head", label: "Head dropped", breaks: "side-neck" },
  ],
  front: [
    { id: "grip", label: "Wrong hand spacing", breaks: { normal: "normal-hands", wide: "wide-hands", diamond: "diamond-hands" } },
    { id: "fingers", label: "Hands turned", breaks: { normal: "normal-fingers", wide: "wide-fingers", diamond: "diamond-shape" } },
    { id: "elbows", label: "Elbows out of place", breaks: { normal: "normal-elbows", wide: "wide-elbows", diamond: "diamond-elbows" } },
    { id: "shallow", label: "Shallow reps", breaks: "front-depth" },
    { id: "tilt", label: "Uneven shoulders", breaks: "front-level" },
    { id: "offcenter", label: "Hands off center", breaks: "front-center" },
  ],
};

// what a good rep looks like from the front for each push-up, and the same with each mistake
const FRONT = {
  normal: { handWidth: 1.3, elbowTop: 1.3, elbowBottom: 2.0, handTurn: 0, bad: { handWidth: 2.0, elbowBottom: 2.6, handTurn: 0.25 } },
  wide: { handWidth: 1.9, elbowTop: 1.5, elbowBottom: 1.9, handTurn: -0.05, bad: { handWidth: 1.2, elbowBottom: 1.2, handTurn: 0.25 } },
  diamond: { handWidth: 0.3, elbowTop: 1.1, elbowBottom: 1.5, handTurn: 0.12, bad: { handWidth: 1.0, elbowBottom: 2.3, handTurn: -0.2 } },
};

// The stick figure at a moment in time: one smooth rep every 3 seconds.
// faults is a list of mistake ids from FAULTS, for example ["shallow", "knees"].
export function fakeAt(view, variant, seconds, faults = []) {
  const depth = 0.5 - 0.5 * Math.cos((2 * Math.PI * seconds) / 3);
  const has = (id) => faults.includes(id);

  if (view === "side") {
    return fakeSide({
      depth,
      bottomElbow: has("shallow") ? 116 : 80,
      topElbow: has("lockout") ? 137 : 170,
      sag: has("line") ? 0.22 : 0,
      kneeBend: has("knees") ? 0.15 : 0,
      headDrop: has("head") ? 120 : 0,
    });
  }

  const g = FRONT[variant] || FRONT.normal;
  const handWidth = has("grip") ? g.bad.handWidth : g.handWidth;
  const elbowBottom = has("elbows") ? g.bad.elbowBottom : g.elbowBottom;
  return fakeFront({
    height: lerp(1.4, has("shallow") ? 0.8 : 0.45, depth),
    handWidth,
    // with the wrong elbows the wide push-up keeps them in the whole way, the others flare on the way down
    elbowWidth: has("elbows") && variant === "wide" ? elbowBottom : lerp(g.elbowTop, elbowBottom, depth),
    handTurn: has("fingers") ? g.bad.handTurn : g.handTurn,
    tilt: has("tilt") ? 0.2 : 0,
    offCenter: has("offcenter") ? 0.3 : 0,
  });
}

export const FAKE_SIZE = { width: W, height: H };
