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

import { PrimaryButton } from '@/components/Buttons';
import { Field, FormSheet } from '@/components/FormSheet';
import { Empty, HeadButton, ListCard, ListRow, Screen } from '@/components/Page';
import { Text } from '@/components/Text';
import { api } from '@/lib/api';
import { useDashboard } from '@/lib/dashboard';
import { messageOf } from '@/lib/errors';
import { ago, plural } from '@/lib/format';
import { confirmOwner } from '@/lib/ownerConfirm';
import { useSession } from '@/lib/session';
import type { VaultProject } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { projectNameError } from '@/lib/vault';
import { Chip, Note } from '@/screens/vault/parts';
import { Project } from '@/screens/vault/project';
import { useTheme } from '@/theme/ThemeProvider';

// shortcut: only projects and variables have an API; config files, notes, certificates, files, SSH keys and My vault are mock data in the Admin UI, so add them here when their endpoints exist. Permission and plan-limit errors come back from the API as messages instead of hiding buttons up front.

/** Vault home: the projects; one opens on its variables. */
export default function Vault() {
  const { colors } = useTheme();
  const { session } = useSession();
  const { tags, selectedTagId } = useDashboard();
  const { data: projects, loading, error, reload } = useLoad((s) => api.listVaultProjects(s), []);
  const [openId, setOpenId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState<{ project?: VaultProject } | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [envs, setEnvs] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const closeProject = useCallback(() => {
    setOpenId(null);
    setMsg(null);
  }, []);

  const openForm = (project?: VaultProject) => {
    setName(project?.projectName ?? '');
    setDescription(project?.description ?? '');
    setEnvs(project ? project.environments : null);
    setFormError(null);
    setForm({ project });
  };

  // untouched: a new project ticks the tags that look like environments, an old one without a list uses every tag
  const picked = envs ?? (tags ?? []).filter((t) => form?.project || /^(dev|stag|prod)/i.test(t.tagName)).map((t) => t.tagId);

  const save = async () => {
    if (!session || !form) return;
    const clean = name.trim();
    // keep the order of the tag list
    const environments = (tags ?? []).map((t) => t.tagId).filter((id) => picked.includes(id));
    const err = projectNameError(clean, projects ?? [], form.project) ?? (environments.length ? null : 'Pick at least one environment.');
    if (err) return setFormError(err);
    setBusy(true);
    setFormError(null);
    try {
      if (form.project) await api.updateVaultProject(session, form.project, clean, description, environments);
      else await api.createVaultProject(session, clean, description, environments);
      Keyboard.dismiss(); // before the form's text boxes are removed
      setForm(null);
      await reload();
    } catch (e) {
      setFormError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = (p: VaultProject) =>
    Alert.alert(`Delete ${p.projectName}?`, 'Everything in it, with all versions, is removed for good and anything reading these secrets stops working.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          void (async () => {
            if (!session || !(await confirmOwner(`Delete ${p.projectName}`))) return;
            try {
              await api.deleteVaultProject(session, p.projectId);
              closeProject();
              await reload();
            } catch (e) {
              setMsg(messageOf(e));
            }
          })(),
      },
    ]);

  const sheet = (
    <FormSheet title={form?.project ? 'Edit project' : 'New project'} visible={!!form} onClose={() => setForm(null)} error={formError}>
      <Field label="Name *" value={name} onChangeText={setName} placeholder="billing-worker" maxLength={40} />
      <Field label="Description" value={description} onChangeText={setDescription} placeholder="What this app does" maxLength={200} autoCapitalize="sentences" />
      <View style={{ gap: 6 }}>
        <Text f="body500" size={13} lh={18} color={colors.text2}>
          Environments *
        </Text>
        {tags?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {tags.map((t) => (
              <Chip key={t.tagId} label={t.tagName} on={picked.includes(t.tagId)} onPress={() => setEnvs(picked.includes(t.tagId) ? picked.filter((x) => x !== t.tagId) : [...picked, t.tagId])} />
            ))}
          </View>
        ) : (
          <Text size={13} color={colors.muted}>
            Environments are tags, and there are none yet. Create one in the web admin first.
          </Text>
        )}
        {form?.project ? (
          <Text size={12} lh={17} color={colors.muted}>
            Turning an environment off hides it here. Its variables are kept, and come back if you turn it on again.
          </Text>
        ) : null}
      </View>
      <PrimaryButton label={form?.project ? 'Save' : 'Create project'} onPress={() => void save()} loading={busy} disabled={!tags?.length} />
    </FormSheet>
  );

  const open = projects?.find((p) => p.projectId === openId);
  if (open)
    return (
      <Project key={open.projectId} project={open} error={msg} onBack={closeProject} onEdit={() => openForm(open)} onDelete={() => remove(open)}>
        {sheet}
      </Project>
    );

  const q = search.trim().toLowerCase();
  const visible = (projects ?? []).filter(
    (p) => `${p.projectName} ${p.description}`.toLowerCase().includes(q) && (selectedTagId === null || !p.environments || p.environments.includes(selectedTagId)),
  );
  const tagName = tags?.find((t) => t.tagId === selectedTagId)?.tagName;

  return (
    <Screen title="Vault" loading={loading} error={error ?? msg} onRefresh={() => void reload()} action={<HeadButton label="New project" onPress={() => openForm()} />}>
      {projects?.length ? (
        <>
          <View style={{ marginTop: 16, marginBottom: 12 }}>
            <Field label="Find a project" hideLabel value={search} onChangeText={setSearch} placeholder="Find a project" />
          </View>
          {visible.length ? (
            <ListCard>
              {visible.map((p, i) => (
                <ListRow key={p.projectId} first={i === 0} height={76} label={p.projectName} onPress={() => setOpenId(p.projectId)} chevron>
                  <View style={{ flex: 1, gap: 2, paddingVertical: 10 }}>
                    <Text f="mono600" size={14} lh={18} color={colors.textStrong} numberOfLines={1}>
                      {p.projectName}
                    </Text>
                    <Text size={13} lh={18} color={colors.muted} numberOfLines={1}>
                      {p.description || 'No description yet'}
                    </Text>
                    <Text size={12} lh={16} color={colors.muted}>
                      {`Created ${new Date(p.createdAt).toLocaleDateString()} · updated ${ago(p.updatedAt)}`}
                    </Text>
                  </View>
                </ListRow>
              ))}
            </ListCard>
          ) : null}
          <Note>{visible.length ? `${visible.length} of ${plural(projects.length, 'project')}${tagName ? ` in ${tagName}` : ''}` : 'No project matches this search or tag.'}</Note>
        </>
      ) : (
        <Empty icon="vaultBox" title="No projects yet" body="Create a project, then add its variables." />
      )}
      {sheet}
    </Screen>
  );
}
