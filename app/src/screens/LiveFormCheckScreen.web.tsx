import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import type { ViewStyle } from 'react-native';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Action, ui } from '../components/AccountUI';
import { formCheckAppUrl, formCheckPageUrl, readFormCheckMessage } from '../lib/liveFormCheck';

// Web version of the live push-up form check: the same page as on the phone, in an iframe.
// Taking the iframe away when this screen closes is what turns the camera off.

type Props = { onBack: () => void };

const READY_WAIT = 4000; // after the iframe has loaded, how long the page gets to say it is ready
const LOAD_WAIT = 20000; // and how long it gets to load at all

export default function LiveFormCheckScreen({ onBack }: Props) {
  const screen = useRef<ComponentRef<typeof View>>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [status, setStatus] = useState<'loading' | 'open' | 'failed'>('loading');
  const [cameraProblem, setCameraProblem] = useState(false);
  const [tries, setTries] = useState(0);
  const { width, height } = useWindowDimensions();
  // A phone turned on its side (best for the side view): use the whole window, because the app's
  // header and bottom bar would leave almost no room for the picture.
  const sideways = width > height && height <= 500 && width <= 960;

  // Views stack in the order they are drawn, so the bottom bar would sit on top of this screen.
  // Lift the space around it while it covers the window. The iframe itself can't be moved to
  // another place in the page, because that would reload it and stop the camera.
  useLayoutEffect(() => {
    const around = (screen.current as unknown as HTMLElement | null)?.parentElement;
    if (!around || !sideways) return;
    around.style.zIndex = '100';
    return () => { around.style.zIndex = ''; };
  }, [sideways]);

  const settle = (result: 'open' | 'failed') => setStatus(now => (now === 'loading' ? result : now));

  function failAfter(wait: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => settle('failed'), wait);
  }

  // An iframe says "loaded" even when it only got the browser's error page, so give the page a
  // moment to say it is ready. An older copy of the page never says it, so if it stays quiet,
  // check that it can be reached before calling it broken.
  function onLoaded() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      failAfter(READY_WAIT);
      fetch(formCheckPageUrl(), { method: 'HEAD' })
        .then(answer => settle(answer.ok ? 'open' : 'failed'), () => settle('failed'));
    }, READY_WAIT);
  }

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = readFormCheckMessage(event.data);
      if (message === 'ready') setStatus('open');
      if (message === 'camera-problem') setCameraProblem(true);
      if (message === 'camera-on') setCameraProblem(false);
    }
    window.addEventListener('message', onMessage);
    failAfter(LOAD_WAIT);
    return () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timer.current);
    };
  }, [tries]);

  function tryAgain() {
    setStatus('loading');
    setCameraProblem(false);
    setTries(count => count + 1);
  }

  const openInBrowser = () => { void Linking.openURL(formCheckPageUrl()); };

  return (
    <View ref={screen} style={[styles.screen, sideways && styles.sideways]}>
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
          <iframe
            key={tries}
            ref={frame}
            src={formCheckAppUrl()}
            title="Live push-up form check"
            allow="camera; fullscreen; screen-wake-lock"
            onLoad={onLoaded}
            style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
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
  // 'fixed' only exists on the web, so React Native's types don't list it
  sideways: { position: 'fixed' as ViewStyle['position'], top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 },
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
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16, backgroundColor: '#F1F1F1' },
  card: { width: '100%', maxWidth: 420 },
});
