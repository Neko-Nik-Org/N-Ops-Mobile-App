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
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { PrimaryButton, PressableScale, SmallButton, TextButton } from '@/components/Buttons';
import { Field, FormSheet } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { Empty, HeadButton, ListCard, ListRow, Screen } from '@/components/Page';
import { Text } from '@/components/Text';
import { Toggle } from '@/components/Toggle';
import { api } from '@/lib/api';
import { useDashboard } from '@/lib/dashboard';
import { confirmOwner } from '@/lib/ownerConfirm';
import { messageOf } from '@/lib/errors';
import { ago } from '@/lib/format';
import { useSession } from '@/lib/session';
import type { SecretKey, SecretVersion, VaultProject } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';

// shortcut: only projects and secrets (env keys) are built; config files and notes have no API yet. The API lists keys per project AND tag, so "All tags" fans out over every tag. Permission errors come back from the API as messages instead of hiding buttons up front.
/** How long a copied secret stays on the clipboard. */
const CLIPBOARD_CLEAR_MS = 30_000;
/** Env var names (same rule as the Admin UI) and the API's value size limit in bytes. */
const SECRET_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/;
const VALUE_MAX_BYTES = 255;

type Sheet = { kind: 'project'; project?: VaultProject } | { kind: 'newKey'; project: VaultProject } | { kind: 'key'; key: SecretKey } | null;

const valueError = (v: string) => (!v.trim() ? 'Enter a value.' : encodeURIComponent(v).replace(/%[A-F\d]{2}/g, 'U').length > VALUE_MAX_BYTES ? `Values can be at most ${VALUE_MAX_BYTES} bytes.` : null);

export default function Vault() {
  const { colors } = useTheme();
  const { session } = useSession();
  const { tags, selectedTagId } = useDashboard();
  const { data: projects, loading, error, reload } = useLoad((s) => api.listVaultProjects(s), []);
  const [open, setOpen] = useState<number | null>(null);
  const [keys, setKeys] = useState<Record<number, SecretKey[] | 'loading'>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const [sheet, setSheet] = useState<Sheet>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [tagId, setTagId] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const [note, setNote] = useState('');
  const [show, setShow] = useState(false);
  const [versions, setVersions] = useState<SecretVersion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const tagIds = selectedTagId === null ? (tags ?? []).map((t) => t.tagId) : [selectedTagId];

  const loadKeys = async (p: VaultProject) => {
    if (!session) return;
    setKeys((k) => ({ ...k, [p.projectId]: 'loading' }));
    try {
      const lists = await Promise.all(tagIds.map((t) => api.listSecrets(session, p.projectId, t)));
      setKeys((k) => ({ ...k, [p.projectId]: lists.flat() }));
      setMsg(null);
    } catch (e) {
      setKeys((k) => ({ ...k, [p.projectId]: [] }));
      setMsg(messageOf(e));
    }
  };

  const toggle = (p: VaultProject) => {
    if (open === p.projectId) return setOpen(null);
    setOpen(p.projectId);
    void loadKeys(p);
  };

  const copy = async (k: SecretKey) => {
    if (!session) return;
    if (!(await confirmOwner(`Copy ${k.name}`))) return;
    try {
      const secret = await api.revealSecret(session, k.secretId, k.currentVersion);
      Clipboard.setString(secret);
      // Don't leave the secret on the clipboard: clear it after a short while, unless something else was copied since.
      setTimeout(() => void Clipboard.getString().then((now) => now === secret && Clipboard.setString('')).catch(() => undefined), CLIPBOARD_CLEAR_MS);
      setCopied(k.secretId);
      setTimeout(() => setCopied((c) => (c === k.secretId ? null : c)), 2000);
    } catch (e) {
      setMsg(messageOf(e));
    }
  };

  const openSheet = (next: Sheet) => {
    setA(next?.kind === 'project' ? (next.project?.projectName ?? '') : '');
    setB(next?.kind === 'project' ? (next.project?.description ?? '') : '');
    setTagId(selectedTagId ?? tags?.[0]?.tagId ?? null);
    setHidden(next?.kind === 'key' ? next.key.isHidden : false);
    setNote('');
    setShow(false);
    setVersions(null);
    setFormError(null);
    setSheet(next);
    if (next?.kind === 'key' && session) api.listSecretVersions(session, next.key).then(setVersions, (e) => setFormError(messageOf(e)));
  };

  /** Runs a write, then closes the sheet (unless `keepOpen`) and refreshes what it changed. */
  const act = async (fn: () => Promise<void>, after: () => void, keepOpen = false) => {
    setBusy(true);
    setFormError(null);
    try {
      await fn();
      if (!keepOpen) setSheet(null);
      after();
    } catch (e) {
      setFormError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const refreshKeysOf = (projectId: number) => {
    const p = projects?.find((x) => x.projectId === projectId);
    if (p) void loadKeys(p);
  };

  const saveProject = () => {
    if (!session || sheet?.kind !== 'project') return;
    const name = a.trim();
    if (!name) return setFormError('Enter a name.');
    const project = sheet.project;
    void act(
      () => (project ? api.updateVaultProject(session, project, name, b) : api.createVaultProject(session, name, b)),
      () => void reload(),
    );
  };

  const deleteProject = (p: VaultProject) =>
    Alert.alert(`Delete ${p.projectName}?`, 'Everything in it, with all versions, is removed for good and anything reading these secrets stops working.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (!session) return;
          void confirmOwner(`Delete ${p.projectName}`).then((ok) => {
            if (ok) api.deleteVaultProject(session, p.projectId).then(() => void reload(), (e) => setMsg(messageOf(e)));
          });
        },
      },
    ]);

  const saveKey = () => {
    if (!session || sheet?.kind !== 'newKey') return;
    const err = !SECRET_NAME.test(a) ? 'Use letters, numbers and underscores, not starting with a number.' : valueError(b) ?? (tagId === null ? 'Pick a tag.' : null);
    if (err) return setFormError(err);
    const projectId = sheet.project.projectId;
    void act(
      () => api.createSecret(session, projectId, tagId!, a, b, hidden, note),
      () => refreshKeysOf(projectId),
    );
  };

  const saveVersion = () => {
    if (!session || sheet?.kind !== 'key') return;
    const err = valueError(b);
    if (err) return setFormError(err);
    const key = sheet.key;
    void act(
      () => api.addSecretVersion(session, key, b, hidden, note),
      () => refreshKeysOf(key.projectId),
    );
  };

  const rollback = (key: SecretKey, v: SecretVersion) =>
    void confirmOwner(`Roll ${key.name} back to v${v.version}`).then((ok) => {
      if (ok && session)
        void act(
          () => api.rollbackSecret(session, key.secretId, v.version),
          () => refreshKeysOf(key.projectId),
        );
    });

  const deleteKey = (key: SecretKey) =>
    Alert.alert(`Delete ${key.name}?`, 'The key and all its versions are removed for good.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (session)
            void confirmOwner(`Delete ${key.name}`).then((ok) => {
              if (ok) void act(() => api.deleteSecret(session, key), () => refreshKeysOf(key.projectId));
            });
        },
      },
    ]);

  const Chips = () => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {(tags ?? []).map((t) => (
        <PressableScale key={t.tagId} accessibilityLabel={`Tag ${t.tagName}`} onPress={() => setTagId(t.tagId)} style={{ paddingHorizontal: 14, height: 36, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: tagId === t.tagId ? colors.accent : colors.line }}>
          <Text f="body500" size={13} color={tagId === t.tagId ? colors.accent : colors.text2}>
            {t.tagName}
          </Text>
        </PressableScale>
      ))}
    </View>
  );

  const ValueField = (label: string) => (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text f="body500" size={13} lh={18} color={colors.text2}>
          {label} *
        </Text>
        <TextButton label={show ? 'Hide' : 'Show'} size={13} color={colors.accent} onPress={() => setShow((v) => !v)} />
      </View>
      <Field label={label} value={b} onChangeText={setB} secureTextEntry={!show} multiline hideLabel />
    </View>
  );

  const NoteField = () => <Field label="Reason for the change" value={note} onChangeText={setNote} placeholder="Optional" autoCapitalize="sentences" />;

  const HiddenToggle = () => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text f="body500" size={14} lh={19} color={colors.textStrong}>
          Hide value
        </Text>
        <Text size={12} lh={17} color={colors.muted}>
          {hidden ? 'Write-only: it can be used but never shown again.' : 'Anyone with access to this tag can reveal it later.'}
        </Text>
      </View>
      <Toggle value={hidden} onValueChange={setHidden} accessibilityLabel="Hidden value" />
    </View>
  );

  return (
    <Screen title="Vault" loading={loading} error={error ?? msg} onRefresh={() => void reload()} action={<HeadButton label="New project" onPress={() => openSheet({ kind: 'project' })} />}>
      <Text size={13} lh={19} color={colors.muted} style={{ marginTop: 12 }}>
        Create a project, then add its Env keys. Values stay hidden; copying asks for Face ID or your PIN.
      </Text>
      {projects?.length ? (
        projects.map((p) => {
          const list = keys[p.projectId];
          const isOpen = open === p.projectId;
          return (
            <View key={p.projectId}>
              <PressableScale accessibilityLabel={`${p.projectName}, ${isOpen ? 'collapse' : 'expand'}`} onPress={() => toggle(p)} style={{ marginTop: 20, marginBottom: 8, marginLeft: 4, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <GroupTitleInline name={p.projectName} count={Array.isArray(list) ? list.length : undefined} />
                <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={14} color={colors.muted} />
              </PressableScale>
              {isOpen ? (
                <>
                  {p.description ? (
                    <Text size={13} lh={19} color={colors.muted} style={{ marginLeft: 4, marginBottom: 8 }}>
                      {p.description}
                    </Text>
                  ) : null}
                  {list === 'loading' || !list ? (
                    <Text size={13} color={colors.muted} style={{ marginLeft: 4 }}>
                      Loading keys…
                    </Text>
                  ) : list.length ? (
                    <ListCard>
                      {list.map((k, i) => (
                        <ListRow key={`${k.tagId}-${k.secretId}`} first={i === 0} height={60} label={k.name} onPress={() => openSheet({ kind: 'key', key: k })} chevron>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text f="mono500" size={14} lh={18} color={colors.textStrong} numberOfLines={1}>
                              {k.name}
                            </Text>
                            <Text size={12} lh={16} color={colors.muted}>
                              {k.isHidden ? 'Hidden: usable, never shown' : `v${k.currentVersion} · updated ${ago(k.updatedAt)}`}
                            </Text>
                          </View>
                          {k.isHidden ? (
                            <Icon name="lock" size={18} color={colors.muted} />
                          ) : (
                            <PressableScale accessibilityLabel={`Copy ${k.name}`} onPress={() => void copy(k)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                              <Icon name={copied === k.secretId ? 'check' : 'copy'} size={18} color={copied === k.secretId ? colors.accent : colors.muted} />
                            </PressableScale>
                          )}
                        </ListRow>
                      ))}
                    </ListCard>
                  ) : (
                    <Text size={13} color={colors.muted} style={{ marginLeft: 4 }}>
                      No keys yet.
                    </Text>
                  )}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <SmallButton label="Add key" variant="primary" onPress={() => openSheet({ kind: 'newKey', project: p })} />
                    <SmallButton label="Edit" variant="outline" onPress={() => openSheet({ kind: 'project', project: p })} />
                    <SmallButton label="Delete" variant="outline" onPress={() => deleteProject(p)} />
                  </View>
                </>
              ) : null}
            </View>
          );
        })
      ) : (
        <Empty icon="vaultBox" title="No projects yet" body="Create a project first, then add its Env keys." />
      )}

      <FormSheet
        title={sheet?.kind === 'project' ? (sheet.project ? 'Edit project' : 'New project') : sheet?.kind === 'newKey' ? `New key in ${sheet.project.projectName}` : sheet?.kind === 'key' ? sheet.key.name : ''}
        visible={!!sheet}
        onClose={() => setSheet(null)}
        error={formError}
      >
        {sheet?.kind === 'project' ? (
          <>
            <Field label="Name" value={a} onChangeText={setA} placeholder="payments-api" autoFocus />
            <Field label="Description (optional)" value={b} onChangeText={setB} />
            <PrimaryButton label={sheet.project ? 'Save' : 'Create project'} onPress={saveProject} loading={busy} />
          </>
        ) : null}
        {sheet?.kind === 'newKey' ? (
          <>
            <Text size={13} lh={19} color={colors.muted}>
              Keys are environment variables. The same name can have a different value per tag.
            </Text>
            <View style={{ gap: 6 }}>
              <Text f="body500" size={13} lh={18} color={colors.text2}>
                Tag *
              </Text>
              {tags?.length ? <Chips /> : <Text size={13} color={colors.muted}>Keys need a tag. Create one in the web admin first.</Text>}
            </View>
            <Field label="Name *" value={a} onChangeText={setA} placeholder="DATABASE_URL" autoCapitalize="characters" autoFocus />
            {ValueField('Value')}
            <NoteField />
            <HiddenToggle />
            <Text size={12} lh={17} color={colors.muted}>
              Stored encrypted (AES-256-GCM). Up to {VALUE_MAX_BYTES} bytes.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextButton label="Cancel" color={colors.accent} onPress={() => setSheet(null)} />
              <PrimaryButton label="Add key" onPress={saveKey} loading={busy} disabled={!tags?.length} style={{ flex: 1 }} />
            </View>
          </>
        ) : null}
        {sheet?.kind === 'key' ? (
          <>
            {ValueField('New value')}
            <NoteField />
            <HiddenToggle />
            <PrimaryButton label="Save new version" onPress={saveVersion} loading={busy} />
            <Text f="body600" size={13} color={colors.text2}>
              Versions
            </Text>
            {versions === null ? (
              <Text size={13} color={colors.muted}>
                Loading…
              </Text>
            ) : (
              versions.map((v) => (
                <View key={v.version} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text size={13} lh={18} color={colors.text} style={{ flex: 1 }}>
                    {`v${v.version} · ${ago(v.createdAt)}${v.note ? ` · ${v.note}` : ''}${v.isHidden ? ' · hidden' : ''}`}
                  </Text>
                  {v.version === sheet.key.currentVersion ? (
                    <Text size={12} color={colors.accent}>
                      current
                    </Text>
                  ) : (
                    <SmallButton label="Roll back" variant="outline" onPress={() => rollback(sheet.key, v)} disabled={busy} />
                  )}
                </View>
              ))
            )}
            <TextButton label="Delete key" color={colors.danger} onPress={() => deleteKey(sheet.key)} />
          </>
        ) : null}
      </FormSheet>
    </Screen>
  );
}

function GroupTitleInline({ name, count }: { name: string; count?: number }) {
  const { colors } = useTheme();
  return (
    <>
      <Text f="body600" size={13} lh={18} color={colors.text2}>
        {name}
      </Text>
      {count !== undefined ? (
        <Text f="mono500" size={12} lh={16} color={colors.muted}>
          {count}
        </Text>
      ) : null}
    </>
  );
}
