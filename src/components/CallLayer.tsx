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

import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import {
  AppState,
  BackHandler,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';

import {
  initialsOf,
  PEOPLE,
  personById,
  QUICK_REPLIES,
  SHARED_SCREEN,
  VIDEOS_SHOWN,
  type Call,
  type CallTone,
  type Participant,
} from '@/lib/calls';
import { useCalls } from '@/lib/callState';
import { useColumn } from '@/theme/layout';
import { brand, radius } from '@/theme/tokens';
import { PressableScale } from './Buttons';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const cam = brand.camera;

export function CallAvatar({
  name,
  tone,
  size,
}: {
  name: string;
  tone: CallTone;
  size: number;
}) {
  const t = brand.callTones[tone];
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: t.bg,
        },
      ]}
    >
      <Text f="display700" size={size * 0.36} lh={size * 0.48} color={t.fg}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

/** mm:ss (h:mm:ss) since `from`, ticking. */
function useClock(from: number | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (from === null) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(t);
  }, [from]);
  const s = from === null ? 0 : Math.max(0, Math.floor((now - from) / 1_000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const statusOf = (call: Call, clock: string) =>
  call.connectedAt === null
    ? 'Ringing…'
    : call.videoAsk
    ? `${clock} · asking to switch to video…`
    : `${clock} · preview, no audio is sent`;

/**
 * The call you're in and calls ringing you, drawn over the signed-in screens. Not a Modal on purpose:
 * the PIN lock is pushed above these screens and has to cover the call too.
 */
export function CallLayer() {
  const [{ call, incoming, notice }, dispatch] = useCalls();
  const insets = useSafeAreaInsets();
  return (
    <>
      {call && !call.minimized ? <CallView call={call} /> : null}
      {call?.minimized ? <Pill call={call} /> : null}
      <View
        pointerEvents="box-none"
        style={[styles.toasts, { top: insets.top + 8 }]}
      >
        {notice ? (
          <View accessibilityLiveRegion="polite" style={styles.card}>
            <Text size={13} lh={19} color={cam.text}>
              {notice}
            </Text>
          </View>
        ) : null}
        {incoming.map(i => {
          const from = personById(i.fromId)!;
          return (
            <View key={i.id} style={styles.card}>
              <View style={styles.row}>
                <CallAvatar name={from.name} tone={from.tone} size={40} />
                <View style={styles.flex}>
                  <Text f="body600" size={15} lh={20} color={cam.text}>
                    {i.title ?? from.name}
                  </Text>
                  <Text size={12} lh={16} color={cam.text}>
                    {i.kind === 'group'
                      ? `${from.name} is calling the group`
                      : `Incoming ${i.media} call`}
                  </Text>
                </View>
              </View>
              <View style={styles.row}>
                {i.kind === 'group' ? (
                  <>
                    <Chip
                      label="Join"
                      solid
                      onPress={() =>
                        dispatch({ type: 'join', id: i.id, now: Date.now() })
                      }
                    />
                    <Chip
                      label="Ignore"
                      onPress={() => dispatch({ type: 'dismiss', id: i.id })}
                    />
                  </>
                ) : (
                  <>
                    <Chip
                      label="Video"
                      solid
                      onPress={() =>
                        dispatch({
                          type: 'answer',
                          id: i.id,
                          media: 'video',
                          now: Date.now(),
                        })
                      }
                    />
                    <Chip
                      label="Audio"
                      solid
                      onPress={() =>
                        dispatch({
                          type: 'answer',
                          id: i.id,
                          media: 'audio',
                          now: Date.now(),
                        })
                      }
                    />
                    <Chip
                      label="Decline"
                      onPress={() => dispatch({ type: 'dismiss', id: i.id })}
                    />
                  </>
                )}
              </View>
              {i.kind === 'direct' ? (
                <View style={styles.row}>
                  {QUICK_REPLIES.map(r => (
                    <Chip
                      key={r}
                      label={r}
                      onPress={() =>
                        dispatch({ type: 'dismiss', id: i.id, reply: r })
                      }
                    />
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </>
  );
}

function Pill({ call }: { call: Call }) {
  const [, dispatch] = useCalls();
  const insets = useSafeAreaInsets();
  const clock = useClock(call.connectedAt);
  return (
    <View style={[styles.pill, { bottom: insets.bottom + 12 }]}>
      <PressableScale
        accessibilityLabel={`Return to call with ${call.title}`}
        onPress={() => dispatch({ type: 'minimize', on: false })}
        style={styles.flex}
      >
        <Text f="body600" size={14} lh={19} color={cam.text} numberOfLines={1}>
          {call.title}
        </Text>
        <Text f="mono500" size={12} lh={16} color={brand.mint}>
          {call.connectedAt === null ? 'Ringing…' : clock}
        </Text>
      </PressableScale>
      <Control
        icon={call.muted ? 'micOff' : 'mic'}
        label={call.muted ? 'Unmute' : 'Mute'}
        onPress={() => dispatch({ type: 'mute' })}
      />
      <Control
        icon="hangup"
        label="End call"
        danger
        onPress={() => dispatch({ type: 'end' })}
      />
    </View>
  );
}

function CallView({ call }: { call: Call }) {
  const [, dispatch] = useCalls();
  const insets = useSafeAreaInsets();
  const { landscape } = useColumn();
  const clock = useClock(call.connectedAt);
  const [tab, setTab] = useState<'people' | 'transcript' | 'add' | null>(null);
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(true);
  const { hasPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice('front');

  useEffect(() => {
    const sub = AppState.addEventListener('change', s =>
      setAppActive(s === 'active'),
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!call.camera || hasPermission) return;
    void requestPermission().then(
      ok => ok || dispatch({ type: 'cameraBlocked' }),
    );
  }, [call.camera, hasPermission, requestPermission, dispatch]);

  // Android back shrinks the call instead of leaving the page under it.
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dispatch({ type: 'minimize', on: true });
      return true;
    });
    return () => sub.remove();
  }, [focused, dispatch]);

  const speaker =
    call.people.find(p => p.id === call.speakerId) ?? call.people[0]!;
  const sharer = call.people.find(p => p.id === call.sharedBy);
  const sharing = call.sharedBy === 'me';
  const asker =
    call.handOver?.from === 'me'
      ? call.people.find(x => x.id === call.handOver!.to)
      : undefined;
  const others =
    sharer || sharing
      ? call.people
      : call.people.filter(p => p.id !== speaker.id);
  // Videos past the limit are paused.
  const withVideo = new Set(
    call.people
      .filter(p => p.camera && !p.ringing)
      .slice(0, VIDEOS_SHOWN)
      .map(p => p.id),
  );
  const caption = call.captions ? call.heard[call.heard.length - 1] : undefined;
  const addable = PEOPLE.filter(p => !call.people.some(x => x.id === p.id));
  const toggleTab = (t: typeof tab) => setTab(now => (now === t ? null : t));

  return (
    <View
      accessibilityViewIsModal
      style={[
        StyleSheet.absoluteFill,
        styles.screen,
        {
          paddingTop: insets.top + 6,
          paddingBottom: insets.bottom + 8,
          paddingLeft: insets.left + 12,
          paddingRight: insets.right + 12,
        },
      ]}
    >
      <View style={styles.row}>
        <Control
          icon="chevronDown"
          label="Minimize call"
          onPress={() => dispatch({ type: 'minimize', on: true })}
        />
        <View style={styles.flex}>
          <Text
            f="display600"
            size={18}
            lh={24}
            color={cam.text}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {call.title}
          </Text>
          <Text f="mono400" size={12} lh={16} color={cam.text}>
            {statusOf(call, clock)}
          </Text>
          {call.transcribing ? (
            <Text f="body600" size={12} lh={16} color={brand.mint}>
              Transcribing
            </Text>
          ) : null}
        </View>
        <Control
          icon="userPlus"
          label="Add people"
          on={tab === 'add'}
          onPress={() => toggleTab('add')}
        />
        <Control
          icon="users"
          label="People"
          on={tab === 'people'}
          onPress={() => toggleTab('people')}
        />
        <Control
          icon="scroll"
          label="Transcript"
          on={tab === 'transcript'}
          onPress={() => toggleTab('transcript')}
        />
      </View>

      <View style={[styles.flex, landscape && styles.split]}>
        <View style={styles.flex}>
          <View style={styles.stage}>
            {sharing ? (
              <View style={[styles.bigTile, styles.sharing]}>
                <Icon name="screenShare" size={40} color={brand.mint} />
                <Text
                  f="body600"
                  size={16}
                  lh={22}
                  color={cam.text}
                  align="center"
                >
                  You're sharing your screen
                </Text>
                <Text size={13} lh={19} color={cam.text} align="center">
                  Preview only: nothing on your screen is captured or sent.
                </Text>
                <Chip
                  label="Stop sharing"
                  onPress={() => dispatch({ type: 'share' })}
                />
              </View>
            ) : sharer ? (
              <View style={styles.share}>
                <Text f="body600" size={12} lh={16} color={brand.mint}>
                  {sharer.name} is sharing · {SHARED_SCREEN.title}
                </Text>
                <ScrollView>
                  {SHARED_SCREEN.lines.map(l => (
                    <Text
                      key={l}
                      f="mono400"
                      size={11}
                      lh={17}
                      color={cam.text}
                    >
                      {l}
                    </Text>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <Tile p={speaker} video={withVideo.has(speaker.id)} large />
            )}
          </View>

          {asker ? (
            <View
              accessibilityLiveRegion="polite"
              style={[styles.row, styles.caption]}
            >
              <Text size={14} lh={20} color={cam.text} style={styles.flex}>
                {asker.name.split(' ')[0]} wants to share
              </Text>
              <Chip
                label="Hand over"
                solid
                onPress={() => dispatch({ type: 'handOver' })}
              />
              <Chip
                label="Keep sharing"
                onPress={() => dispatch({ type: 'keepSharing' })}
              />
            </View>
          ) : null}
          {call.handOver?.to === 'me' ? (
            <Text
              size={13}
              lh={19}
              color={cam.text}
              align="center"
              style={styles.caption}
            >
              Asking to share…
            </Text>
          ) : null}

          {caption ? (
            <View style={styles.caption}>
              <Text size={14} lh={20} color={cam.text} align="center">
                <Text f="body600" size={14} color={brand.mint}>
                  {caption.who}:{' '}
                </Text>
                {caption.text}
              </Text>
            </View>
          ) : null}

          <ScrollView
            horizontal
            style={styles.strip}
            contentContainerStyle={styles.row}
          >
            <View style={styles.tile}>
              {call.camera && hasPermission && device ? (
                <Camera
                  style={StyleSheet.absoluteFill}
                  device={device}
                  isActive={focused && appActive}
                  androidPreviewViewType="texture-view"
                />
              ) : null}
              <Text
                f="body600"
                size={11}
                lh={14}
                color={cam.text}
                style={styles.tileName}
              >
                You{call.muted ? ' · muted' : ''}
              </Text>
            </View>
            {others.map(p => (
              <Tile key={p.id} p={p} video={withVideo.has(p.id)} />
            ))}
          </ScrollView>
        </View>

        {tab ? (
          <ScrollView
            style={[
              styles.panel,
              landscape ? styles.panelSide : styles.panelBelow,
            ]}
            contentContainerStyle={styles.panelBody}
          >
            {tab === 'people'
              ? call.people.map(p => (
                  <View key={p.id} style={styles.row}>
                    <CallAvatar name={p.name} tone={p.tone} size={32} />
                    <Text
                      size={14}
                      lh={19}
                      color={cam.text}
                      style={styles.flex}
                    >
                      {p.name}
                    </Text>
                    <Text size={12} lh={16} color={cam.text}>
                      {p.ringing
                        ? 'Ringing…'
                        : [
                            p.muted && 'Muted',
                            p.poor && 'Poor network',
                            p.relayed && 'Relayed',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </Text>
                  </View>
                ))
              : null}
            {tab === 'add'
              ? addable.map(p => (
                  <PressableScale
                    key={p.id}
                    accessibilityLabel={`Add ${p.name}`}
                    onPress={() => dispatch({ type: 'add', personIds: [p.id] })}
                    style={styles.row}
                  >
                    <CallAvatar name={p.name} tone={p.tone} size={32} />
                    <Text
                      size={14}
                      lh={19}
                      color={cam.text}
                      style={styles.flex}
                    >
                      {p.name}
                    </Text>
                    <Icon name="userPlus" size={18} color={brand.mint} />
                  </PressableScale>
                ))
              : null}
            {tab === 'add' && !addable.length ? (
              <Text size={13} lh={19} color={cam.text}>
                Everyone on the team is already here.
              </Text>
            ) : null}
            {tab === 'transcript' ? (
              <>
                <Chip
                  label={
                    call.transcribing
                      ? 'Stop transcribing'
                      : 'Start transcribing'
                  }
                  onPress={() => dispatch({ type: 'transcribe' })}
                />
                {call.heard.map((l, i) => (
                  <Text key={i} size={13} lh={19} color={cam.text}>
                    <Text f="body600" size={13} color={brand.mint}>
                      {l.who}:{' '}
                    </Text>
                    {l.text}
                  </Text>
                ))}
              </>
            ) : null}
          </ScrollView>
        ) : null}
      </View>

      <View style={styles.controls}>
        <Control
          icon={call.muted ? 'micOff' : 'mic'}
          label={call.muted ? 'Unmute' : 'Mute'}
          on={call.muted}
          onPress={() => dispatch({ type: 'mute' })}
        />
        <Control
          icon={call.camera ? 'video' : 'videoOff'}
          label={call.camera ? 'Turn camera off' : 'Turn camera on'}
          on={!call.camera}
          onPress={() => dispatch({ type: 'camera' })}
        />
        <Control
          icon="screenShare"
          label={
            sharing ? 'Stop sharing' : sharer ? 'Ask to share' : 'Share screen'
          }
          on={sharing}
          onPress={() => dispatch({ type: 'share' })}
        />
        <Control
          icon="captions"
          label="Captions"
          on={call.captions}
          onPress={() => dispatch({ type: 'captions' })}
        />
        <Control
          icon="hangup"
          label="End call"
          danger
          onPress={() => dispatch({ type: 'end' })}
        />
      </View>
    </View>
  );
}

/** Someone else's video: a placeholder until there is a media server. */
function Tile({
  p,
  video,
  large,
}: {
  p: Participant;
  video: boolean;
  large?: boolean;
}) {
  const note = p.ringing
    ? 'ringing…'
    : p.camera && !video
    ? 'video paused'
    : p.muted
    ? 'muted'
    : '';
  return (
    <View
      style={[
        large ? styles.bigTile : styles.tile,
        video && { backgroundColor: brand.callTones[p.tone].tile },
      ]}
    >
      <CallAvatar name={p.name} tone={p.tone} size={large ? 96 : 40} />
      <Text
        f="body600"
        size={large ? 14 : 11}
        lh={large ? 19 : 14}
        color={cam.text}
        numberOfLines={1}
        style={styles.tileName}
      >
        {p.name.split(' ')[0]}
        {note ? ` · ${note}` : ''}
      </Text>
    </View>
  );
}

function Control({
  icon,
  label,
  onPress,
  on,
  danger,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  on?: boolean;
  danger?: boolean;
}) {
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={[
        styles.control,
        {
          backgroundColor: danger
            ? brand.callDanger
            : on
            ? cam.text
            : cam.button,
        },
      ]}
    >
      <Icon
        name={icon}
        size={20}
        color={danger ? '#FFFFFF' : on ? brand.ink : cam.text}
      />
    </PressableScale>
  );
}

function Chip({
  label,
  onPress,
  solid,
}: {
  label: string;
  onPress: () => void;
  solid?: boolean;
}) {
  return (
    <PressableScale
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: solid ? brand.mint : cam.button },
      ]}
    >
      <Text
        f="body600"
        size={13}
        lh={18}
        color={solid ? brand.onMint : cam.text}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  split: { flexDirection: 'row', gap: 10 },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  screen: { backgroundColor: brand.camera.bg, gap: 10 },
  toasts: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    gap: 8,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    padding: 14,
    gap: 12,
    borderRadius: radius.card,
    backgroundColor: brand.ink,
    borderWidth: 1,
    borderColor: brand.camera.button,
  },
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    width: '92%',
    maxWidth: 420,
    padding: 8,
    paddingLeft: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.pill,
    backgroundColor: brand.ink,
    borderWidth: 1,
    borderColor: brand.camera.button,
  },
  stage: {
    flex: 1,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: brand.ink,
  },
  sharing: { padding: 16, gap: 10 },
  bigTile: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  share: { flex: 1, padding: 14, gap: 10 },
  caption: { paddingHorizontal: 12, paddingTop: 8 },
  strip: { flexGrow: 0, marginTop: 8 },
  tile: {
    width: 96,
    height: 120,
    borderRadius: radius.tile,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brand.tile,
  },
  tileName: { position: 'absolute', left: 8, right: 8, bottom: 6 },
  panel: { borderRadius: radius.card, backgroundColor: brand.ink },
  panelBelow: { flexGrow: 0, maxHeight: 220, marginTop: 8 },
  panelSide: { flexGrow: 0, width: 260 },
  panelBody: { padding: 12, gap: 10 },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  control: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
