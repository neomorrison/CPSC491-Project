import { supabase } from './supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const WIDGET_IDS = ['weekly_goal', 'level', 'streak'] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

async function userId() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in to customize Home.');
  return data.user.id;
}

export async function loadHomeWidgets(): Promise<WidgetId[]> {
  const id = await userId();
  const { data, error } = await supabase.from('home_widgets')
    .select('widget, visible, position').eq('user_id', id).in('widget', [...WIDGET_IDS]);
  if (error) throw error;

  const rows = new Map((data ?? []).map(row => [row.widget, row]));
  return WIDGET_IDS.filter(widget => rows.get(widget)?.visible ?? true)
    .sort((a, b) => (rows.get(a)?.position ?? WIDGET_IDS.indexOf(a)) -
      (rows.get(b)?.position ?? WIDGET_IDS.indexOf(b)));
}

// These five cards can move independently. Calendar and shortcuts stay in place.
export const HOME_CARD_IDS = ['workout', 'weekly_goal', 'level', 'streak', 'xp'] as const;
export type HomeCardId = (typeof HOME_CARD_IDS)[number];

export type HomeLayout = {
  cards: HomeCardId[];
  workoutSize: 'original' | 'compact';
  goalStyle: 'bar' | 'ring';
};

export const DEFAULT_HOME_LAYOUT: HomeLayout = {
  cards: [...HOME_CARD_IDS],
  workoutSize: 'original',
  goalStyle: 'bar',
};

export async function loadHomeLayout(): Promise<HomeLayout> {
  const id = await userId();
  const stored = await AsyncStorage.getItem(`ascend:home-layout:v1:${id}`);

  if (stored) {
    const saved = JSON.parse(stored) as HomeLayout;
    return {
      cards: [...new Set(saved.cards.filter(card => HOME_CARD_IDS.includes(card)))],
      workoutSize: saved.workoutSize === 'compact' ? 'compact' : 'original',
      goalStyle: saved.goalStyle === 'ring' ? 'ring' : 'bar',
    };
  }

  // Older accounts only saved visibility for Weekly Goal, Milestone, and Streak.
  const legacy = await loadHomeWidgets();
  return {
    ...DEFAULT_HOME_LAYOUT,
    cards: HOME_CARD_IDS.filter(card => card === 'workout' || card === 'xp' || legacy.includes(card)),
  };
}

export async function saveHomeLayout(layout: HomeLayout) {
  const id = await userId();
  await AsyncStorage.setItem(`ascend:home-layout:v1:${id}`, JSON.stringify(layout));
}
// Keep the older widget editor compatible with its existing Supabase storage.
export async function saveHomeWidgets(layout: WidgetId[]) {
  const id = await userId();
  const { error } = await supabase.from('home_widgets').upsert(
    WIDGET_IDS.map((widget, index) => {
      const position = layout.indexOf(widget);
      return {
        user_id: id,
        widget,
        position: position === -1 ? layout.length + index : position,
        visible: position !== -1,
      };
    }),
    { onConflict: 'user_id,widget' }
  );

  if (error) throw error;
}