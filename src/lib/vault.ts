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

import { ApiError, messageOf } from './errors';
import type { Api } from './api';
import type { SecretKey, Session, Tag, VaultProject } from './types';

/** Vault rules shared by the vault screens; they match the Admin UI's. */

/** Env var names: letters, digits and underscores, not starting with a digit. */
export const SECRET_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/;
/** The API refuses values longer than this many bytes (UTF-8). */
export const VALUE_MAX_BYTES = 255;
const PROJECT_NAME = /^[a-z0-9][a-z0-9-]{1,39}$/;

export const valueError = (v: string): string | null =>
  !v.trim() ? 'Enter a value.' : encodeURIComponent(v).replace(/%[A-F\d]{2}/g, 'U').length > VALUE_MAX_BYTES ? `Values can be at most ${VALUE_MAX_BYTES} bytes.` : null;

export const projectNameError = (name: string, projects: readonly VaultProject[], self?: VaultProject): string | null => {
  if (!name) return 'Enter a name.';
  if (self && name === self.projectName) return null; // an older name may not fit today's rule
  if (!PROJECT_NAME.test(name)) return 'Use 2 to 40 lowercase letters, numbers or dashes, starting with a letter or number.';
  if (projects.some((p) => p.projectId !== self?.projectId && p.projectName.toLowerCase() === name.toLowerCase())) return `A project called "${name}" already exists.`;
  return null;
};

/** The project's environments the user can see, in the project's order. */
export const projectEnvironments = (project: VaultProject, tags: readonly Tag[]): Tag[] =>
  project.environments ? project.environments.flatMap((id) => tags.filter((t) => t.tagId === id)) : [...tags];

/** The top bar's tag; under "All tags", production or the project's last environment. */
export const openEnvironment = (envs: readonly Tag[], selectedTagId: number | null): Tag | null =>
  selectedTagId !== null ? (envs.find((t) => t.tagId === selectedTagId) ?? null) : (envs.find((t) => /^prod/i.test(t.tagName)) ?? envs[envs.length - 1] ?? null);

/** The environment a project opens on: as above, but under "All tags" one that has variables wins. */
export const startEnvironment = (envs: readonly Tag[], selectedTagId: number | null, hasKeys: (tagId: number) => boolean): Tag | null => {
  const filled = envs.filter((t) => hasKeys(t.tagId));
  return openEnvironment(selectedTagId === null && filled.length ? filled : envs, selectedTagId);
};

export interface DotenvEntry {
  key: string;
  value: string;
}

export const parseDotenv = (text: string): { entries: DotenvEntry[]; errors: Array<{ line: number; message: string }> } => {
  const found = new Map<string, string>();
  const errors: Array<{ line: number; message: string }> = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) {
      errors.push({ line: i + 1, message: 'expected KEY=value' });
      return;
    }
    const [, key, rest] = match;
    let value = rest;
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1).replace(/\\(["\\n])/g, (_, c: string) => (c === 'n' ? '\n' : c));
    else if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, ''); // inline comment
    found.set(key, value);
  });
  return { entries: [...found].map(([key, value]) => ({ key, value })), errors };
};

export const serializeDotenv = (entries: readonly DotenvEntry[]): string =>
  entries
    .map(({ key, value }) => (/^[A-Za-z0-9_./:@%+,-]*$/.test(value) ? `${key}=${value}` : `${key}="${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`))
    .map((line) => `${line}\n`)
    .join('');

const invalid = (message: string) => new ApiError('server', message);

/**
 * Imports a .env into one project + tag: a new name becomes a key, a known one gets a new version when
 * its value changed. A hidden value can't be read to compare, so it always gets a new (hidden) version.
 * Everything is checked before the first write; a failed write stops there and says what was saved.
 */
export async function importDotenv(api: Api, session: Session, projectId: number, tagId: number, text: string, note: string) {
  const { entries, errors } = parseDotenv(text);
  if (errors.length) throw invalid(`Line ${errors[0].line}: ${errors[0].message}.`);
  if (!entries.length) throw invalid('There are no KEY=value lines to import.');
  for (const { key, value } of entries) {
    const error = SECRET_NAME.test(key) ? valueError(value) : 'Names can have at most 100 characters.';
    if (error) throw invalid(`${key}: ${error}`);
  }
  const existing = new Map((await api.listSecrets(session, projectId, tagId)).map((k) => [k.name, k]));
  const reason = note.trim() || 'Imported from .env';
  const result = { created: 0, updated: 0, unchanged: 0 };
  for (const { key, value } of entries) {
    const secret = existing.get(key);
    try {
      if (!secret) {
        await api.createSecret(session, projectId, tagId, key, value, false, reason);
        result.created++;
      } else if (!secret.isHidden && (await api.revealSecret(session, secret.secretId, secret.currentVersion)) === value) {
        result.unchanged++;
      } else {
        await api.addSecretVersion(session, secret, value, secret.isHidden, reason);
        result.updated++;
      }
    } catch (e) {
      throw invalid(`Couldn't import ${key}: ${messageOf(e)} ${result.created} new and ${result.updated} changed were saved before it stopped.`);
    }
  }
  return result;
}

/** The value in use of every key as a .env body; hidden keys are left out and named. */
export async function exportDotenv(api: Api, session: Session, keys: readonly SecretKey[]) {
  const sorted = [...keys].sort((a, b) => a.name.localeCompare(b.name));
  const shown = sorted.filter((k) => !k.isHidden);
  const values = await Promise.all(shown.map((k) => api.revealSecret(session, k.secretId, k.currentVersion)));
  return { body: serializeDotenv(shown.map((k, i) => ({ key: k.name, value: values[i] }))), exported: shown.length, skippedHidden: sorted.filter((k) => k.isHidden).map((k) => k.name) };
}
