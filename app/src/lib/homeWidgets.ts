import { supabase } from './supabase';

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

export async function saveHomeWidgets(layout: WidgetId[]) {
  const id = await userId();
  const { error } = await supabase.from('home_widgets').upsert(
    WIDGET_IDS.map(widget => ({
      user_id: id,
      widget,
      position: layout.includes(widget) ? layout.indexOf(widget) : layout.length + WIDGET_IDS.indexOf(widget),
      visible: layout.includes(widget),
    })),
    { onConflict: 'user_id,widget' }
  );
  if (error) throw error;
}
