import { forwardRef, useImperativeHandle, useRef } from 'react';
import type { ComponentType } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';
import { POSE_SCRIPT } from '../lib/poseScript';
import type { PoseRunnerHandle, PoseVideo } from '../lib/poseScript';

// Phone version: MediaPipe is a web library, so it runs in a hidden WebView.
// The app sends it the video's file path and it sends back the body points.

const PAGE = `<!doctype html><html><body><script>${POSE_SCRIPT}</script><script>
function send(message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); }
window.handle = async function (message) {
  try {
    if (message.type === 'run') {
      var result = await window.runPose(message.url, function (done) { send({ type: 'progress', done: done }); });
      send({ type: 'done', result: result });
    } else {
      send({ type: 'image', url: await window.drawPose(message.url, message.time, message.points, message.side) });
    }
  } catch (error) {
    send({ type: 'error', message: String((error && error.message) || error) });
  }
};
</script></body></html>`;

// react-native-webview's types don't line up with React 19 yet, so loosen them here
const HiddenWebView = WebView as unknown as ComponentType<any>;

type Waiting = {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  onProgress?: (done: number) => void;
};

const PoseRunner = forwardRef<PoseRunnerHandle>(function PoseRunner(_props, ref) {
  const webView = useRef<{ injectJavaScript: (code: string) => void }>(null);
  const waiting = useRef<Waiting | null>(null);

  function ask(message: object, onProgress?: (done: number) => void) {
    return new Promise((resolve, reject) => {
      waiting.current = { resolve, reject, onProgress };
      webView.current?.injectJavaScript(`window.handle(${JSON.stringify(message)}); true;`);
    });
  }

  function onMessage(event: WebViewMessageEvent) {
    const message = JSON.parse(event.nativeEvent.data);
    const current = waiting.current;
    if (!current) return;
    if (message.type === 'progress') {
      current.onProgress?.(message.done);
      return;
    }
    waiting.current = null;
    if (message.type === 'error') current.reject(new Error(message.message));
    else if (message.type === 'done') current.resolve(message.result);
    else current.resolve(message.url);
  }

  useImperativeHandle(ref, () => ({
    run: (url, onProgress) => ask({ type: 'run', url }, onProgress) as Promise<PoseVideo>,
    draw: (url, time, points, side) => ask({ type: 'draw', url, time, points, side }) as Promise<string>,
  }));

  // 1x1 and see-through: it only does the work, the screen shows the results
  return (
    <View style={{ width: 1, height: 1, opacity: 0 }} pointerEvents="none">
      <HiddenWebView
        ref={webView}
        originWhitelist={['*']}
        source={{ html: PAGE, baseUrl: 'file:///' }}
        onMessage={onMessage}
        javaScriptEnabled
        allowFileAccess
        allowFileAccessFromFileURLs
        allowUniversalAccessFromFileURLs
        allowingReadAccessToURL="file:///"
        mediaPlaybackRequiresUserAction={false}
      />
    </View>
  );
});

export default PoseRunner;
