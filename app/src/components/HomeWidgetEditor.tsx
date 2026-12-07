import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { PanResponder, Text, View } from 'react-native';
import { Action, ui } from './AccountUI';
import { loadHomeWidgets, saveHomeWidgets, WIDGET_IDS } from '../lib/homeWidgets';
import type { WidgetId } from '../lib/homeWidgets';

type Widget = { label: string; preview: string; content: ReactNode };

function DragHandle(props: {
  disabled: boolean;
  onMove: (dy: number) => void;
  onEnd: (dy: number | null) => void;
}) {
  const current = useRef(props);
  current.current = props;
  // Keep the responder's gesture state between drag renders.
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !current.current.disabled,
    onPanResponderMove: (_, gesture) => current.current.onMove(gesture.dy),
    onPanResponderRelease: (_, gesture) => current.current.onEnd(gesture.dy),
    onPanResponderTerminate: () => current.current.onEnd(null),
  }), []);

  return (
    <View {...responder.panHandlers} style={{ padding: 12 }}>
      <Text style={ui.name}>☰ Drag</Text>
    </View>
  );
}

export default function HomeWidgetEditor({ widgets }: { widgets: Record<WidgetId, Widget> }) {
  const [saved, setSaved] = useState<WidgetId[]>([...WIDGET_IDS]);
  const [draft, setDraft] = useState<WidgetId[] | null>(null);
  const [removed, setRemoved] = useState<{ id: WidgetId; index: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const bounds = useRef<Partial<Record<WidgetId, { y: number; height: number }>>>({});
  const [drag, setDrag] = useState<{ id: WidgetId; dy: number } | null>(null);

  async function run(operation: () => Promise<void>, failure: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch {
      setError(failure);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function load() {
    return run(async () => {
      setSaved(await loadHomeWidgets());
      setLoaded(true);
    }, 'Could not load your Home layout. Try again.');
  }

  useEffect(() => { void load(); }, []);

  function finishEditing() {
    setDraft(null);
    setAdding(false);
    setReset(false);
    setRemoved(null);
    setError('');
  }

  function move(id: WidgetId, target: number) {
    setDraft(current => {
      if (!current || !current.includes(id)) return current;
      const next = current.filter(item => item !== id);
      next.splice(Math.max(0, Math.min(target, next.length)), 0, id);
      return next;
    });
  }

  const layout = draft ?? saved;
  const hidden = WIDGET_IDS.filter(id => !layout.includes(id));

  return (
    <View style={{ gap: 14 }}>
      {draft === null ? (
        <Action
          title={busy ? 'Loading layout…' : loaded ? 'Customize Home' : 'Retry loading layout'}
          disabled={busy}
          onPress={() => { if (loaded) setDraft([...saved]); else void load(); }}
        />
      ) : (
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.title}>Customize Home</Text>
          <Action title={adding ? 'Close widget picker' : 'Add widget'}
            disabled={busy} onPress={() => setAdding(value => !value)} />
          {adding && (hidden.length === 0
            ? <Text style={ui.body}>All {WIDGET_IDS.length} widgets are shown. Remove one to make room.</Text>
            : hidden.map(id => (
              <View key={id} style={{ gap: 6 }}>
                <Text style={ui.name}>{widgets[id].label}</Text>
                <Text style={ui.body}>{widgets[id].preview}</Text>
                <Action title={`Add ${widgets[id].label}`} disabled={busy}
                  onPress={() => {
                    setDraft(current => current && !current.includes(id) ? [...current, id] : current);
                    if (removed?.id === id) setRemoved(null);
                  }} />
              </View>
            )))}
          {removed && <Action title={`Undo removing ${widgets[removed.id].label}`} disabled={busy}
            onPress={() => {
              setDraft(current => {
                if (!current || current.includes(removed.id)) return current;
                const next = [...current];
                next.splice(removed.index, 0, removed.id);
                return next;
              });
              setRemoved(null);
            }} />}
          {reset ? (
            <>
              <Text style={ui.body}>Restore the default widgets and order?</Text>
              <Action title="Restore defaults" disabled={busy} onPress={() => {
                setDraft([...WIDGET_IDS]);
                setRemoved(null);
                setReset(false);
              }} />
              <Action title="Keep editing" disabled={busy} onPress={() => setReset(false)} />
            </>
          ) : <Action title="Reset layout" disabled={busy} onPress={() => setReset(true)} />}
          <Action title={busy ? 'Saving…' : 'Done'} disabled={busy} onPress={() => {
            void run(async () => {
              await saveHomeWidgets(draft);
              setSaved([...draft]);
              finishEditing();
            }, 'Could not save the layout. Your changes are still here. Try again.');
          }} />
          <Action title="Cancel" disabled={busy} onPress={finishEditing} />
        </View>
      )}
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      <View style={{ gap: 14 }}>
        {layout.map((id, index) => {
          return (
            <View key={id} onLayout={({ nativeEvent }) => {
              bounds.current[id] = nativeEvent.layout;
            }} style={drag?.id === id ? {
              zIndex: 1, opacity: 0.9, transform: [{ translateY: drag.dy }],
            } : undefined}>
              {draft !== null && (
                <View style={[ui.row, { flexWrap: 'wrap', marginBottom: 8 }]}>
                  <DragHandle
                    disabled={busy}
                    onMove={dy => setDrag({ id, dy })}
                    onEnd={dy => {
                      setDrag(null);
                      const start = bounds.current[id];
                      if (dy === null || !start) return;
                      const center = start.y + start.height / 2 + dy;
                      const target = layout.filter(other => {
                        const box = bounds.current[other];
                        return other !== id && box && center > box.y + box.height / 2;
                      }).length;
                      move(id, target);
                    }}
                  />
                  <Action title={`Move ${widgets[id].label} up`} disabled={busy || index === 0}
                    onPress={() => move(id, index - 1)} />
                  <Action title={`Move ${widgets[id].label} down`} disabled={busy || index === layout.length - 1}
                    onPress={() => move(id, index + 1)} />
                  <Action title={`Remove ${widgets[id].label}`} disabled={busy} onPress={() => {
                    setRemoved({ id, index });
                    setDraft(current => current?.filter(widget => widget !== id) ?? null);
                  }} />
                </View>
              )}
              {widgets[id].content}
            </View>
          );
        })}
      </View>
    </View>
  );
}
