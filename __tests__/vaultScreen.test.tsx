import React from 'react';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import Vault from '../src/screens/tabs/vault';

const mockSession = { server: 'x', user: { displayName: 'a' } };
const mockTags = [
  { tagId: 1, tagName: 'Prod', tagDescription: '' },
  { tagId: 2, tagName: 'n-ops', tagDescription: '' },
];

jest.mock('@react-native-clipboard/clipboard', () => ({ setString: jest.fn(), getString: jest.fn() }));
jest.mock('../src/lib/session', () => ({ useSession: () => ({ session: mockSession }) }));
jest.mock('../src/lib/dashboard', () => ({ useDashboard: () => ({ tags: mockTags, selectedTagId: null }) }));
jest.mock('../src/lib/ownerConfirm', () => ({ confirmOwner: async () => true }));
jest.mock('../src/lib/router', () => ({ useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]) }));
jest.mock('../src/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: {}, scheme: 'light' }) }));
jest.mock('../src/components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../src/components/Icon', () => ({ Icon: () => null }));
jest.mock('../src/components/Toggle', () => ({ Toggle: () => null }));
jest.mock('../src/components/FormSheet', () => ({ Field: () => null, FormSheet: () => null }));
jest.mock('../src/components/Buttons', () => {
  const { Pressable, Text: T } = require('react-native');
  const Button = ({ label, accessibilityLabel, onPress, children }: any) => (
    <Pressable accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}>
      {children ?? <T>{label}</T>}
    </Pressable>
  );
  return { PressableScale: Button, PrimaryButton: Button, SmallButton: Button, TextButton: Button };
});
jest.mock('../src/components/Page', () => {
  const { Pressable, Text: T, View } = require('react-native');
  return {
    Screen: ({ title, loading, children }: any) => (
      <View>
        <T>{title}</T>
        {loading ? <T>loading</T> : children}
      </View>
    ),
    ListRow: ({ label, onPress, children }: any) => (
      <Pressable accessibilityLabel={label} onPress={onPress}>
        {children}
      </Pressable>
    ),
    ListCard: View,
    HeadButton: () => null,
    GroupTitle: () => null,
    Empty: ({ title }: any) => <T>{title}</T>,
  };
});
jest.mock('../src/lib/api', () => ({
  api: {
    listVaultProjects: async () => [{ projectId: 7, projectName: 'admin-api', description: '', createdAt: '2026-01-01', updatedAt: '2026-01-01', environments: null, details: {} }],
    listSecrets: async (_s: unknown, projectId: number, tagId: number) =>
      tagId === 2 ? [{ secretId: 1, projectId, tagId, name: 'DATABASE_URL', currentVersion: 1, isHidden: false, updatedAt: '2026-01-01' }] : [],
  },
}));

const texts = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const press = (r: ReactTestRenderer, label: string) => act(async () => r.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress());

test('opening a project lists the variables of the environment that has them', async () => {
  const errors = jest.spyOn(console, 'error');
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<Vault />);
  });
  await press(r, 'admin-api');
  expect(texts(r)).toContain('DATABASE_URL');
  expect(errors.mock.calls.filter((c) => /hook/i.test(String(c[0])))).toEqual([]);
  act(() => r.unmount());
});
