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

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react';

import {
  callReducer,
  initialCalls,
  RING_MS,
  type CallAction,
  type CallState,
} from './calls';

const Ctx = createContext<[CallState, Dispatch<CallAction>] | null>(null);

/** Call state for the signed-in screens, plus the simulated other side. Unlinking unmounts it and drops the call. */
export function CallsProvider({ children }: { children: ReactNode }) {
  const value = useReducer(callReducer, initialCalls);
  const [{ call, incoming, notice }, dispatch] = value;
  const id = call?.id;
  const ringing = !!call?.people.some(p => p.ringing);
  const connected = !!call && call.connectedAt !== null;
  const transcribing = !!call?.transcribing;
  const videoAsk = !!call?.videoAsk;
  const sharingInGroup = call?.sharedBy === 'me' && call.kind === 'group';
  const askingThem = call?.handOver?.to === 'me';
  const askingMe = call?.handOver?.from === 'me';

  useEffect(() => {
    if (!ringing) return;
    const t = setTimeout(
      () => dispatch({ type: 'answered', now: Date.now() }),
      2_500,
    );
    return () => clearTimeout(t);
  }, [id, ringing, dispatch]);

  useEffect(() => {
    if (!connected) return;
    const t = setInterval(
      () => dispatch({ type: 'speak' }),
      transcribing ? 3_200 : 4_000,
    );
    return () => clearInterval(t);
  }, [id, connected, transcribing, dispatch]);

  useEffect(() => {
    if (!videoAsk) return;
    const t = setTimeout(() => dispatch({ type: 'videoAccepted' }), 1_800);
    return () => clearTimeout(t);
  }, [videoAsk, dispatch]);

  // You asked for the screen: the sharer hands it over.
  useEffect(() => {
    if (!askingThem) return;
    const t = setTimeout(() => dispatch({ type: 'handOver' }), 3_000);
    return () => clearTimeout(t);
  }, [id, askingThem, dispatch]);

  // You share in a group call: someone asks for the screen.
  useEffect(() => {
    if (!sharingInGroup || askingMe) return;
    const t = setTimeout(() => dispatch({ type: 'askedToShare' }), 12_000);
    return () => clearTimeout(t);
  }, [id, sharingInGroup, askingMe, dispatch]);

  // They asked you: no answer in 15 s and you keep sharing.
  useEffect(() => {
    if (!askingMe) return;
    const t = setTimeout(() => dispatch({ type: 'keepSharing' }), 15_000);
    return () => clearTimeout(t);
  }, [id, askingMe, dispatch]);

  useEffect(() => {
    const timers = incoming.map(i =>
      setTimeout(
        () => dispatch({ type: 'dismiss', id: i.id }),
        Math.max(0, i.since + RING_MS - Date.now()),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [incoming, dispatch]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => dispatch({ type: 'clearNotice' }), 4_000);
    return () => clearTimeout(t);
  }, [notice, dispatch]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCalls() {
  const value = useContext(Ctx);
  if (!value) throw new Error('useCalls needs CallsProvider');
  return value;
}
