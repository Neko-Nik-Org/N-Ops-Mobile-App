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

/**
 * N-Ops Calls, following the Admin UI. Sample data: the Main API has no call endpoints or media server yet,
 * so the other side is simulated. Nothing is kept after a call ends.
 */

export type CallMedia = 'audio' | 'video';
export type CallTone = 'mint' | 'violet' | 'amber' | 'pink' | 'grey';
export type Presence = 'available' | 'busy' | 'dnd' | 'away' | 'offline';

export interface Person {
  id: string;
  name: string;
  tone: CallTone;
  presence: Presence;
  status: string;
}

export const PEOPLE: Person[] = [
  {
    id: 'arjun',
    name: 'Arjun Kumar',
    tone: 'violet',
    presence: 'available',
    status: 'Available',
  },
  {
    id: 'priya',
    name: 'Priya Shah',
    tone: 'pink',
    presence: 'busy',
    status: 'In a call · you can still ring',
  },
  {
    id: 'dev',
    name: 'Dev Menon',
    tone: 'amber',
    presence: 'available',
    status: 'Available',
  },
  {
    id: 'meera',
    name: 'Meera Iyer',
    tone: 'violet',
    presence: 'dnd',
    status: 'Do not disturb',
  },
  {
    id: 'kabir',
    name: 'Kabir Rao',
    tone: 'amber',
    presence: 'away',
    status: 'Away · last seen 2h ago',
  },
  {
    id: 'sara',
    name: 'Sara Thomas',
    tone: 'mint',
    presence: 'offline',
    status: 'Offline · rings their phone',
  },
  {
    id: 'rohan',
    name: 'Rohan Das',
    tone: 'grey',
    presence: 'available',
    status: 'Available',
  },
];

export const GROUPS = [
  {
    id: 'backend',
    name: 'Backend',
    personIds: ['arjun', 'dev', 'priya', 'meera', 'kabir', 'rohan'],
  },
  {
    id: 'oncall',
    name: 'On-call this week',
    personIds: ['arjun', 'dev', 'sara'],
  },
];

export const ONGOING = [
  {
    id: 'g-war-room',
    title: 'Infra war-room',
    personIds: ['arjun', 'dev', 'priya', 'meera'],
    startedBy: 'arjun',
    minutesAgo: 12,
  },
];

/** What Dev's shared screen shows on the sample war-room call. */
export const SHARED_SCREEN = {
  title: 'Logs · prod-db-01 · postgresql',
  lines: [
    '09:40:11 ERROR could not extend file: No space left on device',
    '09:40:12 ERROR database system is shutting down',
    '09:40:58 INFO  health check failed 3/3, paging failover',
    '09:41:03 INFO  failover: promoting replica-2 (lag 41.2 s)',
    '09:41:06 INFO  database system is ready to accept connections',
    '09:58:40 INFO  archive_command restored, pg_wal 31% free',
  ],
};

const GROUP_SCRIPT = [
  {
    id: 'arjun',
    text: 'Okay, everyone hear me? Prod DB went read-only at 9:40.',
  },
  { id: 'dev', text: 'Primary lost its disk. Failover picked replica-2.' },
  { id: 'meera', text: 'API error rate is back under one percent now.' },
  {
    id: 'arjun',
    text: 'Failover kicked in at 9:41, but the replica was about 40 seconds behind.',
  },
  { id: 'dev', text: 'I see it in the logs. Sharing my screen in a sec.' },
  {
    id: 'priya',
    text: 'Status page is updated. Customers saw about a minute of failed writes.',
  },
];

const DIRECT_SCRIPT = [
  'Hey, I can hear you. What do you need?',
  'Got it, opening the laptop now.',
  'I see it too. Give me a minute to check the logs.',
  'Okay, that should be fixed. Can you check from your side?',
];

export const RING_MS = 30_000;
export const GROUP_LIMIT = 16;
export const VIDEOS_SHOWN = 6;
export const QUICK_REPLIES = ['Call you in 10', 'In a meeting', 'Text me'];

export interface Participant {
  id: string;
  name: string;
  tone: CallTone;
  muted: boolean;
  camera: boolean;
  poor?: boolean;
  relayed?: boolean;
  ringing?: boolean;
}

export interface Call {
  id: string;
  kind: 'direct' | 'group';
  title: string;
  media: CallMedia;
  connectedAt: number | null;
  ringingSince: number;
  people: Participant[];
  muted: boolean;
  camera: boolean;
  captions: boolean;
  transcribing: boolean;
  speakerId: string | null;
  /** Participant id, or 'me'. One screen per call. */
  sharedBy: string | null;
  /** The sharer (`from`) is being asked to give the screen to `to`. */
  handOver: { from: string; to: string } | null;
  videoAsk: boolean;
  heard: { who: string; text: string }[];
  minimized: boolean;
}

export interface Incoming {
  id: string;
  kind: 'direct' | 'group';
  fromId: string;
  media: CallMedia;
  title?: string;
  since: number;
}

export interface CallState {
  call: Call | null;
  incoming: Incoming[];
  notice: string | null;
}

export const initialCalls: CallState = {
  call: null,
  incoming: [],
  notice: null,
};

export type CallAction =
  | {
      type: 'start';
      personIds: string[];
      media: CallMedia;
      title?: string;
      now: number;
    }
  | { type: 'join'; id: string; now: number }
  | { type: 'ring'; now: number }
  | { type: 'answer'; id: string; media: CallMedia; now: number }
  | { type: 'dismiss'; id: string; reply?: string }
  | { type: 'answered'; now: number }
  | { type: 'share' | 'askedToShare' | 'handOver' | 'keepSharing' }
  | { type: 'speak' }
  | {
      type:
        | 'mute'
        | 'camera'
        | 'captions'
        | 'transcribe'
        | 'videoAccepted'
        | 'cameraBlocked'
        | 'end'
        | 'clearNotice';
    }
  | { type: 'minimize'; on: boolean }
  | { type: 'add'; personIds: string[] };

export const personById = (id: string) => PEOPLE.find(p => p.id === id);
const pick = (ids: string[]) =>
  ids.map(personById).filter((p): p is Person => !!p);
const first = (name: string) => name.split(' ')[0]!;

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]!.toUpperCase())
    .join('');

const participant = (
  p: Person,
  media: CallMedia,
  ringing = false,
): Participant => ({
  id: p.id,
  name: p.name,
  tone: p.tone,
  muted: false,
  camera: media === 'video',
  ringing,
});

const newCall = (
  over: Pick<Call, 'id' | 'kind' | 'title' | 'media' | 'people'> &
    Partial<Call>,
  now: number,
): Call => ({
  connectedAt: null,
  ringingSince: now,
  muted: false,
  camera: over.media === 'video',
  captions: false,
  transcribing: false,
  speakerId: null,
  sharedBy: null,
  handOver: null,
  videoAsk: false,
  heard: [],
  minimized: false,
  ...over,
});

const busy = (state: CallState): CallState => ({
  ...state,
  notice: `You're already in a call with ${state.call!.title}. End it first.`,
});

export function callReducer(state: CallState, a: CallAction): CallState {
  const { call } = state;
  const set = (patch: Partial<Call>): CallState =>
    call ? { ...state, call: { ...call, ...patch } } : state;
  const drop = (id: string) => state.incoming.filter(i => i.id !== id);
  const full: CallState = {
    ...state,
    notice: `A group call holds at most ${GROUP_LIMIT} people.`,
  };

  switch (a.type) {
    case 'start': {
      if (call) return busy(state);
      const picked = pick(a.personIds);
      if (!picked.length) return state;
      if (picked.length + 1 > GROUP_LIMIT) return full;
      const group = picked.length > 1;
      return {
        ...state,
        notice: null,
        call: newCall(
          {
            id: `call-${a.now}`,
            kind: group ? 'group' : 'direct',
            title:
              a.title ??
              (group
                ? picked.map(p => first(p.name)).join(', ')
                : picked[0]!.name),
            media: a.media,
            people: picked.map(p => participant(p, a.media, true)),
          },
          a.now,
        ),
      };
    }
    case 'join': {
      if (call) return busy(state);
      const on = ONGOING.find(o => o.id === a.id);
      if (!on) return state;
      const people = pick([
        ...new Set([...on.personIds, 'kabir', 'rohan', 'sara']),
      ]).map(p => ({
        ...participant(p, 'video'),
        muted: p.id === 'priya' || p.id === 'kabir',
        relayed: p.id === 'kabir',
        poor: p.id === 'rohan',
        camera: p.id !== 'rohan',
      }));
      return {
        notice: null,
        incoming: drop(on.id),
        call: newCall(
          {
            id: on.id,
            kind: 'group',
            title: on.title,
            media: 'video',
            people,
            connectedAt: a.now - on.minutesAgo * 60_000,
            transcribing: true,
            speakerId: on.startedBy,
          },
          a.now,
        ),
      };
    }
    case 'ring':
      return {
        ...state,
        incoming: [
          {
            id: `in-${a.now}`,
            kind: 'direct',
            fromId: 'dev',
            media: 'video',
            since: a.now,
          },
          {
            id: 'g-war-room',
            kind: 'group',
            fromId: 'arjun',
            media: 'audio',
            title: 'Infra war-room',
            since: a.now,
          },
        ],
      };
    case 'answer': {
      const inc = state.incoming.find(i => i.id === a.id);
      if (!inc) return state;
      if (call) return busy({ ...state, incoming: drop(a.id) });
      const p = personById(inc.fromId)!;
      return {
        notice: null,
        incoming: drop(a.id),
        call: newCall(
          {
            id: inc.id,
            kind: 'direct',
            title: p.name,
            media: a.media,
            people: [participant(p, a.media)],
            connectedAt: a.now,
            speakerId: p.id,
          },
          a.now,
        ),
      };
    }
    case 'dismiss': {
      const inc = state.incoming.find(i => i.id === a.id);
      if (!inc) return state;
      const notice = a.reply
        ? `Sent to ${first(personById(inc.fromId)!.name)}'s Inbox: "${a.reply}"`
        : state.notice;
      return { ...state, incoming: drop(a.id), notice };
    }
    case 'answered': {
      if (!call || !call.people.some(p => p.ringing)) return state;
      if (
        call.kind === 'direct' &&
        personById(call.people[0]!.id)?.presence === 'dnd'
      ) {
        return {
          ...state,
          call: null,
          notice: `${call.title} is on Do not disturb and didn't answer.`,
        };
      }
      return set({
        connectedAt: call.connectedAt ?? a.now,
        speakerId: call.speakerId ?? call.people[0]!.id,
        people: call.people.map(p => ({ ...p, ringing: false })),
      });
    }
    case 'speak': {
      if (!call || call.connectedAt === null) return state;
      if (!call.transcribing) {
        const talkers = call.people.filter(p => !p.muted && !p.ringing);
        if (!talkers.length) return state;
        const i = talkers.findIndex(p => p.id === call.speakerId);
        return set({ speakerId: talkers[(i + 1) % talkers.length]!.id });
      }
      const n = call.heard.length;
      const line =
        call.kind === 'group'
          ? GROUP_SCRIPT[n % GROUP_SCRIPT.length]!
          : undefined;
      const who =
        (line && call.people.find(p => p.id === line.id)) ??
        call.people[n % call.people.length]!;
      const text = line?.text ?? DIRECT_SCRIPT[n % DIRECT_SCRIPT.length]!;
      const shares = text.includes('Sharing my screen') && !call.sharedBy;
      return set({
        speakerId: who.id,
        sharedBy: shares ? who.id : call.sharedBy,
        heard: [...call.heard, { who: who.name, text }],
      });
    }
    case 'share':
      if (!call || call.connectedAt === null) return state;
      if (call.sharedBy === 'me')
        return set({ sharedBy: null, handOver: null });
      // Someone else has the screen: ask them for it.
      if (call.sharedBy)
        return set({ handOver: { from: call.sharedBy, to: 'me' } });
      return set({ sharedBy: 'me' });
    case 'askedToShare': {
      if (call?.sharedBy !== 'me' || call.handOver) return state;
      const asker = call.people.find(p => !p.ringing);
      return asker ? set({ handOver: { from: 'me', to: asker.id } }) : state;
    }
    case 'handOver':
      return call?.handOver
        ? set({ sharedBy: call.handOver.to, handOver: null })
        : state;
    case 'keepSharing':
      return set({ handOver: null });
    case 'mute':
      return set({ muted: !call?.muted });
    case 'camera':
      // On an audio one-to-one call, video asks the other side first.
      if (call?.media === 'audio' && call.kind === 'direct' && !call.camera)
        return set({ videoAsk: true });
      return set({ camera: !call?.camera });
    case 'videoAccepted':
      if (!call?.videoAsk) return state;
      return set({
        videoAsk: false,
        media: 'video',
        camera: true,
        people: call.people.map(p => ({ ...p, camera: true })),
      });
    case 'cameraBlocked':
      return {
        ...set({ camera: false }),
        notice: 'Camera access is off. Turn it on in Settings.',
      };
    case 'captions':
      return set({ captions: !call?.captions });
    case 'transcribe':
      return set({
        transcribing: !call?.transcribing,
        captions: call?.transcribing ? call.captions : true,
      });
    case 'minimize':
      return set({ minimized: a.on });
    case 'add': {
      if (!call) return state;
      const fresh = pick(
        a.personIds.filter(id => !call.people.some(p => p.id === id)),
      );
      if (!fresh.length) return state;
      if (call.people.length + fresh.length + 1 > GROUP_LIMIT) return full;
      const names = fresh.map(p => first(p.name)).join(', ');
      return set({
        kind: 'group',
        title:
          call.kind === 'direct'
            ? `${first(call.title)}, ${names}`
            : call.title,
        people: [
          ...call.people,
          ...fresh.map(p => participant(p, call.media, true)),
        ],
      });
    }
    case 'end':
      return { ...state, call: null };
    case 'clearNotice':
      return { ...state, notice: null };
  }
}
