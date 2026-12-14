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

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressableScale, SmallButton, TextButton } from '@/components/Buttons';
import { CallAvatar } from '@/components/CallLayer';
import { Field } from '@/components/FormSheet';
import { Icon, type IconName } from '@/components/Icon';
import {
  Empty,
  GroupTitle,
  ListCard,
  ListRow,
  Screen,
} from '@/components/Page';
import { Text } from '@/components/Text';
import {
  GROUP_LIMIT,
  GROUPS,
  ONGOING,
  PEOPLE,
  type CallMedia,
  type Presence,
} from '@/lib/calls';
import { useCalls } from '@/lib/callState';
import { useTheme } from '@/theme/ThemeProvider';

/** Join a call that's going on, or call someone on the team or a saved group. */
export default function Calls() {
  const { colors } = useTheme();
  const [{ call }, dispatch] = useCalls();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const people = PEOPLE.filter(p => p.name.toLowerCase().includes(q));
  const groups = GROUPS.filter(g => g.name.toLowerCase().includes(q));
  const dot: Record<Presence, string> = {
    available: colors.ok,
    busy: colors.warn,
    dnd: colors.crit,
    away: colors.warn,
    offline: colors.muted,
  };

  const buttons = (name: string, personIds: string[], title?: string) =>
    (['audio', 'video'] as CallMedia[]).map(media => (
      <CallButton
        key={media}
        icon={media === 'audio' ? 'call' : 'video'}
        label={`${media === 'audio' ? 'Audio' : 'Video'} call ${name}`}
        onPress={() =>
          dispatch({ type: 'start', personIds, media, title, now: Date.now() })
        }
      />
    ));

  return (
    <Screen title="Calls">
      <Text size={13} lh={19} color={colors.muted} style={styles.note}>
        Sample data. There is no call server yet, so the other side is
        simulated.
      </Text>

      <GroupTitle title="Happening now" count={ONGOING.length} />
      <ListCard>
        {ONGOING.map((o, i) => (
          <ListRow key={o.id} first={i === 0} label={o.title}>
            <View style={styles.body}>
              <Text f="body600" size={15} lh={20}>
                {o.title}
              </Text>
              <Text size={12} lh={16} color={colors.muted}>
                {o.personIds.length} people · started {o.minutesAgo} min ago
              </Text>
            </View>
            {call?.id === o.id ? (
              <SmallButton
                label="Return"
                variant="outline"
                onPress={() => dispatch({ type: 'minimize', on: false })}
              />
            ) : (
              <SmallButton
                label="Join"
                variant="primary"
                onPress={() =>
                  dispatch({ type: 'join', id: o.id, now: Date.now() })
                }
              />
            )}
          </ListRow>
        ))}
      </ListCard>

      <GroupTitle title="Start a call" />
      <Field
        label="Search people or groups"
        hideLabel
        placeholder="Search people or groups"
        value={query}
        onChangeText={setQuery}
      />
      {groups.length ? (
        <>
          <GroupTitle title="Groups" count={groups.length} />
          <ListCard>
            {groups.map((g, i) => (
              <View
                key={g.id}
                style={[
                  styles.row,
                  i > 0 && { borderTopWidth: 1, borderTopColor: colors.line2 },
                ]}
              >
                <View
                  style={[styles.groupIcon, { backgroundColor: colors.raised }]}
                >
                  <Icon name="users" size={18} color={colors.text2} />
                </View>
                <View style={styles.body}>
                  <Text f="body600" size={15} lh={20}>
                    {g.name}
                  </Text>
                  <Text size={12} lh={16} color={colors.muted}>
                    {g.personIds.length} people
                  </Text>
                </View>
                {buttons(g.name, g.personIds, g.name)}
              </View>
            ))}
          </ListCard>
        </>
      ) : null}
      {people.length ? (
        <>
          <GroupTitle title="Team" count={people.length} />
          <ListCard>
            {people.map((p, i) => (
              <View
                key={p.id}
                style={[
                  styles.row,
                  i > 0 && { borderTopWidth: 1, borderTopColor: colors.line2 },
                ]}
              >
                <View>
                  <CallAvatar name={p.name} tone={p.tone} size={36} />
                  <View
                    style={[
                      styles.presence,
                      {
                        backgroundColor: dot[p.presence],
                        borderColor: colors.surface,
                      },
                    ]}
                  />
                </View>
                <View style={styles.body}>
                  <Text f="body600" size={15} lh={20}>
                    {p.name}
                  </Text>
                  <Text size={12} lh={16} color={colors.muted}>
                    {p.status}
                  </Text>
                </View>
                {buttons(p.name, [p.id])}
              </View>
            ))}
          </ListCard>
        </>
      ) : null}
      {!people.length && !groups.length ? (
        <Empty icon="users" title="No match" body="Try another name." />
      ) : null}

      <Text size={13} lh={19} color={colors.muted} style={styles.about}>
        Calls are never recorded, and nothing is kept after a call ends. Audio
        or video, one-to-one or up to {GROUP_LIMIT} people.
      </Text>
      <TextButton
        label="Ring me (try an incoming call)"
        color={colors.accent}
        onPress={() => dispatch({ type: 'ring', now: Date.now() })}
      />
    </Screen>
  );
}

function CallButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.callBtn, { borderColor: colors.line }]}
    >
      <Icon name={icon} size={18} color={colors.accent} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: 6 },
  row: {
    minHeight: 64,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  body: { flex: 1, paddingVertical: 8 },
  groupIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presence: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  callBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  about: { marginTop: 20 },
});
