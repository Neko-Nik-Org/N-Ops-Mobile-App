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

import { useCallback, useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';

import { PrimaryButton, SmallButton } from '@/components/Buttons';
import { Field, FormSheet } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { Empty, HeadButton, ListCard, ListRow, Screen } from '@/components/Page';
import { Text } from '@/components/Text';
import { api } from '@/lib/api';
import { useDashboard } from '@/lib/dashboard';
import { messageOf } from '@/lib/errors';
import { ago, plural } from '@/lib/format';
import { confirmOwner } from '@/lib/ownerConfirm';
import { useSession } from '@/lib/session';
import type { SecretKey, Tag, VaultProject } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { exportDotenv, importDotenv, openEnvironment, parseDotenv, projectEnvironments, SECRET_NAME, startEnvironment, valueError } from '@/lib/vault';
import { useTheme } from '@/theme/ThemeProvider';
import { BackLink, copySecret, HiddenToggle, IconAction, MASK, Note, ProjectTile, SECTIONS, type Section, Tabs, ToolButton, useRevealed, ValueField } from './parts';
import { Variable } from './variable';

interface Props {
  project: VaultProject;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** The project form, drawn over this page. */
  children?: React.ReactNode;
  error: string | null;
}

interface TabProps {
  section: Section;
  onSection: (s: Section) => void;
}

/** One environment's variables, or why they couldn't be read (e.g. no permission on that tag). */
type EnvKeys = { keys: SecretKey[]; error: null } | { keys: null; error: string };

interface Secrets {
  data: SecretKey[] | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/** A project, opened on its variables: the top bar's tag, or under "All tags" an environment that has some. */
export function Project(props: Props) {
  const { tags, selectedTagId } = useDashboard();
  const [section, setSection] = useState<Section>('env');
  const [picked, setPicked] = useState<number | null>(null);
  const all = projectEnvironments(props.project, tags ?? []);
  const envs = selectedTagId === null ? all : all.filter((t) => t.tagId === selectedTagId);
  // The API lists variables per project and tag, so each environment is its own request.
  const lists = useLoad<Record<number, EnvKeys>>(
    async (s) =>
      Object.fromEntries(
        await Promise.all(
          envs.map(async (t) => [
            t.tagId,
            await api.listSecrets(s, props.project.projectId, t.tagId).then(
              (keys): EnvKeys => ({ keys, error: null }),
              (e): EnvKeys => ({ keys: null, error: messageOf(e) }),
            ),
          ]),
        ),
      ),
    [props.project.projectId, envs.map((t) => t.tagId).join()],
  );
  const loaded = !!lists.data && envs.every((t) => lists.data![t.tagId]);
  const start = loaded ? startEnvironment(envs, selectedTagId, (id) => !!lists.data![id].keys?.length) : openEnvironment(envs, selectedTagId);
  const env = envs.find((t) => t.tagId === picked) ?? start;
  // Keep the first environment shown, so adding or deleting a variable doesn't jump to another one.
  if (loaded && env && picked !== env.tagId) setPicked(env.tagId);
  const tabs = { section, onSection: setSection };
  if (section === 'env' && env) {
    const entry = lists.data?.[env.tagId];
    return (
      <Variables
        key={`${props.project.projectId}:${env.tagId}`}
        env={env}
        secrets={{ data: entry?.keys ?? null, loading: !entry && !lists.error, error: entry?.error ?? lists.error, reload: lists.reload }}
        {...props}
        {...tabs}
      />
    );
  }
  const tagName = tags?.find((t) => t.tagId === selectedTagId)?.tagName;
  const label = SECTIONS.find((s) => s.key === section)!.label;
  return (
    <Screen title={props.project.projectName} leading={<ProjectTile name={props.project.projectName} />} loading={!tags} error={props.error}>
      <ProjectHead {...props} {...tabs} />
      {section === 'env' ? (
        <Empty
          icon="vaultBox"
          title="No variables to show"
          body={tagName ? `${props.project.projectName} doesn't use ${tagName}. Pick another tag in the top bar, or add it with Edit project.` : 'This project has no environment you can see. Pick its environments with Edit project.'}
        />
      ) : (
        <Empty icon={SECTIONS.find((s) => s.key === section)!.icon} title="Not available yet" body={`${label} will appear here once the server supports them.`} />
      )}
      {props.children}
    </Screen>
  );
}

/** `children` are the open environment's own actions, shown in the same row. */
function ProjectHead({ project, onBack, onEdit, onDelete, actions, section, onSection, envCount }: Props & TabProps & { actions?: React.ReactNode; envCount?: number }) {
  return (
    <>
      <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <BackLink label="Projects" onPress={onBack} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <ToolButton icon="pencil" label="Edit project" onPress={onEdit} />
          {actions}
          <ToolButton icon="trash" label="Delete project" onPress={onDelete} danger />
        </View>
      </View>
      <Note>{project.description || 'No description yet'}</Note>
      <Tabs current={section} onSelect={onSection} envCount={envCount} />
    </>
  );
}

interface EnvProps {
  env: Tag;
  secrets: Secrets;
}

function Variables({ env, secrets, ...props }: Props & TabProps & EnvProps) {
  const { project } = props;
  const { colors } = useTheme();
  const { session } = useSession();
  const { shown, show, hide } = useRevealed();
  const [openId, setOpenId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [recent, setRecent] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'add' | 'import' | null>(null);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const closeVariable = useCallback(() => setOpenId(null), []);

  const all = secrets.data ?? [];
  const q = search.trim().toLowerCase();
  const rows = all.filter((k) => k.name.toLowerCase().includes(q)).sort((a, b) => (recent ? b.updatedAt.localeCompare(a.updatedAt) : a.name.localeCompare(b.name)));
  const open = all.find((k) => k.secretId === openId);
  if (open) return <Variable key={open.secretId} secret={open} env={env.tagName} onBack={closeVariable} onChanged={secrets.reload} />;

  /** Reads a value after the owner check; null when refused. */
  const read = async (k: SecretKey, why: string) => {
    if (shown[k.secretId] !== undefined) return shown[k.secretId];
    if (!session || !(await confirmOwner(`${why} ${k.name}`))) return null;
    return api.revealSecret(session, k.secretId, k.currentVersion);
  };

  const reveal = async (k: SecretKey) => {
    if (shown[k.secretId] !== undefined) return hide(k.secretId);
    try {
      const v = await read(k, 'Reveal');
      if (v !== null) show(k.secretId, v);
      setMsg(null);
    } catch (e) {
      setMsg(messageOf(e));
    }
  };

  const copy = async (k: SecretKey) => {
    try {
      const v = await read(k, 'Copy');
      if (v === null) return;
      copySecret(v);
      setMsg(null);
      setCopied(k.secretId);
      setTimeout(() => setCopied((c) => (c === k.secretId ? null : c)), 2000);
    } catch (e) {
      setMsg(messageOf(e));
    }
  };

  const exportAll = async () => {
    if (!session || !(await confirmOwner(`Export ${env.tagName} variables`))) return;
    try {
      const r = await exportDotenv(api, session, all);
      if (!r.exported) return Alert.alert('Nothing to export', 'Every key here is hidden.');
      copySecret(r.body);
      Alert.alert('Copied as .env', `${plural(r.exported, 'key')} on the clipboard for 30 seconds.${r.skippedHidden.length ? ` Left out hidden: ${r.skippedHidden.join(', ')}.` : ''}`);
      setMsg(null);
    } catch (e) {
      setMsg(messageOf(e));
    }
  };

  const openSheet = (next: 'add' | 'import') => {
    setName('');
    setValue('');
    setNote('');
    setHidden(false);
    setFormError(null);
    setSheet(next);
  };

  const submit = async (fn: () => Promise<void>) => {
    setBusy(true);
    setFormError(null);
    try {
      await fn();
      Keyboard.dismiss(); // before the form's text boxes are removed
      setSheet(null);
    } catch (e) {
      setFormError(messageOf(e));
    } finally {
      setBusy(false);
      void secrets.reload(); // a failed import may still have saved some keys
    }
  };

  const add = () => {
    if (!session) return;
    const err = !SECRET_NAME.test(name)
      ? 'Use letters, numbers and underscores, not starting with a number.'
      : all.some((k) => k.name === name)
        ? `${name} already exists in ${env.tagName}. Open it and add a new version instead.`
        : valueError(value);
    if (err) return setFormError(err);
    void submit(() => api.createSecret(session, project.projectId, env.tagId, name, value, hidden, note));
  };

  const runImport = () => {
    if (!session) return;
    void submit(async () => {
      const r = await importDotenv(api, session, project.projectId, env.tagId, value, note);
      Alert.alert('Imported', `${r.created} new, ${r.updated} changed, ${r.unchanged} unchanged.`);
    });
  };

  const parsed = sheet === 'import' ? parseDotenv(value) : null;

  return (
    <Screen
      title={project.projectName}
      leading={<ProjectTile name={project.projectName} />}
      loading={secrets.loading}
      error={props.error ?? msg ?? secrets.error}
      onRefresh={() => void secrets.reload()}
    >
      <ProjectHead
        {...props}
        envCount={secrets.data?.length}
        actions={
          <>
            <ToolButton icon="upload" label="Import .env" onPress={() => openSheet('import')} />
            <ToolButton icon="download" label="Export .env" disabled={!all.length} onPress={() => void exportAll()} />
          </>
        }
      />

      <Text f="display600" size={20} lh={26} color={colors.textStrong} accessibilityRole="header" style={{ marginTop: 20 }}>
        Environment variables
      </Text>
      <Note>Every change is a new version you can roll back to. Switch environment with the tag in the top bar.</Note>
      <View style={{ marginVertical: 12, flexDirection: 'row' }}>
        <SmallButton label="Add variable" variant="primary" onPress={() => openSheet('add')} />
      </View>
      {all.length ? (
        <View style={{ marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="Filter keys" hideLabel value={search} onChangeText={setSearch} placeholder={`Filter ${plural(all.length, 'key')}`} />
          </View>
          <HeadButton label={recent ? 'Sort: Recent' : 'Sort: A to Z'} icon="sort" onPress={() => setRecent((v) => !v)} />
        </View>
      ) : null}
      {rows.length ? (
        <ListCard>
          {rows.map((k, i) => (
            <View key={k.secretId} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: colors.line2 }}>
              <View style={{ flex: 1 }}>
                <ListRow first height={60} label={k.name} onPress={() => setOpenId(k.secretId)}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text f="mono500" size={14} lh={18} color={colors.textStrong} numberOfLines={1}>
                      {k.name}
                    </Text>
                    <Text f="mono400" size={12} lh={16} color={colors.text2} numberOfLines={1}>
                      {k.isHidden ? 'Hidden' : (shown[k.secretId] ?? MASK)}
                    </Text>
                    <Text size={12} lh={16} color={colors.muted}>
                      {`v${k.currentVersion} · updated ${ago(k.updatedAt)}`}
                    </Text>
                  </View>
                </ListRow>
              </View>
              {k.isHidden ? (
                <View style={{ width: 40, alignItems: 'center', marginRight: 8 }}>
                  <Icon name="lock" size={18} color={colors.muted} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', marginRight: 8 }}>
                  <IconAction icon={shown[k.secretId] === undefined ? 'eye' : 'eyeOff'} label={`${shown[k.secretId] === undefined ? 'Reveal' : 'Hide'} ${k.name}`} onPress={() => void reveal(k)} />
                  <IconAction icon={copied === k.secretId ? 'check' : 'copy'} active={copied === k.secretId} label={`Copy ${k.name}`} onPress={() => void copy(k)} />
                </View>
              )}
            </View>
          ))}
        </ListCard>
      ) : (
        <Note>{all.length ? 'No key matches this filter.' : secrets.error ? "Couldn't load the variables. Pull down to try again." : `No variables in ${env.tagName} yet. Add one or import a .env file.`}</Note>
      )}
      <Note>{`Values are encrypted with ${project.projectName}'s key. Revealing or copying loads one value at a time, after Face ID or your PIN.`}</Note>

      <FormSheet title={sheet === 'import' ? `Import .env into ${env.tagName}` : `New variable in ${env.tagName}`} visible={!!sheet} onClose={() => setSheet(null)} error={formError}>
        {sheet === 'add' ? (
          <>
            <Field label="Name *" value={name} onChangeText={(t) => setName(t.toUpperCase().replace(/\s+/g, '_'))} placeholder="DATABASE_URL" autoCapitalize="characters" autoFocus />
            <ValueField label="Value" value={value} onChange={setValue} />
            <Field label="Reason for the change" value={note} onChangeText={setNote} placeholder="Optional" autoCapitalize="sentences" />
            <HiddenToggle value={hidden} onChange={setHidden} />
            <PrimaryButton label="Save variable" onPress={add} loading={busy} />
          </>
        ) : null}
        {sheet === 'import' ? (
          <>
            <Field label=".env contents *" value={value} onChangeText={setValue} placeholder={'DATABASE_URL=postgres://…\nLOG_LEVEL=info'} multiline />
            {value.trim() && parsed ? (
              <Text size={13} lh={19} color={parsed.errors.length ? colors.critText : colors.muted}>
                {parsed.errors.length
                  ? `Line ${parsed.errors[0].line}: ${parsed.errors[0].message}.`
                  : `${plural(parsed.entries.length, 'key')}: ${parsed.entries.filter((e) => !all.some((k) => k.name === e.key)).length} new. Existing keys get a new version if the value changed.`}
              </Text>
            ) : null}
            <Field label="Reason" value={note} onChangeText={setNote} placeholder="Imported from .env" autoCapitalize="sentences" />
            <PrimaryButton label="Import" onPress={runImport} loading={busy} disabled={!parsed?.entries.length || !!parsed.errors.length} />
          </>
        ) : null}
      </FormSheet>
      {props.children}
    </Screen>
  );
}
