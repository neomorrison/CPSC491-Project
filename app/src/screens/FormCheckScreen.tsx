import { useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import PoseRunner from '../components/PoseRunner';
import { Action, Page, ui } from '../components/AccountUI';
import { analyzeSquat } from '../lib/formCheck';
import type { FormResult } from '../lib/formCheck';
import type { PoseRunnerHandle } from '../lib/poseScript';
import { errorMessage } from '../lib/challenges';

// Squat form check: pick a video filmed from the side, see reps, depth and lean,
// then log it as a workout. The video never leaves the device.

type Props = {
  onBack: () => void;
  onLogSet: (result: FormResult) => void;
};

type Status = 'pick' | 'working' | 'done';

export default function FormCheckScreen({ onBack, onLogSet }: Props) {
  const runner = useRef<PoseRunnerHandle>(null);
  const [status, setStatus] = useState<Status>('pick');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<FormResult | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function pickVideo() {
    setError('');
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 1 });
    if (picked.canceled || !picked.assets[0] || !runner.current) return;

    const videoUrl = picked.assets[0].uri;
    setStatus('working');
    setProgress(0);
    setResult(null);
    setPicture(null);
    try {
      const video = await runner.current.run(videoUrl, setProgress);
      const checked = analyzeSquat(video.frames, video.width, video.height);
      setResult(checked);
      if (checked.deepestFrame) {
        setPicture(await runner.current.draw(videoUrl, checked.deepestFrame.time, checked.deepestFrame.points, checked.side));
      }
      setStatus('done');
    } catch (e) {
      setError(errorMessage(e));
      setStatus('pick');
    }
  }

  return (
    <Page title="Squat form check" eyebrow="Video upload" onBack={onBack}>
      <PoseRunner ref={runner} />

      {status === 'pick' && (
        <View style={ui.card}>
          <Text style={ui.name}>How to film</Text>
          <Text style={ui.body}>
            Film from the side with your whole body in frame, phone at about hip height.
            Stand all the way up between reps. The video stays on your device.
          </Text>
          {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
          <Action title="Choose a squat video" onPress={() => { void pickVideo(); }} />
        </View>
      )}

      {status === 'working' && (
        <View style={ui.card}>
          <Text style={ui.name}>{progress === 0 ? 'Loading the pose model…' : 'Checking your form…'}</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
          <Text style={ui.body}>{Math.round(progress * 100)}%</Text>
        </View>
      )}

      {status === 'done' && result && (
        <>
          <View style={ui.card}>
            <Text style={ui.name}>{result.message}</Text>
            {!result.sideOn && result.framesUsed > 0 && (
              <Text style={ui.error}>
                It looks like you filmed from the front. Depth is only accurate from the side.
              </Text>
            )}
            {result.reps.length > 0 ? (
              <View style={styles.stats}>
                <Stat label="Reps" value={String(result.reps.length)} />
                <Stat label="To depth" value={`${result.deepReps}/${result.reps.length}`} />
                <Stat label="Most lean" value={`${result.worstLean}°`} />
              </View>
            ) : null}
            {picture && (
              <Image
                source={{ uri: picture }}
                style={styles.picture}
                resizeMode="contain"
                accessibilityLabel="Your lowest rep with your back and leg drawn on"
              />
            )}
          </View>

          {result.reps.map(rep => (
            <View key={rep.number} style={ui.card}>
              <Text style={ui.name}>
                Rep {rep.number}: {rep.deep ? 'good depth' : 'a bit high'}
              </Text>
              <Text style={ui.body}>
                Knee angle {rep.kneeAngle}°, lean {rep.lean}°
              </Text>
              {rep.tips.map(tip => <Text key={tip} style={ui.body}>• {tip}</Text>)}
            </View>
          ))}

          {result.reps.length > 0 ? <Action title="Log this set" onPress={() => onLogSet(result)} /> : null}
          <Action title="Try another video" onPress={() => setStatus('pick')} />
        </>
      )}
    </Page>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={ui.body}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 10, borderRadius: 5, backgroundColor: '#E3EFEF', overflow: 'hidden' },
  fill: { height: 10, backgroundColor: '#006868' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: '#F1F7F7' },
  statValue: { fontFamily: 'Inter_700Bold', fontSize: 22, color: '#006868' },
  picture: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, backgroundColor: '#111' },
});
