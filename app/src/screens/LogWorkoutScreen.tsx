import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Switch,
} from 'react-native';
  import { repeatDetails } from '../lib/workouts';
  import type {
    WorkoutType,
    SavedWorkout,
  } from '../lib/workouts';
// every type the backend accepts. The medals use them, for example
// Finding Balance needs a yoga or pilates workout and Breezy needs walks
const WORKOUT_TYPES: WorkoutType[] = [
  'Strength',
  'Cardio',
  'Walking',
  'Yoga',
  'Pilates',
  'Mobility',
  'Hiking',
  'Swimming',
  'Climbing',
  'Sports',
  'Other',
];

// Alert.alert shows nothing in a web browser, so use the browser's confirm there
function askFirst(title: string, message: string, yes: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(title + '\n\n' + message)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}

type LogWorkoutScreenProps = {
  workoutName: string;
  duration: string;
  editingWorkout?: SavedWorkout | null;
  onWorkoutNameChange: (value: string) => void;
  onDurationChange: (value: string) => void;
  onSave: (details: {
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
  }) => void;
  
 onBack: () => void;
  // from the squat form check: the set to fill in, and a way to get there
  startExercises?: { name: string; sets: number; reps: number }[];
  onFormCheck?: () => void;
  lastWorkout?: SavedWorkout; // the newest saved workout, for "Repeat last workout"
  saving?: boolean;
};

export default function LogWorkoutScreen({
  workoutName,
  duration,
  editingWorkout,
  onWorkoutNameChange,
  onDurationChange,
  onSave,
  onBack,
  startExercises,
  onFormCheck,
  lastWorkout,
  saving = false,
}: LogWorkoutScreenProps) {

// true once the user has put something in, so Back knows to ask first.
// a set from the form check counts, because leaving would lose it
const [changed, setChanged] = useState(Boolean(startExercises));

// wraps a setter so using it also marks the form as changed
function edits<T>(setter: (value: T) => void) {
  return (value: T) => {
    setChanged(true);
    setter(value);
  };
}

const [workoutType, setWorkoutType] = useState<WorkoutType>('Strength');

// for the Fresh Air and Expeditionist medals. A hike always counts as outdoors
const [outdoor, setOutdoor] = useState(false);

const [intensity, setIntensity] = useState<
  'Light' | 'Moderate' | 'Hard'
>('Moderate');


const [workoutDate, setWorkoutDate] = useState(() => {
  const today = new Date();

  return [
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
    today.getFullYear(),
  ].join('/');
});

const [workoutTime, setWorkoutTime] = useState(() => {
  const now = new Date();

  return [
    String(now.getHours() % 12 || 12).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join(':');
});

const [timePeriod, setTimePeriod] = useState<'AM' | 'PM'>(
  () => new Date().getHours() >= 12 ? 'PM' : 'AM'
);
const [timeError, setTimeError] = useState('');
const [notes, setNotes] = useState('');

type ExerciseEntry = {
  id: number;
  name: string;
  sets: string;
  reps: string;
  weight: string;
};

const [exercises, setExercises] = useState<ExerciseEntry[]>(() =>
  (startExercises ?? []).map((exercise, index) => ({
    id: index + 1,
    name: exercise.name,
    sets: String(exercise.sets),
    reps: String(exercise.reps),
    weight: '',
  }))
);

useEffect(() => {
  if (!editingWorkout) return;

  setWorkoutType(editingWorkout.workoutType ?? 'Strength');
  setOutdoor(editingWorkout.outdoor ?? false);
  setIntensity(editingWorkout.intensity ?? 'Moderate');

  const [year, month, day] = editingWorkout.date.split('-');
  setWorkoutDate(`${month}/${day}/${year}`);

  if (editingWorkout.startedAt) {
    const [hours, minutes] = editingWorkout.startedAt.split(':');
    const hour = Number(hours);

    setWorkoutTime(
      `${String(hour % 12 || 12).padStart(2, '0')}:${minutes}`
    );

    setTimePeriod(hour >= 12 ? 'PM' : 'AM');
  } else {
    setWorkoutTime('');
    setTimePeriod('AM');
  }

  setNotes(editingWorkout.notes ?? '');

  setExercises(
    (editingWorkout.exercises ?? []).map(exercise => ({
      id: exercise.id,
      name: exercise.name,
      sets: String(exercise.sets),
      reps: String(exercise.reps),
      weight: String(exercise.weight),
    }))
  );

  onWorkoutNameChange(editingWorkout.name);
  onDurationChange(String(editingWorkout.minutes));
}, [editingWorkout]);
const addExercise = () => {
  setChanged(true);
  setExercises(previous => [
    ...previous,
    {
      id: Date.now(),
      name: '',
      sets: '',
      reps: '',
      weight: '',
    },
  ]);
};
const removeExercise = (id: number) => {
  setChanged(true);
  setExercises(previous =>
    previous.filter(exercise => exercise.id !== id)
  );
};
const updateExercise = (
  id: number,
  field: 'name' | 'sets' | 'reps' | 'weight',
  value: string
) => {
  setChanged(true);
  setExercises(previous =>
    previous.map(exercise =>
      exercise.id === id
        ? { ...exercise, [field]: value }
        : exercise
    )
  );
};

const fillFromLast = () => {
  if (!lastWorkout) return;
  const last = repeatDetails(lastWorkout);

  setChanged(true);
  setWorkoutType(last.workoutType);
  setOutdoor(last.outdoor);
  setIntensity(last.intensity);
  setExercises(last.exercises);
  onWorkoutNameChange(last.name);
  onDurationChange(last.minutes);
};

const handleRepeat = () => {
  if (!changed) {
    fillFromLast();
    return;
  }
  askFirst(
    'Use your last workout?',
    'This replaces what you filled in here.',
    'Use it',
    fillFromLast
  );
};

const handleBack = () => {
  if (!changed) {
    onBack();
    return;
  }
  askFirst(
    editingWorkout ? 'Discard your changes?' : 'Discard this workout?',
    editingWorkout
      ? 'The workout stays the way it was.'
      : 'What you filled in will be lost.',
    'Discard',
    onBack
  );
};

const handleSave = () => {

const enteredTime = workoutTime.trim();
let formattedTime: string | null = null;

if (enteredTime !== '') {
  const timeMatch = /^(0?[1-9]|1[0-2]):([0-5]\d)$/.exec(enteredTime);

  if (!timeMatch) {
    setTimeError('Enter a valid time, such as 07:30.');
    return;
  }

  const hour = Number(timeMatch[1]);
  const minutes = timeMatch[2];

  const hour24 = (hour % 12) + (timePeriod === 'PM' ? 12 : 0);

  formattedTime = `${String(hour24).padStart(2, '0')}:${minutes}`;
}

setTimeError('');

  const formattedExercises = exercises
    // skip rows left completely empty. One with numbers but no name gets an error from onSave
    .filter(exercise =>
      [exercise.name, exercise.sets, exercise.reps, exercise.weight].some(value => value.trim() !== ''))
    .map(exercise => ({
      id: exercise.id,
      name: exercise.name.trim(),
      sets: Number(exercise.sets),
      reps: Number(exercise.reps),
      weight: Number(exercise.weight),
    }));

    const dateParts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(workoutDate);

    const formattedDate = dateParts
      ? `${dateParts[3]}-${dateParts[1]}-${dateParts[2]}`
      : workoutDate;
    
    onSave({
      workoutType,
      outdoor: outdoor || workoutType === 'Hiking',
      intensity,
      date: formattedDate,
      startedAt: formattedTime,
      exercises: formattedExercises,
      notes: notes.trim(),
    });
  };
  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {editingWorkout ? 'Edit Workout' : 'Log Workout'}
      </Text>
      {onFormCheck && !startExercises && !editingWorkout && (
        <Pressable accessibilityRole="button" onPress={onFormCheck} hitSlop={8}>
          <Text style={styles.formCheckLink}>Doing squats? Check your form from a video →</Text>
        </Pressable>
      )}
      {lastWorkout && !startExercises && !editingWorkout && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Repeat last workout, ${lastWorkout.name}, ${lastWorkout.minutes} minutes`}
          onPress={handleRepeat}
          style={({ pressed }) => [styles.repeatButton, pressed && { opacity: 0.65 }]}
        >
          <Text style={styles.repeatTitle}>Repeat last workout</Text>
          <Text numberOfLines={1} style={styles.repeatDetails}>
            {lastWorkout.name}, {lastWorkout.minutes} min
          </Text>
        </Pressable>
      )}
        <Text style={styles.label}>Workout type</Text>
        <View style={styles.typeGrid}>
          {WORKOUT_TYPES.map((type) => (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityState={{ selected: workoutType === type }}
              onPress={() => edits(setWorkoutType)(type)}
              style={[
                styles.typeButton,
                styles.typeGridButton,
                workoutType === type && styles.selectedType,
              ]}
            >
              <Text style={styles.typeText}>{type}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.outdoorRow}>
          <Text style={styles.label}>Outdoors</Text>
          <Switch
            accessibilityLabel="Outdoors"
            value={outdoor || workoutType === 'Hiking'}
            onValueChange={edits(setOutdoor)}
            disabled={workoutType === 'Hiking'}
            trackColor={{ true: '#FFAA75', false: '#C2C2C2' }}
          />
        </View>
        {workoutType === 'Other' && (
          <>
            <Text style={styles.label}>Workout name</Text>
            <TextInput
              accessibilityLabel="Workout name"
              placeholder="e.g. Dance class, Boxing"
              value={workoutName}
              onChangeText={edits(onWorkoutNameChange)}
              style={styles.input}
            />
          </>
        )}

      <Text style={styles.label}>Date</Text>

      <TextInput
        accessibilityLabel="Workout date"
        placeholder="MM/DD/YYYY"
        value={workoutDate}
        onChangeText={edits(setWorkoutDate)}
        style={styles.input}
      />

<Text style={styles.label}>Start Time (optional)</Text>

<View style={styles.timeRow}>
  <TextInput
    accessibilityLabel="Workout start time"
    placeholder="HH:MM"
    value={workoutTime}
    onChangeText={edits(setWorkoutTime)}
    maxLength={5}
    style={[styles.input, { flex: 1, minWidth: 0 }]}
  />

  {(['AM', 'PM'] as const).map(period => (
    <Pressable
      key={period}
      accessibilityRole="button"
      accessibilityState={{
        selected: timePeriod === period,
      }}
      onPress={() => edits(setTimePeriod)(period)}
      style={[
        styles.periodButton,
        timePeriod === period && styles.periodSelected,
      ]}
    >
      <Text
        style={[
          styles.periodText,
          timePeriod === period && styles.periodTextSelected,
        ]}
      >
        {period}
      </Text>
    </Pressable>
  ))}
</View>

<Text style={{ fontSize: 12, color: '#526666' }}>
  Example: 07:30 AM. Leave blank if unknown.
</Text>
{timeError !== '' && (
  <Text
    accessibilityRole="alert"
    style={{ color: '#B42318', fontSize: 12 }}
  >
    {timeError}
  </Text>
)}
      <Text style={styles.label}>Duration (minutes)</Text>
      <TextInput
        accessibilityLabel="Workout duration"
        placeholder="e.g. 30"
        keyboardType="number-pad"
        value={duration}
        onChangeText={edits(onDurationChange)}
        style={styles.input}
      />
  {/* WORKOUT INTENSITY */}
<Text style={styles.label}>Intensity</Text>

<View style={styles.typeRow}>
  {(['Light', 'Moderate', 'Hard'] as const).map((option) => (
    <Pressable
      key={option}
      accessibilityRole="button"
      accessibilityState={{ selected: intensity === option }}
      onPress={() => edits(setIntensity)(option)}
      style={[
        styles.typeButton,
        styles.intensityButton,
        intensity === option && styles.selectedType,
      ]}
    >
      <Text style={styles.typeText}>{option}</Text>
    </Pressable>
  ))}
</View>


<View style={styles.exerciseHeader}>
  <Text style={styles.label}>Exercises</Text>

  <Pressable onPress={addExercise} accessibilityRole="button">
    <Text style={styles.addExerciseText}>+ Add Exercise</Text>
  </Pressable>
</View>

{exercises.map((exercise, index) => (

<View key={exercise.id} style={styles.exerciseCard}>
  <View style={styles.exerciseHeader}>
    <Text style={styles.label}>Exercise {index + 1}</Text>

    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove exercise ${index + 1}`}
      onPress={() => removeExercise(exercise.id)}
    >
      <Text style={styles.removeText}>Remove</Text>
    </Pressable>
  </View>
    <TextInput
      accessibilityLabel={`Exercise ${index + 1} name`}
      placeholder="e.g. Goblet Squat"
      value={exercise.name}
      onChangeText={value =>
        updateExercise(exercise.id, 'name', value)
      }
      style={styles.input}
    />

    <View style={styles.typeRow}>
      {([
        { field: 'sets', label: 'Sets', placeholder: '3' },
        { field: 'reps', label: 'Reps', placeholder: '12' },
        { field: 'weight', label: 'Weight (lb)', placeholder: '30' },
      ] as const).map(item => (
        <View key={item.field} style={{ flex: 1 }}>
          <Text style={styles.label}>{item.label}</Text>
          <TextInput
            accessibilityLabel={`Exercise ${index + 1} ${item.label}`}
            placeholder={item.placeholder}
            keyboardType={
              item.field === 'weight' ? 'decimal-pad' : 'number-pad'
            }
            value={exercise[item.field]}
            onChangeText={value =>
              updateExercise(exercise.id, item.field, value)
            }
            style={styles.input}
          />
        </View>
      ))}
    </View>
  </View>
))}

<Text style={styles.label}>Notes (optional)</Text>

<TextInput
  accessibilityLabel="Workout notes"
  placeholder="How did your workout go?"
  value={notes}
  onChangeText={edits(setNotes)}
  multiline
  numberOfLines={4}
  textAlignVertical="top"
  style={[styles.input, styles.notesInput]}
/>

<Pressable
  accessibilityRole="button"
  accessibilityState={{ disabled: saving }}
  disabled={saving}
  style={[styles.button, saving && { opacity: 0.65 }]}
  onPress={handleSave}
>
    <Text style={styles.buttonText}>
    {saving ? 'Saving…' : editingWorkout ? 'Save Changes' : 'Save Workout'}
      </Text>
      </Pressable>
  
      <Pressable accessibilityRole="button" disabled={saving} style={styles.backButton} onPress={handleBack}>
        <Text style={styles.backText}>Back to Home</Text>
      </Pressable>
    </View>
  );  
}

const styles = StyleSheet.create({

timeRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
},

periodButton: {
  paddingHorizontal: 14,
  minHeight: 48,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: '#028A8A',
  justifyContent: 'center',
  alignItems: 'center',
},

periodSelected: {
  backgroundColor: '#028A8A',
},

periodText: {
  color: '#028A8A',
  fontWeight: '600',
},

periodTextSelected: {
  color: '#FFFFFF',
},

  formCheckLink: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: '#006868', marginBottom: 4 },
  repeatButton: {
    minHeight: 56,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#028A8A',
  },
  repeatTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#006868' },
  repeatDetails: { fontFamily: 'Inter_400Regular', fontSize: 12, color: '#526666' },
  container: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 15,
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#494949',
  },
  label: {
    fontSize: 14,
    color: '#494949',
  },
  input: {
    borderWidth: 1,
    borderColor: '#C2C2C2',
    borderRadius: 10,
    padding: 12,
    minHeight: 48,
  },
  button: {
    backgroundColor: '#028A8A',
    padding: 14,
    minHeight: 48,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  backButton: {
    padding: 12,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: '#028A8A',
    fontWeight: '600',
  },
  
typeRow: {
  flexDirection: 'row',
  gap: 8,
},

intensityButton: {
  flex: 1,
  minHeight: 48,
  justifyContent: 'center',
  alignItems: 'center',
},

typeGrid: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'flex-start',
  columnGap: 8,
  rowGap: 10,
},

typeGridButton: {
  flexGrow: 0,
  flexShrink: 0,
  flexBasis: '31%',
  minHeight: 48,
  justifyContent: 'center',
  alignItems: 'center',
},

outdoorRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
},

typeButton: {
  paddingVertical: 12,
  paddingHorizontal: 4,
  borderRadius: 20,
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: '#C2C2C2',
  alignItems: 'center',
},

selectedType: {
  backgroundColor: '#FFAA75',
  borderColor: '#FFAA75',
},

typeText: {
  color: '#494949',
  fontSize: 12,
  fontWeight: '500',
},

exerciseHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
},

addExerciseText: {
  color: '#028A8A',
  fontSize: 14,
  fontWeight: '600',
},

exerciseCard: {
  gap: 10,
  padding: 12,
  borderRadius: 14,
  backgroundColor: '#B7EFDE',
},
removeText: {
  color: '#B42318',
  fontSize: 12,
  fontWeight: '600',
},
notesInput: {
  minHeight: 100,
  paddingTop: 12,
},
});