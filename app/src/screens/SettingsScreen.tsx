import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { deleteAccount, logOut } from '../lib/account';
import { errorMessage } from '../lib/challenges';
import AppIcon from '../components/AppIcon';
import { Action, Page, ui } from '../components/AccountUI';
import PasswordScreen from './PasswordScreen';


type Props = { onBack: () => void; onEditProfile: () => void; onAiConnections: () => void };
export default function SettingsScreen({ onBack, onEditProfile, onAiConnections }: Props) {
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  async function perform(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorMessage(e)); }
    finally { pending.current = false; setBusy(false); }
  }
    if (passwordOpen) {
    return (
      <PasswordScreen
        initialMode="change"
        onBack={() => setPasswordOpen(false)}
      />
    );
  }
  return <Page title="Settings" eyebrow="Account controls" onBack={onBack}>
    <View style={ui.card}>
      {([{ title: 
        'Edit Profile', 
        detail: 'Name, avatar, experience', 
        icon: 'profile', action: onEditProfile }, 
        { title: 
        'AI connections', 
        detail: 'Permissions and suggested plans', 
        icon: 'ai', 
        action: onAiConnections }] as const).map(item => 
        <Pressable key={item.title} accessibilityRole="button" disabled={busy} 
        onPress={item.action} style={({ pressed }) => 
        [ui.row, { minHeight: 52, opacity: pressed ? 0.65 : 1 }]}>
          <AppIcon name={item.icon} />
          <View style={ui.grow}>
            <Text style={ui.name}>{item.title}</Text>
          <Text style={ui.body}>{item.detail}</Text>
          </View><Text style={ui.body}>→</Text>
          </Pressable>)}
                <Action
        title="Change Password"
        disabled={busy}
        onPress={() => setPasswordOpen(true)}
      />
    </View>
    <View style={ui.card}><Text style={ui.name}>Account actions</Text>
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      <Action title={busy ? 'Please wait…' : 'Log out'} disabled={busy} onPress={() => { void perform(logOut); }} />
      {/* Inline confirmation also works on Expo web; opening Settings never deletes data. */}
      {confirmDelete ? <View style={{ gap: 12 }}><Text style={ui.name}>Delete your account?</Text><Text style={ui.body}>This permanently deletes your account, workouts, XP, goals, and medals. This cannot be undone.</Text><Action title={busy ? 'Please wait…' : 'Permanently delete account'} danger disabled={busy} onPress={() => { void perform(deleteAccount); }} /><Action title="Cancel" disabled={busy} onPress={() => setConfirmDelete(false)} /></View> : <Action title="Delete account" danger disabled={busy} onPress={() => setConfirmDelete(true)} />}
    </View>
  </Page>;
}
