import { useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Action, ui } from '../components/AccountUI';
import { supabase } from '../lib/supabase';
import { passwordIsValid, passwordsMismatch } from '../lib/passwordRules';
import { PasswordChecklist } from './SignUpScreen';

type Props = {
  initialMode: 'change' | 'recover';
  onBack: () => void;
};

export default function PasswordScreen({ initialMode, onBack }: Props) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [verified, setVerified] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');

    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function accountEmail() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (!data.user?.email) throw new Error('This account has no sign-in email.');
    return data.user.email;
  }

  async function sendCode() {
    // From Settings, recover only the account currently signed in.
    const address = initialMode === 'change' ? await accountEmail() : email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      throw new Error('Enter a valid email address.');
    }

    const { error } = await supabase.auth.resetPasswordForEmail(address);
    if (error) throw error;
    setSentTo(address);
    setCode('');
  }

  async function savePassword() {
    if (!passwordIsValid(password) || password !== confirmation) {
      throw new Error('Choose a password that meets the rules and matches in both fields.');
    }

    if (mode === 'change') {
      if (!currentPassword) throw new Error('Enter your current password.');
      const email = await accountEmail();
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (error) throw error;
    } else if (!verified) {
      if (!code.trim()) throw new Error('Enter the code from your email.');

      const { data, error } = await supabase.auth.verifyOtp({
        email: sentTo,
        token: code.trim(),
        type: 'recovery',
      });

      if (error) throw error;
      if (!data.session) throw new Error('Could not verify the recovery session.');
      // If updating fails, the verified session can retry without reusing the code.
      setVerified(true);
      setCode('');
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;

    setCurrentPassword('');
    setPassword('');
    setConfirmation('');
    setUpdated(true);
  }

  async function leaveRecovery() {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
    onBack();
  }

  const recovering = mode === 'recover';
  const waitingForEmail = recovering && !sentTo;
  const mismatch = passwordsMismatch(password, confirmation);
  const readyToSave =
    passwordIsValid(password) &&
    password === confirmation &&
    (recovering ? verified || !!code.trim() : !!currentPassword);
  const title = recovering
    ? waitingForEmail ? 'Forgot Password' : 'Reset Password'
    : 'Change Password';

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      // inside Settings the screen around this one already moves for the keyboard
      automaticallyAdjustKeyboardInsets={initialMode === 'recover'}
      contentContainerStyle={{ padding: 16, gap: 14 }}
    >
      <Text style={ui.title}>{title}</Text>

      <View style={ui.card}>
        {updated ? (
          <Text accessibilityLiveRegion="polite" style={ui.name}>
            Your password was updated.
          </Text>
        ) : waitingForEmail ? (
          initialMode === 'change' ? (
            <Text style={ui.body}>Send a reset code to your account email.</Text>
          ) : (
            <TextInput
              style={ui.input}
              accessibilityLabel="Email address"
              placeholder="Email address"
              value={email}
              onChangeText={setEmail}
              editable={!busy}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
            />
          )
        ) : (
          <>
            {!recovering && (
              <TextInput
                style={ui.input}
                accessibilityLabel="Current password"
                placeholder="Current password"
                value={currentPassword}
                onChangeText={setCurrentPassword}
                editable={!busy}
                secureTextEntry
                autoComplete="current-password"
              />
            )}

            {recovering && !verified && (
              <>
                <Text style={ui.body}>
                  If an account exists for {sentTo}, a reset code was sent.
                </Text>
                <TextInput
                  style={ui.input}
                  accessibilityLabel="Reset code"
                  placeholder="Reset code"
                  value={code}
                  onChangeText={setCode}
                  editable={!busy}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                />
                <Action
                  title="Send another code"
                  disabled={busy}
                  onPress={() => { void run(sendCode); }}
                />
              </>
            )}

            <TextInput
              style={ui.input}
              accessibilityLabel="New password"
              placeholder="New password"
              value={password}
              onChangeText={setPassword}
              editable={!busy}
              secureTextEntry
              autoComplete="new-password"
            />
            <PasswordChecklist password={password} />
            <TextInput
              style={ui.input}
              accessibilityLabel="Confirm new password"
              placeholder="Confirm new password"
              value={confirmation}
              onChangeText={setConfirmation}
              editable={!busy}
              secureTextEntry
              autoComplete="new-password"
              returnKeyType="go"
              onSubmitEditing={() => { if (readyToSave) void run(savePassword); }}
            />
            {mismatch && (
              <Text accessibilityLiveRegion="polite" style={ui.error}>
                Passwords don't match.
              </Text>
            )}
          </>
        )}

        {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}

        {updated ? (
          <Action
            title={recovering ? 'Return to sign in' : 'Done'}
            disabled={busy}
            onPress={() => {
              if (recovering) void run(leaveRecovery);
              else onBack();
            }}
          />
        ) : (
          <>
            <Action
              title={busy ? 'Please wait…' : waitingForEmail ? 'Send reset code' : 'Save password'}
              disabled={busy || (!waitingForEmail && !readyToSave)}
              onPress={() => { void run(waitingForEmail ? sendCode : savePassword); }}
            />
            {!recovering && (
              <Action
                title="Forgot your current password?"
                disabled={busy}
                onPress={() => {
                  setCurrentPassword('');
                  setPassword('');
                  setConfirmation('');
                  setError('');
                  setMode('recover');
                }}
              />
            )}
            <Action
              title={verified ? 'Cancel and sign out' : 'Back'}
              disabled={busy}
              onPress={() => {
                if (verified) void run(leaveRecovery);
                else onBack();
              }}
            />
          </>
        )}
      </View>
    </ScrollView>
  );
}