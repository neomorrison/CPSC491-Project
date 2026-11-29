// Squat form check. MediaPipe finds 33 body points in every frame of the video,
// and this file turns those points into reps, depth and lean. It's plain math, no AI.
//
// Points are 0 to 1 of the video's width and height, and y goes DOWN the screen.
// MediaPipe point numbers: https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker

export type Point = { x: number; y: number; visibility?: number };

export type PoseFrame = {
  time: number; // seconds into the video
  points: Point[]; // the 33 MediaPipe points, or [] if no person was found
};

export type Rep = {
  number: number;
  bottomTime: number; // when they were lowest, in seconds
  kneeAngle: number; // smallest knee angle in the rep, in degrees
  deep: boolean; // hip got down to knee level
  lean: number; // how far the chest leaned forward at the bottom, in degrees
  tips: string[];
};

export type FormResult = {
  reps: Rep[];
  deepReps: number;
  worstLean: number;
  sideOn: boolean; // false if it looks like they filmed from the front
  side: 'left' | 'right';
  framesUsed: number;
  deepestFrame: PoseFrame | null; // for drawing the skeleton on the best rep
  message: string; // one line summary for the top of the results
};

// These are starting guesses. Change them after trying real videos.
export const DOWN_ANGLE = 110; // knee angle below this = going down into a rep
export const UP_ANGLE = 160; // knee angle above this = standing back up
export const LEAN_LIMIT = 50; // more than this at the bottom = "chest dropped"
export const DEPTH_TOLERANCE = 0.05; // hip can be 5% of the thigh length above the knee and still count
export const MIN_VISIBILITY = 0.5;
export const FRONT_FACING_RATIO = 0.35; // shoulders this far apart (vs torso length) = facing the camera
const SMOOTHING = 5; // average the knee angle over 5 frames so jitter doesn't count as reps

const LEFT = { shoulder: 11, hip: 23, knee: 25, ankle: 27 };
const RIGHT = { shoulder: 12, hip: 24, knee: 26, ankle: 28 };

// angle at b, between the lines b->a and b->c, in degrees (0 to 180)
export function angle(a: Point, b: Point, c: Point): number {
  const ab = Math.atan2(a.y - b.y, a.x - b.x);
  const cb = Math.atan2(c.y - b.y, c.x - b.x);
  let deg = Math.abs((ab - cb) * 180 / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return deg;
}

// how far the line from hip to shoulder leans away from straight up, in degrees
export function leanAngle(shoulder: Point, hip: Point): number {
  return Math.atan2(Math.abs(shoulder.x - hip.x), hip.y - shoulder.y) * 180 / Math.PI;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// 0 to 1 coordinates would squash angles in a tall video, so scale them to pixels first
function toPixels(p: Point, width: number, height: number): Point {
  return { x: p.x * width, y: p.y * height, visibility: p.visibility };
}

function visible(p: Point | undefined): p is Point {
  return !!p && (p.visibility ?? 1) >= MIN_VISIBILITY;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// From the side one leg hides the other, so use the side MediaPipe is more sure about
export function pickSide(frames: PoseFrame[]): 'left' | 'right' {
  let left = 0;
  let right = 0;
  for (const frame of frames) {
    if (frame.points.length < 33) continue;
    for (const key of ['shoulder', 'hip', 'knee', 'ankle'] as const) {
      left += frame.points[LEFT[key]].visibility ?? 0;
      right += frame.points[RIGHT[key]].visibility ?? 0;
    }
  }
  return left >= right ? 'left' : 'right';
}

type Sample = {
  frame: PoseFrame;
  knee: number;
  lean: number;
  hipDrop: number; // how far the hip is below the knee, in thigh lengths (negative = above)
};

export function analyzeSquat(frames: PoseFrame[], width: number, height: number): FormResult {
  const side = pickSide(frames);
  const ids = side === 'left' ? LEFT : RIGHT;

  // 1. angles for every frame where the leg and torso are visible
  const samples: Sample[] = [];
  const shoulderGaps: number[] = [];
  for (const frame of frames) {
    if (frame.points.length < 33) continue;
    const shoulder = frame.points[ids.shoulder];
    const hip = frame.points[ids.hip];
    const knee = frame.points[ids.knee];
    const ankle = frame.points[ids.ankle];
    if (!visible(shoulder) || !visible(hip) || !visible(knee) || !visible(ankle)) continue;

    const s = toPixels(shoulder, width, height);
    const h = toPixels(hip, width, height);
    const k = toPixels(knee, width, height);
    const a = toPixels(ankle, width, height);
    const thigh = distance(h, k) || 1;

    samples.push({
      frame,
      knee: angle(h, k, a),
      lean: leanAngle(s, h),
      hipDrop: (h.y - k.y) / thigh,
    });

    // side check: from the side both shoulders line up, from the front they're far apart
    const other = side === 'left' ? RIGHT : LEFT;
    const otherShoulder = frame.points[other.shoulder];
    if (otherShoulder) {
      const torso = distance(s, h) || 1;
      shoulderGaps.push(Math.abs(toPixels(otherShoulder, width, height).x - s.x) / torso);
    }
  }

  // 2. smooth the knee angle
  const smooth = samples.map((_, i) => {
    const from = Math.max(0, i - Math.floor(SMOOTHING / 2));
    const to = Math.min(samples.length, from + SMOOTHING);
    let sum = 0;
    for (let j = from; j < to; j++) sum += samples[j].knee;
    return sum / (to - from);
  });

  // 3. count reps: go below DOWN_ANGLE, then come back above UP_ANGLE
  const reps: Rep[] = [];
  let down = false;
  let bottom = -1;
  for (let i = 0; i < samples.length; i++) {
    if (!down && smooth[i] < DOWN_ANGLE) {
      down = true;
      bottom = i;
    }
    if (down && smooth[i] < smooth[bottom]) bottom = i;
    if (down && smooth[i] > UP_ANGLE) {
      const lowest = samples[bottom];
      const deep = lowest.hipDrop >= -DEPTH_TOLERANCE;
      const tips: string[] = [];
      if (!deep) tips.push('Go a little lower, hips to knee level');
      if (lowest.lean > LEAN_LIMIT) tips.push('Keep your chest up');
      reps.push({
        number: reps.length + 1,
        bottomTime: lowest.frame.time,
        kneeAngle: Math.round(smooth[bottom]),
        deep,
        lean: Math.round(lowest.lean),
        tips,
      });
      down = false;
    }
  }

  const deepReps = reps.filter(rep => rep.deep).length;
  const worstLean = reps.reduce((worst, rep) => Math.max(worst, rep.lean), 0);
  const sideOn = median(shoulderGaps) < FRONT_FACING_RATIO;

  // the rep where the hip got lowest, to draw the skeleton on
  let deepestFrame: PoseFrame | null = null;
  let lowestDrop = -Infinity;
  for (const rep of reps) {
    const sample = samples.find(s => s.frame.time === rep.bottomTime);
    if (sample && sample.hipDrop > lowestDrop) {
      lowestDrop = sample.hipDrop;
      deepestFrame = sample.frame;
    }
  }

  let message: string;
  if (samples.length === 0) {
    message = "We couldn't see your hips, knees and ankles. Film your whole body from the side.";
  } else if (reps.length === 0) {
    message = 'No full squats found. Make sure you stand all the way up between reps.';
  } else if (deepReps === reps.length) {
    message = `${reps.length} reps, all to depth. Nice!`;
  } else {
    message = `${reps.length} reps, ${deepReps} to depth.`;
  }

  return {
    reps,
    deepReps,
    worstLean: Math.round(worstLean),
    sideOn,
    side,
    framesUsed: samples.length,
    deepestFrame,
    message,
  };
}
