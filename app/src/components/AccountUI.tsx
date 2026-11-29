import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
export function Action({ title, onPress, disabled = false, danger = false }: { title: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [ui.button, danger && ui.danger, (disabled || pressed) && { opacity: 0.65 }]}><Text style={ui.buttonText}>{title}</Text></Pressable>;
}
export function Page({ title, eyebrow, onBack, children }: { title: string; eyebrow: string; onBack: () => void; children: ReactNode }) {
  return <View style={ui.page}><Pressable accessibilityRole="button" onPress={onBack} style={ui.back}><Text style={ui.body}>← Back</Text></Pressable><Text style={ui.eyebrow}>{eyebrow}</Text><Text style={ui.title}>{title}</Text>{children}</View>;
}
export const ui = StyleSheet.create({
  page: { gap: 14, paddingBottom: 24 }, back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, eyebrow: { fontFamily: 'Inter_400Regular', fontSize: 12, letterSpacing: 1, color: '#494949' }, title: { fontFamily: 'Inter_700Bold', fontSize: 24, color: '#494949' }, card: { padding: 18, borderRadius: 20, backgroundColor: '#FFFFFF', gap: 14 }, name: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: '#494949' }, body: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18, color: '#727272' }, error: { fontFamily: 'Inter_400Regular', fontSize: 12, color: '#A32929', lineHeight: 18 }, button: { minHeight: 44, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 22, backgroundColor: '#006868', alignItems: 'center', justifyContent: 'center' }, danger: { backgroundColor: '#B42318' }, buttonText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: '#FFFFFF' }, input: { backgroundColor: '#FFFFFF', minHeight: 44, borderWidth: 1, borderColor: '#D4E7E7', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontFamily: 'Inter_400Regular', fontSize: 14, color: '#494949' }, row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, grow: { flex: 1, minWidth: 0 },
});
