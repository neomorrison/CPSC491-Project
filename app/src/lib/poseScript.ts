import type { Point, PoseFrame } from './formCheck';

// The browser code that runs Google's MediaPipe pose model on a video.
// On web it runs right in the page. On a phone it runs inside a hidden WebView
// (see PoseRunner.tsx), since MediaPipe is a web library. Either way the video
// stays on the device, only the model files are downloaded.

export type PoseVideo = { frames: PoseFrame[]; width: number; height: number };

export type PoseRunnerHandle = {
  // finds the body points in every frame (15 per second)
  run: (videoUrl: string, onProgress: (done: number) => void) => Promise<PoseVideo>;
  // a picture of one frame with the leg and back drawn on it, as an image URL
  draw: (videoUrl: string, time: number, points: Point[], side: 'left' | 'right') => Promise<string>;
};

export const FRAMES_PER_SECOND = 15;
export const MAX_SECONDS = 60;

// Plain browser JavaScript, kept as text so the WebView can use the same code.
// It adds window.runPose and window.drawPose.
export const POSE_SCRIPT = `
(function () {
  var CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';
  var landmarker = null;

  async function getLandmarker() {
    if (!landmarker) {
      landmarker = (async function () {
        var vision = await import(CDN + '/vision_bundle.mjs');
        var files = await vision.FilesetResolver.forVisionTasks(CDN + '/wasm');
        function make(delegate) {
          return vision.PoseLandmarker.createFromOptions(files, {
            baseOptions: { modelAssetPath: MODEL, delegate: delegate },
            runningMode: 'VIDEO',
            numPoses: 1
          });
        }
        // the GPU is faster but not every browser has it
        try { return await make('GPU'); } catch (e) { return await make('CPU'); }
      })();
      landmarker.catch(function () { landmarker = null; });
    }
    return landmarker;
  }

  function waitFor(video, eventName) {
    return new Promise(function (resolve, reject) {
      video.addEventListener(eventName, resolve, { once: true });
      video.addEventListener('error', function () { reject(new Error('Could not open that video. Try an MP4 or MOV file.')); }, { once: true });
    });
  }

  async function openVideo(url) {
    var video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await waitFor(video, 'loadeddata');
    // some recorded videos (webm) don't know their length until you jump to the end
    if (!isFinite(video.duration)) {
      video.currentTime = 1e9;
      await waitFor(video, 'seeked');
    }
    return video;
  }

  async function seek(video, time) {
    video.currentTime = time;
    await waitFor(video, 'seeked');
  }

  window.runPose = async function (url, onProgress) {
    var model = await getLandmarker();
    var video = await openVideo(url);
    var length = isFinite(video.duration) ? Math.min(video.duration, ${MAX_SECONDS}) : ${MAX_SECONDS};
    var frames = [];
    for (var i = 0; i / ${FRAMES_PER_SECOND} < length; i++) {
      var time = i / ${FRAMES_PER_SECOND};
      await seek(video, time);
      // the model wants a time in milliseconds that always goes up
      var result = model.detectForVideo(video, Math.round(time * 1000) + 1);
      var person = result.landmarks && result.landmarks[0] ? result.landmarks[0] : [];
      frames.push({
        time: Math.round(time * 1000) / 1000,
        points: person.map(function (p) { return { x: p.x, y: p.y, visibility: p.visibility }; })
      });
      if (onProgress) onProgress(Math.min(1, time / length));
    }
    return { frames: frames, width: video.videoWidth, height: video.videoHeight };
  };

  window.drawPose = async function (url, time, points, side) {
    var video = await openVideo(url);
    await seek(video, time);
    var scale = Math.min(1, 720 / video.videoWidth);
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    var ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // shoulder, hip, knee, ankle
    var ids = side === 'left' ? [11, 23, 25, 27] : [12, 24, 26, 28];
    var line = ids.map(function (id) { return { x: points[id].x * canvas.width, y: points[id].y * canvas.height }; });
    ctx.lineWidth = Math.max(4, canvas.width / 120);
    ctx.strokeStyle = '#00E0C6';
    ctx.beginPath();
    ctx.moveTo(line[0].x, line[0].y);
    for (var j = 1; j < line.length; j++) ctx.lineTo(line[j].x, line[j].y);
    ctx.stroke();
    ctx.fillStyle = '#FF7A45';
    line.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, ctx.lineWidth * 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
    return canvas.toDataURL('image/jpeg', 0.85);
  };
})();
`;
