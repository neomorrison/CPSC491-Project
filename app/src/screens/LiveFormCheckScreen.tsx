import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';
import { Action, ui } from '../components/AccountUI';
import { formCheckAppUrl, formCheckPageUrl, originOf, readFormCheckMessage, staysInFormCheck } from '../lib/liveFormCheck';

// Live push-up form check on the phone. The pose model is a web library, so the camera part is a
// web page shown inside this screen. LiveFormCheckScreen.web.tsx is the same screen for the web.

type Props = { onBack: () => void };

// react-native-webview's types don't line up with React 19 yet, so loosen them here
const PageView = WebView as unknown as ComponentType<any>;

export default function LiveFormCheckScreen({ onBack }: Props) {
  const page = useRef<{ injectJavaScript: (code: string) => void }>(null);
  const [status, setStatus] = useState<'loading' | 'open' | 'failed'>('loading');
  const [cameraProblem, setCameraProblem] = useState(false);
  const [tries, setTries] = useState(0);

  // turn the camera off before the screen goes away
  useLayoutEffect(() => () => {
    page.current?.injectJavaScript('window.ascendStopCamera && window.ascendStopCamera(); true;');
  }, []);

  function tryAgain() {
    setStatus('loading');
    setCameraProblem(false);
    setTries(count => count + 1);
  }

  function onMessage(event: WebViewMessageEvent) {
    const message = readFormCheckMessage(event.nativeEvent.data);
    if (message === 'ready') setStatus('open');
    if (message === 'camera-problem') setCameraProblem(true);
    if (message === 'camera-on') setCameraProblem(false);
  }

  // Our own page stays here. Any other address opens in the browser.
  const onNavigate = useCallback((request: { url: string; isTopFrame?: boolean }) => {
    if (staysInFormCheck(request.url)) return true;
    if (request.isTopFrame !== false) void Linking.openURL(request.url).catch(() => {});
    return false;
  }, []);

  const openInBrowser = () => { void Linking.openURL(formCheckPageUrl()).catch(() => {}); };

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>Live form check</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Workouts" onPress={onBack} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <Text style={styles.backText}>← Workouts</Text>
        </Pressable>
      </View>

      {cameraProblem && status === 'open' && (
        <View style={styles.help}>
          <Text style={[ui.body, ui.grow]}>Camera not working here?</Text>
          <Pressable accessibilityRole="link" onPress={openInBrowser} style={styles.link}>
            <Text style={styles.backText}>Open in browser</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.page}>
        {status !== 'failed' && (
          <PageView
            key={tries}
            ref={page}
            style={styles.web}
            source={{ uri: formCheckAppUrl() }}
            originWhitelist={[originOf(formCheckPageUrl())]}
            onShouldStartLoadWithRequest={onNavigate}
            onMessage={onMessage}
            onLoad={() => setStatus(now => (now === 'failed' ? now : 'open'))}
            onError={() => setStatus('failed')}
            onHttpError={(event: { nativeEvent: { url: string } }) => {
              // a missing cue picture is fine, a missing page is not
              if (event.nativeEvent.url.includes('.html')) setStatus('failed');
            }}
            // the phone closed the page to save memory, so start it again
            onContentProcessDidTerminate={tryAgain}
            onRenderProcessGone={tryAgain}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grant"
            setSupportMultipleWindows={false}
            bounces={false}
            overScrollMode="never"
          />
        )}

        {status === 'loading' && (
          <View style={styles.cover} accessibilityLiveRegion="polite">
            <ActivityIndicator color="#006868" />
            <Text style={ui.body}>Opening the form check…</Text>
          </View>
        )}

        {status === 'failed' && (
          <View style={styles.cover}>
            <View style={[ui.card, styles.card]}>
              <Text accessibilityRole="alert" style={ui.name}>The form check didn't open</Text>
              <Text style={ui.body}>Check your internet connection, then try again.</Text>
              <Action title="Try again" onPress={tryAgain} />
              <Pressable accessibilityRole="link" onPress={openInBrowser} style={[styles.link, styles.center]}>
                <Text style={styles.backText}>Open in browser</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, minHeight: 0, backgroundColor: '#F1F1F1' },
  top: { minHeight: 48, justifyContent: 'center' },
  title: { fontFamily: 'Inter_700Bold', fontSize: 18, color: '#203535', textAlign: 'center' },
  back: { position: 'absolute', left: 4, top: 2, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  backText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: '#006868' },
  pressed: { opacity: 0.65 },
  help: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginBottom: 6, paddingLeft: 16, paddingRight: 8, borderRadius: 18, backgroundColor: '#FFFFFF' },
  link: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  center: { alignSelf: 'center' },
  // the page keeps its own 16px side space, so it fills the screen edge to edge
  page: { flex: 1, minHeight: 0 },
  web: { flex: 1, backgroundColor: '#F1F1F1' },
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16, backgroundColor: '#F1F1F1' },
  card: { width: '100%', maxWidth: 420 },
});
