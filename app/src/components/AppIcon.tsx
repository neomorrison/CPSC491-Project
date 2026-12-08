import Svg, { Path } from 'react-native-svg';

export type IconName = 'challenge' | 'medal' | 'progress' | 'goals' | 'appearance' | 'ai' | 'settings' | 'profile' | 'workoutPlan';
const paths: Record<IconName, string> = {
  challenge: 'M5 21V3m0 1h13l-3 4 3 4H5',
  medal: 'M8 3l4 6 4-6M6 3h4m4 0h4M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 3 1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2L9 14.3l2-.3Z',
  progress: 'M4 20h17M6 16v-4m6 4V8m6 8V4',
  goals: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5m-5 0 9-9m-5 0h5v5',
  appearance: 'M12 3a9 9 0 0 0 0 18h1a2 2 0 0 0 1-3.7 1.3 1.3 0 0 1 .8-2.3H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8ZM7 10h.1M10 6h.1M15 6h.1M18 10h.1',
  ai: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4',
  settings: 'M9 3h6l.5 3 2 1 2.8-1 3 5-2.3 2v2l2.3 2-3 5-2.8-1-2 1-.5 3H9l-.5-3-2-1-2.8 1-3-5L3 15v-2L.7 11l3-5 2.8 1 2-1Z M12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  profile: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21v-3a8 5 0 0 1 16 0v3',
  // Calendar icon for the recurring workout schedule.
  workoutPlan: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2-2v4m10-4v4M3 10h18m-13 5h2m4 0h2',
};

export default function AppIcon({
  name,
  size = 22,
  color = '#006868',
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={name === 'settings' ? '-2 0 28 28' : '0 0 24 24'}
    >
      <Path
        d={paths[name]}
        fill="none"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}