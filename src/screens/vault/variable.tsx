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
import { Alert, View } from 'react-native';

import { PrimaryButton, SmallButton, TextButton } from '@/components/Buttons';
import { Field } from '@/components/FormSheet';
import { GroupTitle, ListCard, Screen } from '@/components/Page';
import { Text } from '@/components/Text';
import { api } from '@/lib/api';
import { messageOf } from '@/lib/errors';
import { ago } from '@/lib/format';
import { confirmOwner } from '@/lib/ownerConfirm';
import { useSession } from '@/lib/session';
import type { SecretKey, SecretVersion } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { valueError } from '@/lib/vault';
import { useTheme } from '@/theme/ThemeProvider';
import { BackLink, Card, copySecret, HiddenToggle, IconAction, MASK, useRevealed, ValueField } from './parts';

/** One variable: its value, new versions, history with rollback, and delete. */
export function Variable({ secret, env, onBack, onChanged }: { secret: SecretKey; env: string; onBack: () => void; onChanged: () => Promise<void> }) {
  const { colors } = useTheme();
  const { session } = useSession();
  const versions = useLoad((s) => api.listSecretVersions(s, secret), [secret.secretId, secret.currentVersion, secret.updatedAt]);
  // keyed by version number
  const { shown, show, hide } = useRevealed();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [hidden, setHidden] = useState(secret.isHidden);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  /** Reads a version's value after the owner check; null when refused. */
  const read = async (version: number, why: string) => {
    if (shown[version] !== undefined) return shown[version];
    if (!session || !(await confirmOwner(`${why} ${secret.name}`))) return null;
    return api.revealSecret(session, secret.secretId, version);
  };

  const toggle = (version: number) =>
    shown[version] !== undefined
      ? hide(version)
      : void run(async () => {
          const value = await read(version, 'Reveal');
          if (value !== null) show(version, value);
        });

  const copy = () =>
    void run(async () => {
      const value = await read(secret.currentVersion, 'Copy');
      if (value !== null) {
        copySecret(value);
        setMsg('Copied. The clipboard clears in 30 seconds.');
      }
    });

  const save = () => {
    const err = valueError(draft);
    if (err) return setMsg(err);
    void run(async () => {
      if (!session) return;
      await api.addSecretVersion(session, secret, draft, hidden, note);
      setEditing(false);
      setDraft('');
      setNote('');
      await onChanged();
    });
  };

  const rollback = (version: number) =>
    void run(async () => {
      if (!session || !(await confirmOwner(`Roll ${secret.name} back to v${version}`))) return;
      await api.rollbackSecret(session, secret.secretId, version);
      await onChanged();
    });

  const remove = () =>
    Alert.alert(`Delete ${secret.name}?`, `It is removed from ${env} with all its versions. Anything reading it stops getting a value.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            if (!session || !(await confirmOwner(`Delete ${secret.name}`))) return;
            await api.deleteSecret(session, secret);
            await onChanged();
            onBack();
          }),
      },
    ]);

  const current = shown[secret.currentVersion];

  return (
    <Screen title={secret.name} error={msg ?? versions.error} onRefresh={() => void versions.reload()}>
      <View style={{ marginTop: 4, alignItems: 'flex-start' }}>
        <BackLink label="Variables" onPress={onBack} />
      </View>
      <Text size={13} lh={19} color={colors.muted} style={{ marginTop: 6 }}>
        {`${env} · v${secret.currentVersion} · updated ${ago(secret.updatedAt)}`}
      </Text>

      <Card>
        {secret.isHidden ? (
          <Text size={13} lh={19} color={colors.muted}>
            Hidden: servers and API keys can read it, nobody can show it here.
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text f="mono500" size={14} lh={20} color={colors.textStrong} style={{ flex: 1 }}>
              {current ?? MASK}
            </Text>
            <IconAction icon={current === undefined ? 'eye' : 'eyeOff'} label={`${current === undefined ? 'Reveal' : 'Hide'} value`} onPress={() => toggle(secret.currentVersion)} />
            <IconAction icon="copy" label="Copy value" onPress={copy} />
          </View>
        )}
      </Card>

      {editing ? (
        <Card>
          <ValueField label="New value" value={draft} onChange={setDraft} />
          <Field label="Reason for the change" value={note} onChangeText={setNote} placeholder="Optional" autoCapitalize="sentences" />
          <HiddenToggle value={hidden} onChange={setHidden} />
          <PrimaryButton label="Save new version" onPress={save} loading={busy} />
          <TextButton label="Cancel" color={colors.accent} onPress={() => setEditing(false)} />
        </Card>
      ) : (
        <View style={{ marginTop: 12, flexDirection: 'row', gap: 8 }}>
          <SmallButton
            label="New version"
            variant="primary"
            disabled={busy}
            onPress={() => {
              setHidden(secret.isHidden);
              setEditing(true);
            }}
          />
          <SmallButton label="Delete" variant="outline" disabled={busy} onPress={remove} />
        </View>
      )}

      <GroupTitle title="Versions" count={versions.data?.length} />
      {versions.data ? (
        <ListCard>
          {versions.data.map((v: SecretVersion, i) => {
            const inUse = v.version === secret.currentVersion;
            return (
              <View key={v.version} style={{ padding: 14, gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text f="mono500" size={13} lh={18} color={colors.textStrong}>
                      {`v${v.version}${inUse ? ' · current' : ''}${v.isHidden ? ' · hidden' : ''}`}
                    </Text>
                    <Text size={12} lh={16} color={colors.muted}>
                      {[ago(v.createdAt), v.createdBy, v.note].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {/* the current value is shown above; a hidden version is never shown */}
                  {!inUse && !v.isHidden ? <IconAction icon={shown[v.version] === undefined ? 'eye' : 'eyeOff'} label={`View v${v.version}`} onPress={() => toggle(v.version)} /> : null}
                </View>
                {!inUse && shown[v.version] !== undefined ? (
                  <Text f="mono500" size={13} lh={18} color={colors.text}>
                    {shown[v.version]}
                  </Text>
                ) : null}
                {!inUse ? (
                  <View style={{ flexDirection: 'row' }}>
                    <SmallButton label={`Roll back to v${v.version}`} variant="outline" disabled={busy} onPress={() => rollback(v.version)} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </ListCard>
      ) : (
        <Text size={13} color={colors.muted} style={{ marginLeft: 4 }}>
          {versions.loading ? 'Loading…' : 'Pull down to try again.'}
        </Text>
      )}
    </Screen>
  );
}
