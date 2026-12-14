import {
  callReducer,
  initialCalls,
  type CallAction,
  type CallState,
} from '../src/lib/calls';

const run = (...actions: CallAction[]): CallState =>
  actions.reduce(callReducer, initialCalls);
const start = (
  personIds: string[],
  media: 'audio' | 'video' = 'audio',
): CallAction => ({ type: 'start', personIds, media, now: 1 });

test('rings, then connects; a second call is refused', () => {
  const s = run(start(['arjun']), { type: 'answered', now: 5 }, start(['dev']));
  expect(s.call).toMatchObject({
    title: 'Arjun Kumar',
    connectedAt: 5,
    speakerId: 'arjun',
  });
  expect(s.notice).toMatch(/already in a call/);
});

test('someone on Do not disturb does not answer', () => {
  const s = run(start(['meera']), { type: 'answered', now: 5 });
  expect(s.call).toBeNull();
  expect(s.notice).toMatch(/Do not disturb/);
});

test('video on an audio one-to-one call waits for the other side', () => {
  const asked = run(start(['arjun']), { type: 'camera' });
  expect(asked.call).toMatchObject({ camera: false, videoAsk: true });
  expect(callReducer(asked, { type: 'videoAccepted' }).call).toMatchObject({
    camera: true,
    media: 'video',
  });
});

test('adding someone makes it a group call, once per person', () => {
  const s = run(start(['arjun']), { type: 'add', personIds: ['arjun', 'dev'] });
  expect(s.call).toMatchObject({ kind: 'group', title: 'Arjun, Dev' });
  expect(s.call!.people.map(p => p.id)).toEqual(['arjun', 'dev']);
});

test('joining the war-room clears its ring, and captions bring up the shared screen', () => {
  let s = run(
    { type: 'ring', now: 1 },
    { type: 'join', id: 'g-war-room', now: 1 },
  );
  expect(s.incoming.map(i => i.kind)).toEqual(['direct']);
  for (let i = 0; i < 5; i++) s = callReducer(s, { type: 'speak' });
  expect(s.call!.sharedBy).toBe('dev');
  expect(s.call!.heard).toHaveLength(5);
});

test('one screen at a time: ask for it, get it, and hand it back', () => {
  let s = run({ type: 'join', id: 'g-war-room', now: 1 }, { type: 'share' });
  expect(s.call!.sharedBy).toBe('me');
  s = [{ type: 'askedToShare' } as const, { type: 'handOver' } as const].reduce(
    callReducer,
    s,
  );
  expect(s.call!.sharedBy).toBe('arjun');
  s = callReducer(s, { type: 'share' });
  expect(s.call).toMatchObject({
    sharedBy: 'arjun',
    handOver: { from: 'arjun', to: 'me' },
  });
  s = callReducer(s, { type: 'handOver' });
  expect(s.call).toMatchObject({ sharedBy: 'me', handOver: null });
  expect(callReducer(s, { type: 'share' }).call!.sharedBy).toBeNull();
});
