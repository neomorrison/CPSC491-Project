import { describe, expect, it } from 'vitest';
import { analyzeSquat, angle, leanAngle } from '../src/lib/formCheck';
import type { Point, PoseFrame } from '../src/lib/formCheck';
import squatSide from './fixtures/squat-side.json';

// Makes a fake person squatting, filmed from the left side, in a 1000 x 1000 video.
// bend goes from 0 (standing) to 1 (as low as they go). depth is how far the thigh
// tips past horizontal at the bottom (90 = thigh flat, 110 = below parallel).
function person(bend: number, depth: number, lean: number, facingCamera = false): Point[] {
  const L = 0.2;
  const rad = (d: number) => d * Math.PI / 180;
  const ankle = { x: 0.5, y: 0.9 };
  const shin = rad(35 * bend); // shin tips forward
  const knee = { x: ankle.x + Math.sin(shin) * L, y: ankle.y - Math.cos(shin) * L };
  const thigh = rad(depth * bend); // thigh swings back
  const hip = { x: knee.x - Math.sin(thigh) * L, y: knee.y - Math.cos(thigh) * L };
  const torso = rad(lean * bend);
  const shoulder = { x: hip.x + Math.sin(torso) * 0.25, y: hip.y - Math.cos(torso) * 0.25 };

  const points: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
  const seen = (p: { x: number; y: number }) => ({ ...p, visibility: 0.95 });
  points[11] = seen(shoulder);
  points[23] = seen(hip);
  points[25] = seen(knee);
  points[27] = seen(ankle);
  // the far shoulder lines up from the side, sticks out from the front
  points[12] = { x: shoulder.x + (facingCamera ? 0.15 : 0.01), y: shoulder.y, visibility: 0.4 };
  return points;
}

function video(reps: { depth: number; lean: number }[], facingCamera = false): PoseFrame[] {
  const frames: PoseFrame[] = [];
  let time = 0;
  const add = (bend: number, rep: { depth: number; lean: number }) => {
    frames.push({ time, points: person(bend, rep.depth, rep.lean, facingCamera) });
    time += 1 / 15;
  };
  for (const rep of reps) {
    for (let i = 0; i < 10; i++) add(0, rep); // stand
    for (let i = 0; i <= 20; i++) add(i / 20, rep); // down
    for (let i = 20; i >= 0; i--) add(i / 20, rep); // up
  }
  for (let i = 0; i < 10; i++) add(0, reps[reps.length - 1]);
  return frames;
}

describe('angles', () => {
  it('knee angle of a straight leg is 180', () => {
    expect(angle({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 })).toBeCloseTo(180);
  });

  it('right angle is 90', () => {
    expect(angle({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
  });

  it('standing straight up has no lean', () => {
    expect(leanAngle({ x: 5, y: 0 }, { x: 5, y: 10 })).toBeCloseTo(0);
    expect(leanAngle({ x: 15, y: 0 }, { x: 5, y: 10 })).toBeCloseTo(45);
  });
});

describe('analyzeSquat', () => {
  it('counts 5 deep reps', () => {
    const result = analyzeSquat(video(Array(5).fill({ depth: 115, lean: 30 })), 1000, 1000);
    expect(result.reps.length).toBe(5);
    expect(result.deepReps).toBe(5);
    expect(result.sideOn).toBe(true);
    expect(result.side).toBe('left');
    expect(result.deepestFrame).not.toBeNull();
  });

  it('marks shallow reps as not deep', () => {
    const result = analyzeSquat(
      video([{ depth: 115, lean: 30 }, { depth: 70, lean: 30 }, { depth: 115, lean: 30 }]),
      1000,
      1000,
    );
    expect(result.reps.length).toBe(3);
    expect(result.reps.map(rep => rep.deep)).toEqual([true, false, true]);
    expect(result.reps[1].tips[0]).toMatch(/lower/);
  });

  it('flags too much forward lean', () => {
    const result = analyzeSquat(video([{ depth: 115, lean: 65 }]), 1000, 1000);
    expect(result.worstLean).toBeGreaterThan(50);
    expect(result.reps[0].tips).toContain('Keep your chest up');
  });

  it('does not count a half squat that never gets low', () => {
    // a 30 degree thigh swing keeps the knee angle above the "going down" line
    const result = analyzeSquat(video([{ depth: 30, lean: 10 }]), 1000, 1000);
    expect(result.reps.length).toBe(0);
    expect(result.message).toMatch(/No full squats/);
  });

  it('notices a video filmed from the front', () => {
    const result = analyzeSquat(video([{ depth: 115, lean: 30 }], true), 1000, 1000);
    expect(result.sideOn).toBe(false);
  });

  it('real video: 2 deep reps filmed from the side', () => {
    // body points MediaPipe found in a real 8.6 second squat video (only the 8 we use)
    const saved = squatSide as { width: number; height: number; ids: number[]; frames: number[][] };
    const frames: PoseFrame[] = saved.frames.map(row => {
      const points: Point[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
      saved.ids.forEach((id, i) => {
        points[id] = { x: row[1 + i * 3], y: row[2 + i * 3], visibility: row[3 + i * 3] };
      });
      return { time: row[0], points };
    });

    const result = analyzeSquat(frames, saved.width, saved.height);
    expect(result.reps.length).toBe(2);
    expect(result.deepReps).toBe(2);
    expect(result.sideOn).toBe(true);
    expect(result.worstLean).toBeLessThan(50);
  });

  it('handles a video with nobody in it', () => {
    const result = analyzeSquat([{ time: 0, points: [] }, { time: 1, points: [] }], 1000, 1000);
    expect(result.reps.length).toBe(0);
    expect(result.framesUsed).toBe(0);
    expect(result.message).toMatch(/couldn't see/);
  });
});
