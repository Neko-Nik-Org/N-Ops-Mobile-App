/*
 * Copyright (C) 2026 Neko Nik <nikhil@nekonik.com>
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3
 * as published by the Free Software Foundation.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * version 3 along with this program. If not, see
 * <https://www.gnu.org/licenses/>.
 */

import Clipboard from '@react-native-clipboard/clipboard';
import { useCallback, useEffect, useState } from 'react';
import { AppState, BackHandler, ScrollView, View } from 'react-native';

import { PressableScale, TextButton } from '@/components/Buttons';
import { Field } from '@/components/FormSheet';
import { Icon, type IconName } from '@/components/Icon';
import { Text } from '@/components/Text';
import { Toggle } from '@/components/Toggle';
import { useFocusEffect } from '@/lib/router';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

export const MASK = '••••••••••••';

/** How long a copied secret stays on the clipboard. */
const CLIPBOARD_CLEAR_MS = 30_000;

/** Copies a secret, then clears it after a short while unless something else was copied since. */
export function copySecret(secret: string) {
  Clipboard.setString(secret);
  setTimeout(() => void Clipboard.getString().then((now) => now === secret && Clipboard.setString('')).catch(() => undefined), CLIPBOARD_CLEAR_MS);
}

/** Revealed values by id. Forgotten when the page is left or the app goes to the background. */
export function useRevealed() {
  const [shown, setShown] = useState<Record<number, string>>({});
  useFocusEffect(useCallback(() => () => setShown({}), []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'background' && setShown({}));
    return () => sub.remove();
  }, []);
  const show = (id: number, value: string) => setShown((s) => ({ ...s, [id]: value }));
  const hide = (id: number) => setShown(({ [id]: _, ...rest }) => rest);
  return { shown, show, hide };
}

/** "‹ Projects" link, also wired to Android's back button while the page is in view. */
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        onPress();
        return true;
      });
      return () => sub.remove();
    }, [onPress]),
  );
  return (
    <PressableScale accessibilityLabel={`Back to ${label}`} onPress={onPress} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name="chevronLeft" size={16} color={colors.accent} strokeWidth={2.2} />
      <Text f="body600" size={14} lh={20} color={colors.accent}>
        {label}
      </Text>
    </PressableScale>
  );
}

export function IconAction({ icon, label, onPress, active }: { icon: 'eye' | 'eyeOff' | 'copy' | 'check'; label: string; onPress: () => void; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={18} color={active ? colors.accent : colors.muted} />
    </PressableScale>
  );
}

/** Bordered icon-only button for a page's action row; `label` is what screen readers say. */
export function ToolButton({ icon, label, onPress, disabled, danger }: { icon: 'pencil' | 'trash' | 'upload' | 'download'; label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}>
      <Icon name={icon} size={20} color={danger ? colors.danger : colors.text} />
    </PressableScale>
  );
}

export function ProjectTile({ name }: { name: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.okSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text f="mono600" size={20} lh={26} color={colors.accent}>
        {name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/** A project's sections, as in the Admin UI. */
export const SECTIONS = [
  { key: 'env', label: 'Environment variables', icon: 'key' },
  { key: 'configs', label: 'Config files', icon: 'fileCog' },
  { key: 'notes', label: 'Notes', icon: 'notebook' },
  { key: 'certs', label: 'Certificates', icon: 'award' },
] as const satisfies ReadonlyArray<{ key: string; label: string; icon: IconName }>;
export type Section = (typeof SECTIONS)[number]['key'];

export function Tabs({ current, onSelect, envCount }: { current: Section; onSelect: (s: Section) => void; envCount?: number }) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16, borderBottomWidth: 1, borderBottomColor: colors.line }} contentContainerStyle={{ gap: 20 }}>
      {SECTIONS.map((s) => {
        const on = s.key === current;
        return (
          <PressableScale key={s.key} accessibilityLabel={s.label} accessibilityState={{ selected: on }} onPress={() => onSelect(s.key)} style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 2, borderBottomColor: on ? colors.accent : 'transparent' }}>
            <Icon name={s.icon} size={16} color={on ? colors.accent : colors.muted} />
            <Text f={on ? 'body600' : 'body500'} size={14} lh={19} color={on ? colors.textStrong : colors.muted}>
              {s.label}
            </Text>
            {s.key === 'env' && envCount !== undefined ? (
              <Text f="mono500" size={12} lh={16} color={colors.muted}>
                {envCount}
              </Text>
            ) : null}
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={{ paddingHorizontal: 14, height: 36, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: on ? colors.accent : colors.line }}>
      <Text f="body500" size={13} color={on ? colors.accent : colors.text2}>
        {label}
      </Text>
    </PressableScale>
  );
}

export function Note({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text size={13} lh={19} color={colors.muted} style={{ marginTop: 12, marginLeft: 4 }}>
      {children}
    </Text>
  );
}

export function Card({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ marginTop: 16, padding: 16, gap: 14, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>{children}</View>;
}

/** Secret value input, masked until "Show". */
export function ValueField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { colors } = useTheme();
  const [show, setShow] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text f="body500" size={13} lh={18} color={colors.text2}>
          {label} *
        </Text>
        <TextButton label={show ? 'Hide' : 'Show'} size={13} color={colors.accent} onPress={() => setShow((v) => !v)} />
      </View>
      {/* React Native can't mask a multiline box, so it is only multiline while shown. */}
      <Field label={label} value={value} onChangeText={onChange} secureTextEntry={!show} multiline={show} hideLabel />
    </View>
  );
}

export function HiddenToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text f="body500" size={14} lh={19} color={colors.textStrong}>
          Hidden
        </Text>
        <Text size={12} lh={17} color={colors.muted}>
          Servers and API keys can read it, but nobody can reveal, copy or export it.
        </Text>
      </View>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel="Hidden value" />
    </View>
  );
}
