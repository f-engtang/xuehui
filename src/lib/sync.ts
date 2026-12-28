import type { UserState } from '../types';
import { loadAccountState, saveAccountState } from './account';

/**
 * 学习状态同步适配器。
 *
 * 当前只启用 LocalSyncAdapter：数据按账号隔离保存在本机，支持导出 / 导入 JSON 备份。
 * 云端同步依赖托管云服务；服务开通并确认后，新增 CloudSyncAdapter 实现同一接口即可，
 * 不需要改动 store 与界面层。
 */
export interface SyncAdapter {
  id: string;
  label: string;
  available: boolean;
  summary: string;
  pull(accountId: string): Promise<UserState | null>;
  push(accountId: string, state: UserState): Promise<void>;
}

export const localSyncAdapter: SyncAdapter = {
  id: 'local',
  label: '本机存储',
  available: true,
  summary: '按账号隔离保存在当前设备，支持 JSON 备份导出 / 导入。',
  pull: async (accountId) => loadAccountState(accountId),
  push: async (accountId, state) => saveAccountState(accountId, state),
};

export const cloudSyncAdapter: SyncAdapter = {
  id: 'cloud',
  label: '云端同步',
  available: false,
  summary: '托管云服务尚未开通，暂不可用；开通后可实现跨设备自动同步。',
  pull: async () => {
    throw new Error('云端同步尚未开通');
  },
  push: async () => {
    throw new Error('云端同步尚未开通');
  },
};

export const syncAdapters: SyncAdapter[] = [localSyncAdapter, cloudSyncAdapter];
