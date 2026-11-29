import { forwardRef, useImperativeHandle } from 'react';
import { POSE_SCRIPT } from '../lib/poseScript';
import type { PoseRunnerHandle } from '../lib/poseScript';

// Web version: runs MediaPipe right in the page, nothing to show on screen.

type PoseWindow = Window & {
  runPose?: PoseRunnerHandle['run'];
  drawPose?: PoseRunnerHandle['draw'];
};

function loadScript() {
  const page = window as PoseWindow;
  if (!page.runPose) {
    const script = document.createElement('script');
    script.textContent = POSE_SCRIPT;
    document.head.appendChild(script);
  }
  return page as Required<PoseWindow>;
}

const PoseRunner = forwardRef<PoseRunnerHandle>(function PoseRunner(_props, ref) {
  useImperativeHandle(ref, () => ({
    run: (url, onProgress) => loadScript().runPose(url, onProgress),
    draw: (url, time, points, side) => loadScript().drawPose(url, time, points, side),
  }));
  return null;
});

export default PoseRunner;
