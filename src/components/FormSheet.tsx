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

import { type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { PressableScale } from './Buttons';
import { Icon } from './Icon';
import { Banner } from './Loading';
import { Text } from './Text';

/** Bottom sheet that holds a form (new project, new key…). */
export function FormSheet({ title, visible, onClose, error, children }: { title: string; visible: boolean; onClose: () => void; error?: string | null; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // A text box removed while still focused logs a "dispatchCommand ... isn't a native component" error, so let go of it first.
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={[styles.scrim, { backgroundColor: colors.sheetScrim }]} onPress={close} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior="padding">
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: insets.bottom + 20, maxHeight: height * 0.9 }]}>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 18 }}>
            <View style={styles.head}>
              <Text f="display600" size={22} lh={28} color={colors.textStrong} accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
              <PressableScale accessibilityLabel="Close" onPress={close} style={styles.close}>
                <Icon name="close" size={20} color={colors.muted} />
              </PressableScale>
            </View>
            {error ? <Banner tone="warn" title={error} /> : null}
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Labelled text box. */
export function Field({ label, hideLabel, ...input }: { label: string; hideLabel?: boolean } & TextInputProps) {
  const { colors, scheme } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {hideLabel ? null : (
        <Text f="body500" size={13} lh={18} color={colors.text2}>
          {label}
        </Text>
      )}
      <TextInput
        placeholderTextColor={colors.muted}
        keyboardAppearance={scheme}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={label}
        {...input}
        style={[styles.input, input.multiline && styles.multiline, { borderColor: colors.line, backgroundColor: colors.field, color: colors.textStrong, fontFamily: fonts.mono400 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1 },
  body: { flexShrink: 1 }, // lets the form scroll instead of being clipped when the sheet hits its max height
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1 },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  sheet: { paddingHorizontal: 24, paddingTop: 32, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderWidth: 1, borderBottomWidth: 0 },
  multiline: { height: 96, paddingTop: 14, textAlignVertical: 'top' },
  input: { height: 52, paddingHorizontal: 14, borderRadius: radius.sm, borderWidth: 1.5, fontSize: 16 },
});
