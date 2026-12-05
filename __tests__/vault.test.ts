import type { Api } from '../src/lib/api';
import type { Session, Tag, VaultProject } from '../src/lib/types';
import { exportDotenv, importDotenv, openEnvironment, parseDotenv, projectEnvironments, projectNameError, serializeDotenv, startEnvironment, valueError } from '../src/lib/vault';

const tag = (tagId: number, tagName: string): Tag => ({ tagId, tagName, tagDescription: '' });
const tags = [tag(1, 'dev'), tag(2, 'prod'), tag(3, 'qa')];
const project = (environments: number[] | null) => ({ projectId: 1, projectName: 'pay', environments }) as VaultProject;
const key = (secretId: number, name: string, isHidden = false) => ({ secretId, projectId: 1, tagId: 1, name, currentVersion: 1, isHidden, updatedAt: '' });

describe('vault rules', () => {
  it('picks the environments and the open one', () => {
    expect(projectEnvironments(project(null), tags)).toHaveLength(3);
    expect(projectEnvironments(project([3, 1, 9]), tags).map((t) => t.tagId)).toEqual([3, 1]);
    expect(openEnvironment(tags, null)?.tagName).toBe('prod');
    expect(openEnvironment([tags[0], tags[2]], null)?.tagName).toBe('qa');
    expect(openEnvironment([tags[0]], 2)).toBeNull();
  });

  it('under All tags opens an environment that has variables, not an empty prod', () => {
    expect(startEnvironment(tags, null, (id) => id === 1)?.tagName).toBe('dev');
    expect(startEnvironment(tags, null, () => true)?.tagName).toBe('prod');
    expect(startEnvironment(tags, null, () => false)?.tagName).toBe('prod');
    expect(startEnvironment(tags, 3, (id) => id === 1)?.tagName).toBe('qa');
  });

  it('checks values by byte length and project names', () => {
    expect(valueError('é'.repeat(127))).toBeNull();
    expect(valueError('é'.repeat(128))).not.toBeNull();
    expect(projectNameError('Bad Name', [])).not.toBeNull();
    expect(projectNameError('pay', [project(null)])).toMatch('already exists');
    expect(projectNameError('pay', [project(null)], project(null))).toBeNull();
  });

  it('round-trips a .env and reports bad lines', () => {
    const entries = [{ key: 'A', value: 'plain' }, { key: 'B', value: 'two words "q" \\ #x\nnext' }];
    expect(parseDotenv(serializeDotenv(entries))).toEqual({ entries, errors: [] });
    expect(parseDotenv("export C='x' \nD=1 # note\noops").entries).toEqual([{ key: 'C', value: 'x' }, { key: 'D', value: '1' }]);
    expect(parseDotenv('oops').errors).toEqual([{ line: 1, message: 'expected KEY=value' }]);
  });

  it('imports only what changed and keeps hidden keys hidden', async () => {
    const api = {
      listSecrets: jest.fn().mockResolvedValue([key(1, 'SAME'), key(2, 'SECRET', true)]),
      revealSecret: jest.fn().mockResolvedValue('v'),
      createSecret: jest.fn(),
      addSecretVersion: jest.fn(),
    };
    const r = await importDotenv(api as unknown as Api, {} as Session, 1, 1, 'SAME=v\nSECRET=v\nNEW=n', '');
    expect(r).toEqual({ created: 1, updated: 1, unchanged: 1 });
    expect(api.addSecretVersion.mock.calls[0][3]).toBe(true);
    api.createSecret.mockClear();
    await expect(importDotenv(api as unknown as Api, {} as Session, 1, 1, 'OK=1\nEMPTY=', '')).rejects.toThrow('EMPTY');
    expect(api.createSecret).not.toHaveBeenCalled();
  });

  it('never reads or exports a hidden value', async () => {
    const api = { revealSecret: jest.fn().mockResolvedValue('v') };
    const r = await exportDotenv(api as unknown as Api, {} as Session, [key(1, 'B'), key(2, 'A', true)]);
    expect(r).toEqual({ body: 'B=v\n', exported: 1, skippedHidden: ['A'] });
    expect(api.revealSecret).toHaveBeenCalledTimes(1);
  });
});
