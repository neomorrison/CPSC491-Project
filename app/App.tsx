import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { StatusBar } from 'expo-status-bar'; 
import BottomNav from './src/components/BottomNav'; 
import HomeScreen from './src/screens/HomeScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ScreenActions from './src/components/ScreenActions';
import HomeSummary from './src/components/HomeSummary';
import ProgressScreen from './src/screens/ProgressScreen';
import LogWorkoutScreen from './src/screens/LogWorkoutScreen';
import ChallengesScreen from './src/screens/ChallengesScreen';
import AchievementsScreen from './src/screens/AchievementsScreen';
import FormCheckScreen from './src/screens/FormCheckScreen';
import LiveFormCheckScreen from './src/screens/LiveFormCheckScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import WorkoutResult from './src/components/WorkoutResult';
import type { SavedResult } from './src/components/WorkoutResult';
import AuthGate from './src/components/AuthGate';
import OAuthConsentScreen from './src/screens/OAuthConsentScreen';
import { pendingConsentId } from './src/lib/oauthConsent';
import HomeCustomizeButton from './src/components/HomeCustomizeButton';
import { DEFAULT_HOME_LAYOUT } from './src/lib/homeWidgets';
import type { HomeLayout } from './src/lib/homeWidgets';
import { supabase } from './src/lib/supabase';
import {
  fetchProfile,
  hasWorkouts,
  updateProfile,
} from './src/lib/profile';

import type { ProfileChanges } from './src/lib/profile';
import {
  loadOnboardingSkipped,
  saveOnboardingSkipped,
  shouldShowOnboarding,
} from './src/lib/onboarding';
import {
  fetchProgress,
  fetchRewardNames,
  fetchWorkouts,
  editWorkout,
  logWorkout,
  deleteWorkout,
  nextFrameUnlockXp,
  WorkoutRejected,
} from './src/lib/workouts';
import type
{ Progress,
  SavedWorkout,
  WorkoutType,
} from './src/lib/workouts';
import { fetchTodaysPlan } from './src/lib/plans';
import type { TodaysPlan } from './src/lib/plans';

// The font for the whole app 
import { useFonts, Inter_300Light, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold} from '@expo-google-fonts/inter';

import {
    Alert, LogBox, Platform, Pressable, SafeAreaView, ScrollView, StatusBar as NativeStatusBar, 
    StyleSheet, Text,TextInput, View, useWindowDimensions, } 
    from 'react-native'; 



const colors = {
    background: '#F1F1F1', text: '#203535', muted: '#526666', 
    teal: '#087F80', orange: '#FFAB73', pink: '#FFADDD', mint: '#B5EDDD',
}; 


// Keeps the header below the iPhone clock and notch, and the bottom bar above the home line.
// React Native would rather have us use a separate package, but its own version still works.
LogBox.ignoreLogs(['SafeAreaView has been deprecated']);
const Shell = Platform.OS === 'ios' ? SafeAreaView : View;

// Workouts are saved in Supabase (see src/lib/workouts.ts)
type Workout = SavedWorkout;

// Alert.alert shows nothing in a web browser, so use the browser's alert there
function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(title + '\n\n' + message);
  else Alert.alert(title, message);
}

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
function ProgressBar({ value, total }: { value: number; total:number }) {
    const percent = 
    total > 0 
       ? Math.max(0, Math.min(100, value / total 
    * 100))
        : 0; 
    return <View accessible accessibilityRole="progressbar" accessibilityLabel="Progress"
    accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }} style={styles.track}>
    <View style ={[styles.fill, { width: `${percent}%` }]} /></View>; 

}

export default function App() {
  // Opened by an AI assistant asking to connect: show the consent screen instead of the app.
  // AuthGate still makes the user sign in first.
  const consentId = pendingConsentId();

  return (
    <AuthGate>
      {consentId ? <OAuthConsentScreen authorizationId={consentId} /> : <MainApp />}
    </AuthGate>
  );
}


function MainApp() {
    const { height: windowHeight } = useWindowDimensions(); 
    const [fontsLoaded, fontError] = useFonts({
       Inter_300Light,
       Inter_400Regular,
       Inter_500Medium,
       Inter_600SemiBold,
       Inter_700Bold,
       Inter_800ExtraBold,
    });
    // Bottom Nav button 
   const [screen, setScreen] = useState<
  | 'Home'
  | 'Workouts'
  | 'Log'
  | 'Progress'
  | 'Profile'
  | 'Challenges'
  | 'Achievements'
  | 'FormCheck'
  | 'LiveFormCheck'
>('Home');

const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

// Reset scroll position whenever the active screen changes.
useEffect(() => {
  scrollRef.current?.scrollTo({ y: 0, animated: false });
}, [screen]);

// Keep the new Home layout state for ordering, visibility, and card sizes.
const [homeLayout, setHomeLayout] = useState<HomeLayout>(DEFAULT_HOME_LAYOUT);

const [medalsReturn, setMedalsReturn] = useState<
  'Home' | 'Profile' | 'Challenges'
>('Profile');
    const [profile, setProfile] = useState({
      displayName: '', 
      weeklyTarget: '', 
      experience: '', 
      plannedDays: [] as string [],
      theme: 'default',
    });
    const [profileLoading, setProfileLoading] = useState(true);
    const [profileError, setProfileError] = useState('');
    const [profileReload, setProfileReload] = useState(0);
    // The first time setup. Decided once when the profile loads, and after that only the
    // setup screen closes it, so saving halfway through doesn't make it disappear.
    const [showOnboarding, setShowOnboarding] = useState(false);

    useEffect(() => {
      let active = true;

      setProfileLoading(true);
      setProfileError('');

      fetchProfile()
        .then(async savedProfile => {
          // still part of loading, so Home never shows for a moment before the setup screen
          const needsOnboarding =
            shouldShowOnboarding(savedProfile, false) &&
            shouldShowOnboarding(savedProfile, await onboardingSkipped()) &&
            !(await hasWorkouts());
          if (!active) return;

          setShowOnboarding(needsOnboarding);

          setProfile(previous => ({
            ...previous,
            ...savedProfile,
          }));
        })
        .catch(error => {
          if (!active) return;

         setProfileError(
           error instanceof Error
             ? error.message
             : 'Unable to load your profile.'
         );
       })
       .finally(() => {
         if (active) setProfileLoading(false);
       });

       return () => {
        active = false;
      };
    }, [profileReload]);

// the saved session has the user id, so this doesn't need the network
async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

// if this can't be read, show the setup screen. They can always skip it again
async function onboardingSkipped(): Promise<boolean> {
  try {
    const userId = await currentUserId();
    return userId ? await loadOnboardingSkipped(userId) : false;
  } catch {
    return false;
  }
}

// saveProfile already reloaded the progress, so Home opens with the setup XP
function finishOnboarding() {
  setShowOnboarding(false);
  setScreen('Home');
}

function skipOnboarding() {
  setShowOnboarding(false);
  setScreen('Home');
  // close first: if saving this fails, the worst case is seeing the setup again next time
  currentUserId()
    .then(userId => userId ? saveOnboardingSkipped(userId) : undefined)
    .catch(error => console.warn('Could not remember the skipped setup', error));
}

async function saveProfile(changes: ProfileChanges) {
  const savedProfile = await updateProfile(changes);

  // Update the visible profile only after Supabase confirms saving.
  setProfile(previous => ({
    ...previous,
    ...savedProfile,
  }));
  await refreshData();
}

const [workouts, setWorkouts] = useState<Workout[]>([]);
const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);

const [workoutSearch, setWorkoutSearch] = useState('');
const [monthOverrides, setMonthOverrides] =
  useState<Record<string, boolean>>({});

const groupedWorkouts = Object.entries(
  [...workouts]
    .filter(workout =>
      workout.name.toLowerCase().includes(
        workoutSearch.trim().toLowerCase()
      )
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .reduce<Record<string, Workout[]>>((groups, workout) => {
      const monthKey = workout.date.slice(0, 7);

      if (!groups[monthKey]) {
        groups[monthKey] = [];
      }

      groups[monthKey].push(workout);
      return groups;
    }, {})
);

    const [progress, setProgress] = useState<Progress | null>(null);
    const [todaysPlan, setTodaysPlan] = useState<TodaysPlan | undefined>(undefined);
    const [saving, setSaving] = useState(false);
    // what the "Workout saved" pop up shows. null = closed
    const [savedResult, setSavedResult] = useState<SavedResult | null>(null);
    // filled in when the user logs a set from the squat form check
    const [startExercises, setStartExercises] = useState<{ name: string; sets: number; reps: number }[]>();
    const [goodFormReps, setGoodFormReps] = useState<number>();
    const [workoutName, setWorkoutName] = useState('');
    const [duration, setDuration] = useState('');

  // XP, level, streak and workout history all come from the backend
      async function refreshData() {
        try {
                    // Let workout history and progress load if the plan request fails.
          const [nextProgress, nextWorkouts, planResult] = await Promise.all([
            fetchProgress(),
            fetchWorkouts(),
            fetchTodaysPlan().then(
              plan => ({ ok: true as const, plan }),
              error => ({ ok: false as const, error }),
            ),
          ]);

          setProgress(nextProgress);
          setWorkouts(nextWorkouts);

          if (planResult.ok) {
            setTodaysPlan(planResult.plan);
          } else {
            console.warn('Could not load today’s workout plan', planResult.error);
          }
        } catch (error) {
          notify(
            'Could not load your progress',
            error instanceof Error
              ? error.message
              : 'Try again in a moment.'
          );
        }
      }

    useEffect(() => {
      refreshData();
    }, []);

    const now = new Date();
    const today = dateKey(now);
    // weeks run Monday to Sunday, the same as weekly goals on the backend
    const weekStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - ((now.getDay() + 6) % 7)
    );

    const week = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(weekStart); date.setDate(date.getDate() + index); return date;
    });
    const weeklyKeys = new Set(week.map(dateKey));
    const weeklyWorkouts = workouts.filter(w => weeklyKeys.has(w.date));
    // Counted the way the backend counts the weekly goal: at least 10 minutes, and only from
    // the day the goal was made
    const goalStart = progress?.weeklyGoalStart ?? '';
    const weeklyGoalWorkouts = weeklyWorkouts.filter(
      w => w.minutes >= 10 && w.date >= goalStart
    ).length;
    const target = progress?.weeklyTarget ?? 0;
    const streak = progress?.streak ?? 0;
    const xp = progress?.totalXp ?? 0;
    const level = progress?.level ?? 1;
    const levelXp = progress?.xpIntoLevel ?? 0;
    const nextLevelXp = progress?.xpForNextLevel ?? 100;
    const medals = progress?.medals ?? 0;

// Empties the form and goes back to the list
function closeLogForm() {
  setEditingWorkout(null);
  setWorkoutName('');
  setDuration('');
  setStartExercises(undefined);
  setGoodFormReps(undefined);
  setScreen('Workouts');
}

async function saveWorkout(details: {
  workoutType: WorkoutType;
  outdoor: boolean;
  intensity: 'Light' | 'Moderate' | 'Hard';
  date: string;
  startedAt: string | null;
  exercises: {
    id: number;
    name: string;
    sets: number;
    reps: number;
    weight: number;
  }[];
  notes: string;
}) {

  const minutes = Number(duration);

  const finalWorkoutName =
    details.workoutType === 'Other'
      ? workoutName.trim()
      : details.workoutType;
  // Validate workout name and duration
  if (!Number.isInteger(minutes) || minutes <= 0) {
    notify(
      'Check workout',
      'Enter a positive whole number of minutes.'
    );
    return;
  }
  if (!finalWorkoutName) {
    notify(
      'Check workout',
      'Enter a workout name for Other.'
    );
    return;
  }

  const dateMatch =
  /^(\d{4})-(\d{2})-(\d{2})$/.exec(details.date);
  if (!dateMatch) {

    notify('Invalid date', 'Use MM/DD/YYYY format.');
    return;
  }

  const [, year, month, day] = dateMatch.map(Number);
  const parsedDate = new Date(year, month - 1, day);

  if (
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() !== month - 1 ||
    parsedDate.getDate() !== day
  ) {
    notify('Invalid date', 'Enter a real calendar date.');
    return;
  }

  // Validate exercise details
  const invalidExercise = details.exercises.some(
    exercise =>
      !exercise.name.trim() ||
      !Number.isInteger(exercise.sets) ||
      exercise.sets <= 0 ||
      !Number.isInteger(exercise.reps) ||
      exercise.reps <= 0 ||
      !Number.isFinite(exercise.weight) ||
      exercise.weight < 0
  );

  if (invalidExercise) {
    notify(
      'Check exercises',
      'Enter a name and valid sets, reps, and weight for each exercise.'
    );
    return;
  }

  // Send it to the backend, which works out the XP, streak and rewards
  if (saving) return;
  setSaving(true);

try {
  const workoutData = {
    title: finalWorkoutName,
    minutes,
    startedAt: details.startedAt,
    date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    workoutType: details.workoutType,
    outdoor: details.outdoor,
    intensity: details.intensity,
    exercises: details.exercises,
    notes: details.notes,
    // reps from the squat form check, only for a new workout
    goodFormReps: editingWorkout ? undefined : goodFormReps,
  };

  if (editingWorkout) {
    // Update the existing workout
    const result = await editWorkout(
      editingWorkout.id,
      workoutData
    );

    const xpMessage =
      result.xpChange > 0
        ? `+${result.xpChange} XP`
        : result.xpChange < 0
          ? `${Math.abs(result.xpChange)} XP removed`
          : 'No XP change';

    notify(
      'Workout updated',
      `${finalWorkoutName} was updated.\n\n` +
      `${xpMessage}\n` +
      `Total XP: ${result.totalXp}\n` +
      `Level: ${result.level}\n` +
      `Current streak: ${result.streak} days`
    );

    await refreshData();
    closeLogForm();
  } else {
    // Save a brand-new workout
    const reward = await logWorkout(workoutData);
    const names = await fetchRewardNames(reward);

    // the list loads behind the pop up, so it's ready when they press Done
    closeLogForm();
    setSavedResult({ workoutName: finalWorkoutName, minutes, reward, names });
    void refreshData(); // it's saved, so don't hold the Save button for the list
  }
  } catch (error) {
    if (error instanceof WorkoutRejected) {
      notify('Check workout', error.details.length > 0 ? error.details.join('\n') : error.message);
    } else {
      notify('Not saved', error instanceof Error ? error.message : 'Try again.');
    }
  } finally {
    setSaving(false);
  }
}

async function handleDeleteWorkout(workout: Workout) {
  const performDelete = async () => {
    if (saving) return;

    setSaving(true);

try {
  const result = await deleteWorkout(workout.id);

  await refreshData();

  const xpMessage =
    result.xpChange < 0
      ? `${Math.abs(result.xpChange)} XP removed`
      : result.xpChange > 0
        ? `+${result.xpChange} XP`
        : 'No XP change';

  notify(
    'Workout deleted',
    `${workout.name} was deleted.\n\n` +
    `${xpMessage}\n` +
    `Total XP: ${result.totalXp}\n` +
    `Level: ${result.level}\n` +
    `Current streak: ${result.streak} days`
  );
}
    catch (error) {
      notify(
        'Delete failed',
        error instanceof Error
          ? error.message
          : 'Unable to delete workout.'
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteWarning =
    'The XP from this workout will be removed and your streak may change. This can\'t be undone.';

  if (Platform.OS === 'web') {
    const confirmed = window.confirm(
      `Delete "${workout.name}"?\n\n${deleteWarning}`
    );

    if (confirmed) {
      await performDelete();
    }
  } else {
    Alert.alert(
      `Delete "${workout.name}"?`,
      deleteWarning,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void performDelete();
          },
        },
      ]
    );
  }
}
  function handleEditWorkout(workout: Workout) {
    setEditingWorkout(workout);
    setStartExercises(undefined);
    setGoodFormReps(undefined);
    setWorkoutName(workout.name);
    setDuration(String(workout.minutes));
    setScreen('Log');
}
function handleNewWorkout() {
  setEditingWorkout(null);
  setStartExercises(undefined);
  setGoodFormReps(undefined);
  setWorkoutName('');
  setDuration('');
  setScreen('Log');
}
    const button = (label: string, action: () => void) => <Pressable accessibilityRole="button"
      onPress={action} style ={styles.primaryButton}><Text style={styles.buttonText}>{label}</Text></Pressable>;
    if (fontError) {
  return (
    <View>
      <Text>
        Unable to load Inter: {fontError.message}
      </Text>
    </View>
  );
}

if (!fontsLoaded) {
  return (
    <View>
      <Text>Loading fonts…</Text>
    </View>
  );
}

if (profileLoading) {
  return (
    <View style={{ flex: 1, padding: 24, justifyContent: 'center' }}>
      <Text>Loading your profile…</Text>
    </View>
  );
}

if (profileError) {
  return (
    <View
      style={{
        flex: 1,
        padding: 24,
        justifyContent: 'center',
        gap: 16,
      }}
    >
      <Text>Unable to load your profile: {profileError}</Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => setProfileReload(value => value + 1)}
      >
        <Text style={{ color: '#006868' }}>Try again</Text>
      </Pressable>

      {/* so a broken or deleted account can't get stuck here */}
      <Pressable
        accessibilityRole="button"
        onPress={() => supabase.auth.signOut({ scope: 'local' })} // works offline too
      >
        <Text style={{ color: '#B42318' }}>Log out</Text>
      </Pressable>
    </View>
  );
}

if (showOnboarding) {
  return (
    <View
      style={[
        styles.root,
        Platform.OS === 'web' && { height: windowHeight },
      ]}
    >
      <StatusBar style="dark" />
      <OnboardingScreen
        displayName={profile.displayName}
        experience={profile.experience}
        plannedDays={profile.plannedDays}
        onSave={saveProfile}
        onDone={finishOnboarding}
        onSkip={skipOnboarding}
      />
    </View>
  );
}
      return (
         <Shell 
              style={[
                styles.root,
                Platform.OS === 'web' && { height: windowHeight },
              ]}
            >
        <StatusBar style="dark" />

        {/* Brand appears on all main screens and the home renders its own circles inside the gradient  */}
        <View style={styles.screenActions}>
        <Text style={styles.brand}>Ascend</Text>

          {screen !== 'Home' && (
    <ScreenActions
      onNavigate={destination => setScreen(destination)}
      onChallenges={() => setScreen('Challenges')}
    />
   )}
   </View>

    {screen === 'LiveFormCheck' ? (
      // the camera view fills the space between the header and the bottom bar, so no scrolling
      <View style={styles.fullScreenArea}>
        <LiveFormCheckScreen onBack={() => setScreen('Workouts')} />
      </View>
    ) : (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={[
       styles.content,
       screen === 'Home' && styles.homeContent,
    ]}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets // scrolls the field above the iPhone keyboard
      keyboardShouldPersistTaps="handled"
    >
          {/* Home receives shared data and navigation callbacks from App. */}
{screen === 'Home' && (
  <HomeScreen
    displayName={profile.displayName}
    challengesCompleted={progress?.challengesCompleted ?? 0}
    challengesTotal={progress?.challengesTotal}
    plan={todaysPlan}
    medalsEarned={medals}
    medalsTotal={progress?.medalsTotal}
    workoutsLoggedToday={
      workouts.filter(workout => workout.date === today).length
    }
    actions={
      <ScreenActions
        leadingAction={<HomeCustomizeButton onChange={setHomeLayout} />}
        onNavigate={destination => setScreen(destination)}
        onChallenges={() => setScreen('Challenges')}
      />
    }
    onChallenges={() => setScreen('Challenges')}

    summary={workout =>
       <HomeSummary
          layout={homeLayout}
          workout={workout}
          weeklyWorkouts={weeklyGoalWorkouts}
          weeklyTarget={target}
          totalXp={xp}
          level={level}
          xpIntoLevel={levelXp}
         xpForNextLevel={nextLevelXp}
         rank={
           level >= 20 ? 'Legend' :
           level >= 15 ? 'Athlete' :
           level >= 10 ? 'Grinder' :
           level >= 5 ? 'Regular' :
           'Starter'
        }
        streak={streak}
        bestStreak={progress?.bestStreak}
        weeklyRewardXp={progress?.weeklyGoalXp}
        frameUnlockXp={nextFrameUnlockXp(level)}
      />
    }
    onMedals={() => {
       setMedalsReturn('Home');
       setScreen('Achievements');
    }}
    onProgress={() => setScreen('Progress')}
    onOpenWorkout={() => setScreen('Workouts')}
  />
)}


       {/* PROFILE BLOCK for receiving shared user data from App. */}
       {screen === 'Profile' && (
         <ProfileScreen
           displayName={profile.displayName}
           experience={profile.experience}
           plannedDays={profile.plannedDays}
           rank={
              level >= 20 ? 'Legend' :
              level >= 15 ? 'Athlete' :
              level >= 10 ? 'Grinder' :
              level >= 5 ? 'Regular' :
              'Starter'
           }
           level={level}
           xpIntoLevel={levelXp}
           xpForNextLevel={nextLevelXp}
           onSaveProfile={saveProfile}
           onGoalsChanged={() => { void refreshData(); }}
          onWorkoutPlanSaved={() => {
             // Reload today's card without touching workout history or goal state.
             void fetchTodaysPlan()
               .then(setTodaysPlan)
               .catch(() => {
                 notify('Workout plan saved', 'Home could not refresh. Reopen the app to reload it.');
               });
           }}
           onOpenAchievements={() => {
           setMedalsReturn('Profile');
           setScreen('Achievements');
          }}
           latestMedals={progress?.latestMedals}
           activeGoals={progress?.activeGoals}
           themeId={profile.theme}
           onThemeSaved={theme =>
             setProfile(previous => ({
               ...previous,
               theme,
             }))
           }
        />
      )}

{screen === 'Challenges' && (
  <ChallengesScreen
    onBack={() => setScreen('Home')}
    onViewMedals={() => {
      setMedalsReturn('Challenges');
      setScreen('Achievements');
    }}
  />
)}

{screen === 'Achievements' && (
  <AchievementsScreen
    onBack={() => setScreen(medalsReturn)}
  />
)}



   {/* PROGRESS SCREEN */}
  
{screen === 'Progress' && (
  <ProgressScreen
    totalXp={xp}
    level={level}
    xpIntoLevel={levelXp}
    xpForNextLevel={nextLevelXp}
    totalWorkouts={workouts.length}
    weeklyWorkouts={weeklyWorkouts.length}
    totalMinutes={workouts.reduce(
      (sum, workout) => sum + workout.minutes,
      0
    )}
    streak={streak}
    workouts={workouts.map(workout => ({
      date: workout.date,
      minutes: workout.minutes,
    }))}
  />
)}


{/* LOG WORKOUT SCREEN */}

{screen === 'Log' && (
  <LogWorkoutScreen
    key={editingWorkout?.id ?? (startExercises ? 'from-form-check' : 'new-workout')}
    editingWorkout={editingWorkout}
    workoutName={workoutName}
    duration={duration}
    onWorkoutNameChange={setWorkoutName}
    onDurationChange={setDuration}
    onSave={saveWorkout}
    onBack={() => setScreen('Home')}
    startExercises={startExercises}
    saving={saving}
    // history is oldest first
    lastWorkout={workouts[workouts.length - 1]}
    onFormCheck={() => setScreen('FormCheck')}
  />
)}

{screen === 'FormCheck' && (
  <FormCheckScreen
    onBack={() => setScreen('Workouts')}
    onLogSet={result => {
      // an edit they left open would load over the squat set
      if (editingWorkout) {
        setEditingWorkout(null);
        setDuration('');
      }
      setWorkoutName('Squats');
      setStartExercises([{ name: 'Squat', sets: 1, reps: result.reps.length }]);
      setGoodFormReps(result.deepReps);
      setScreen('Log');
    }}
  />
)}

{/* WORKOUT HISTORY SCREEN */}
{screen === 'Workouts' && (
  <View style={{ gap: 16 }}>
    <Text style={styles.workoutTitle}>My Workouts</Text>

    <Text style={styles.caption}>
      Your recent workout activity
    </Text>

    {button('Live form check (push-ups)', () => setScreen('LiveFormCheck'))}
    <Text style={[styles.caption, { textAlign: 'center' }]}>or</Text>
    {button('Check my squat form', () => setScreen('FormCheck'))}
    <TextInput
      style={styles.workoutSearchInput}
      placeholder="Search workouts..."
      placeholderTextColor="#526666"
      accessibilityLabel="Search workouts by name"
      value={workoutSearch}
      onChangeText={setWorkoutSearch}
      autoCorrect={false}
      returnKeyType="search"
    />

    {workouts.length === 0 ? (
      <View style={styles.card}>
        <Text style={styles.body}>
          You haven't logged any workouts yet.
        </Text>

        <Text style={styles.caption}>
          Start your fitness journey by logging your first workout!
        </Text>

        {button('Log Your First Workout', handleNewWorkout)}

        </View>
    ) : groupedWorkouts.length === 0 ? (
      <View style={styles.card}>
        <Text style={styles.title}>
          No matching workouts
        </Text>

        <Text style={styles.caption}>
          Try searching for a different workout name.
        </Text>

        {button('Clear Search', () => setWorkoutSearch(''))}
      </View>
    ) : (

groupedWorkouts.map(([monthKey, monthWorkouts], index) => {
  const isSearching = workoutSearch.trim().length > 0;

  const isExpanded =
    isSearching || (monthOverrides[monthKey] ?? (index === 0));

  return (
    <View key={monthKey} style={{ gap: 12 }}>
      <Pressable
        style={styles.monthHeader}
        accessibilityRole="button"
        accessibilityState={{
          expanded: isExpanded,
          disabled: isSearching,
        }}
        disabled={isSearching}
        onPress={() =>
          setMonthOverrides(previous => ({
            ...previous,
            [monthKey]: !isExpanded,
          }))
        }
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.monthHeading}>
            {new Date(`${monthKey}-01T00:00:00`).toLocaleDateString(
              'en-US',
              { month: 'long', year: 'numeric' }
            )}
          </Text>

          <Text style={styles.caption}>
            {monthWorkouts.length}{' '}
            {monthWorkouts.length === 1 ? 'workout' : 'workouts'}
          </Text>
        </View>

        <Text style={styles.monthArrow}>
          {isExpanded ? '⌃' : '⌄'}
        </Text>
      </Pressable>

      {isExpanded && monthWorkouts.map((workout) => (
        <View key={workout.id} style={styles.card}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Text style={[styles.title, { flex: 1 }]}>
            {workout.name}
          </Text>

          <View
            style={{
              backgroundColor: '#B7EFDE',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 12,
            }}
          >
            <Text
              style={{
                color: '#006868',
                fontWeight: '700',
                fontSize: 14,
              }}
            >
              {workout.xpEarned > 0 ? '+' : ''}
              {workout.xpEarned} XP
            </Text>
          </View>
        </View>

          <Text style={styles.body}>
            Duration: {workout.minutes} minutes
          </Text>
 
          <Text style={styles.caption}>
            Date: {(() => {
              const [year, month, day] = workout.date.split('-');
              return `${month}/${day}/${year}`;
            })()}
          </Text>

          {workout.startedAt && (
  <Text style={styles.caption}>
    Start Time: {(() => {
      const [hours, minutes] = workout.startedAt.split(':');
      const hour = Number(hours);
      const period = hour >= 12 ? 'PM' : 'AM';

      return `${hour % 12 || 12}:${minutes} ${period}`;
    })()}
  </Text>
)}
          {workout.workoutType && (
            <Text style={styles.body}>
              Type: {workout.workoutType}
            </Text>
          )}

          {workout.intensity && (
            <Text style={styles.body}>
              Intensity: {workout.intensity}
            </Text>
          )}

          {workout.exercises && workout.exercises.length > 0 && (
            <View style={{ gap: 8, marginTop: 8 }}>
              <Text style={styles.title}>Exercises</Text>

              {workout.exercises.map((exercise) => (
                <View
                  key={exercise.id}
                  style={{
                    backgroundColor: '#B7EFDE',
                    padding: 12,
                    borderRadius: 12,
                    gap: 4,
                  }}
                >
                  <Text style={styles.title}>
                    {exercise.name}
                  </Text>

                  <Text style={styles.body}>
                    {exercise.sets} sets × {exercise.reps} reps
                  </Text>

                  <Text style={styles.caption}>
                    Weight: {exercise.weight} lb
                  </Text>
                </View>
              ))}
            </View> 
          )}

          {/* WORKOUT NOTES */}
          {workout.notes && (
            <View style={{ marginTop: 8, gap: 4 }}>
              <Text style={styles.title}>Notes</Text>
              <Text style={styles.body}>
                {workout.notes}
              </Text>
            </View>
          )}

{/* EDIT WORKOUT BUTTON */}
<Pressable
  accessibilityRole="button"
  accessibilityLabel={`Edit ${workout.name}`}
  disabled={saving}
  onPress={() => handleEditWorkout(workout)}
  style={{
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#028A8A',
    alignItems: 'center',
    opacity: saving ? 0.5 : 1,
  }}
>
  <Text
    style={{
      color: '#028A8A',
      fontWeight: '600',
    }}
  >
    Edit Workout
  </Text>
</Pressable>

{/* DELETE WORKOUT BUTTON */}
<Pressable
  accessibilityRole="button"
  accessibilityLabel={`Delete ${workout.name}`}
  disabled={saving}
  onPress={() => {
    void handleDeleteWorkout(workout);
  }}
  style={{
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#B42318',
    alignItems: 'center',
    opacity: saving ? 0.5 : 1,
  }}
>
  <Text
    style={{
      color: '#B42318',
      fontWeight: '600',
    }}
  >
    Delete Workout
  </Text>
  </Pressable>
</View>
    ))}
  </View>
  );
})
)}

    {workouts.length > 0 &&
     button('+ Log Another Workout', handleNewWorkout)}
  </View>
)}

</ScrollView>
    )}
    <BottomNav
  selected={
    screen === 'Challenges'
      ? 'Home'
      : screen === 'Achievements'
        ? 'Profile'
        : screen === 'FormCheck' || screen === 'LiveFormCheck'
          ? 'Workouts'
          : screen
  }
  onSelect={(destination) => {
    if (destination === 'Log') {
      handleNewWorkout();
    } else {
      setScreen(destination);
    }
  }}

/>
    <WorkoutResult
      result={savedResult}
      onDone={() => {
        setSavedResult(null);
        setScreen('Workouts');
      }}
    />
</Shell>
 );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderColor: '#B5CCCC', borderRadius: 12, padding: 12, minHeight: 48, color: colors.text },
   root: {
  flex: Platform.OS === 'web' ? undefined : 1,
  width: '100%',
  maxWidth: Platform.OS === 'web' ? 390 : undefined,
  marginHorizontal: 'auto',
  alignSelf: 'center',
  backgroundColor: colors.background,
  overflow: 'hidden',
  paddingTop:
    Platform.OS === 'android'
      ? (NativeStatusBar.currentHeight ?? 0)
      : 0,
},

scroll: {
  flex: 1,
  minHeight: 0,
},

fullScreenArea: {
  flex: 1,
  minHeight: 0,
},

content: {
  padding: 16,
  gap: 16,
  paddingBottom: 100,
},
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between' 
},
  brand: { 
    fontSize: 18, 
    fontWeight: '700', 
    color: colors.teal 
},
  menu: { 
    minWidth: 44, 
    minHeight: 44, 
    alignItems: 'center', 
    justifyContent: 'center' 
},
  menuText: { 
    fontSize: 20, 
    color: colors.teal
},
  greeting: { 
    gap: 4 
},
  name: { 
    fontSize: 30, 
    fontWeight: '700', 
    color: colors.text 
},
  body: { 
    fontSize: 15, 
    color: colors.text 
},
  caption: { 
    fontSize: 13, 
    color: colors.muted 
},
  calendar: { 
    flexDirection: 'row', 
    gap: 4 
},
  day: { 
    flex: 1, 
    alignItems: 'center', 
    paddingVertical: 12, 
    gap: 8, 
    borderRadius: 14 
},
  selectedDay: { 
    backgroundColor: colors.orange 
},

homeContent: {
  padding: 0,
  paddingBottom: 24,
  gap: 0,
},


  dayLabel: { 
    fontSize: 11, 
    color: colors.text 
},
  dayNumber: { 
    fontSize: 16, 
    fontWeight: '600', 
    color: colors.text 
},
  row: { 
    flexDirection: 'row', 
    gap: 12 
},
  shortcut: { 
    flex: 1, 
    padding: 16, 
    gap: 12, 
    borderRadius: 18, 
    minHeight: 100 
},
  card: { 
    padding: 16, 
    gap: 12, 
    borderRadius: 18, 
    backgroundColor: '#FFFFFF' 
},
  half: { 
    flex: 1, 
    minWidth: 0 
},
  title: { 
    fontFamily: 'Inter_600SemiBold', 
    fontSize: 16, 
    color: colors.text 
},
  workoutTitle: { 
    fontSize: 26, 
    fontWeight: '700', 
    color: colors.text 
},
  primaryButton: { 
    minHeight: 48, 
    padding: 12, 
    borderRadius: 24,
    backgroundColor: colors.teal, 
    alignItems: 'center', 
    justifyContent: 'center' 
},
  buttonText: { 
    color: '#FFFFFF', 
    fontWeight: '600', 
    fontSize: 15 
},
  track: { 
    height: 8, 
    borderRadius: 4, 
    backgroundColor: '#F1F1F1', 
    overflow: 'hidden' 
},
  fill: { 
    height: '100%', 
    backgroundColor: colors.teal, 
    borderRadius: 4 
},
  stat: { 
    fontSize: 24, 
    fontWeight: '700', 
    color: colors.text 
},
  demoNote: { 
    fontSize: 12, 
    textAlign: 'center', 
    color: colors.muted 
},
  nav: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 4, 
    backgroundColor: colors.teal,
    paddingHorizontal: 8, 
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 34 : 16,
    borderTopLeftRadius: 18, 
    borderTopRightRadius: 18 
},
  navItem: { 
    flex: 1, 
    minHeight: 48, 
    alignItems: 'center', 
    justifyContent: 'center' 
},
  navText: { 
    color: '#FFFFFF', 
    fontSize: 11 
},
  activeNav: { 
    fontWeight: '800', 
    textDecorationLine: 'underline' 
},
  logButton: { 
    backgroundColor: colors.orange, 
    borderRadius: 16 
},
  logText: { 
    color: colors.text, 
    fontWeight: '700' 
},

screenActions: {
  position: 'relative', 
  paddingHorizontal: 16, 
  paddingTop: 12, 
  paddingBottom: 8, 
  gap: 12, 
  backgroundColor: '#F1F1F1', 
  zIndex: 20, 
  flexShrink: 0, 
},

monthHeading: {
  fontSize: 20,
  fontWeight: '700',
  color: '#203535',
},

monthHeader: {
  backgroundColor: '#FFFFFF',
  borderRadius: 14,
  padding: 16,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
},

monthArrow: {
  fontSize: 24,
  fontWeight: '600',
  color: '#028A8A',
},

workoutSearchInput: {
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: '#D1DEDE',
  borderRadius: 12,
  paddingHorizontal: 16,
  paddingVertical: 12,
  fontSize: 16,
  color: '#203535',
  minHeight: 48,
},
});