import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CallLayer } from '../src/components/CallLayer';
import { CallsProvider } from '../src/lib/callState';
import Calls from '../src/screens/tabs/calls';

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-vision-camera', () => ({
  Camera: () => null,
  useCameraDevice: () => undefined,
  useCameraPermission: () => ({
    hasPermission: false,
    requestPermission: async () => false,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: {}, scheme: 'light' }),
}));
jest.mock('../src/components/Text', () => ({
  Text: require('react-native').Text,
}));
jest.mock('../src/components/Icon', () => ({ Icon: () => null }));
jest.mock('../src/components/FormSheet', () => ({ Field: () => null }));
jest.mock('../src/components/Buttons', () => {
  const { Pressable } = require('react-native');
  const Button = ({ label, accessibilityLabel, onPress, children }: any) => (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
    >
      {children}
    </Pressable>
  );
  return { PressableScale: Button, SmallButton: Button, TextButton: Button };
});
jest.mock('../src/components/Page', () => {
  const { View } = require('react-native');
  return {
    Screen: View,
    ListRow: View,
    ListCard: View,
    GroupTitle: () => null,
    Empty: () => null,
  };
});

test('video call: rings, connects, reports a blocked camera, minimizes and ends', async () => {
  jest.useFakeTimers();
  let r!: ReactTestRenderer;
  const has = (label: string) =>
    r.root.findAll(
      n => n.props.accessibilityLabel === label && !!n.props.onPress,
    ).length > 0;
  const press = async (label: string) =>
    act(async () =>
      r.root
        .findAll(
          n => n.props.accessibilityLabel === label && !!n.props.onPress,
        )[0]!
        .props.onPress(),
    );
  await act(async () => {
    r = create(
      <CallsProvider>
        <Calls />
        <CallLayer />
      </CallsProvider>,
    );
  });
  await press('Video call Arjun Kumar');
  expect(has('Turn camera on')).toBe(true); // permission refused
  await act(async () => jest.advanceTimersByTime(3_000));
  await press('Minimize call');
  expect(has('Return to call with Arjun Kumar')).toBe(true);
  await press('End call');
  expect(has('End call')).toBe(false);
  await act(async () => r.unmount());
  jest.useRealTimers();
});
