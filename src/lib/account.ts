/**
 * 本地账号层。
 *
 * 说明：当前托管云服务未开通，因此账号体系以「本机多用户隔离」实现，
 * 不冒充服务端认证，也不伪造云端同步。密码做加盐 PBKDF2 派生
 * （无 crypto.subtle 的旧 WebView 环境下退化为加盐摘要），仅用于本机区分账号。
 * 后续接入云服务时，只需替换 src/lib/sync.ts 中的 SyncAdapter 实现。
 */
import type { UserState } from '../types';

export const STATE_KEY = 'xuehui.state.v1';
export const GUEST_STATE_KEY = 'xuehui.state.v1:guest';
export const ACCOUNTS_KEY = 'xuehui.accounts.v1';
export const SESSION_KEY = 'xuehui.session.v1';

export interface AccountRecord {
  id: string;
  username: string;
  nickname: string;
  salt: string;
  hash: string;
  createdAt: number;
}

export interface PublicAccount {
  id: string;
  username: string;
  nickname: string;
  createdAt: number;
}

export type AuthResult = { ok: true; account: PublicAccount } | { ok: false; error: string };

export function stateKeyFor(accountId: string | null): string {
  return accountId ? `${STATE_KEY}:${accountId}` : GUEST_STATE_KEY;
}

export function publicOf(a: AccountRecord): PublicAccount {
  return { id: a.id, username: a.username, nickname: a.nickname, createdAt: a.createdAt };
}

export function loadAccounts(): AccountRecord[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((a) => a && typeof a.id === 'string' && typeof a.username === 'string' && typeof a.hash === 'string');
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: AccountRecord[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // 存储不可用时忽略
  }
}

export function getSessionAccountId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function setSessionAccountId(id: string | null): void {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // 忽略
  }
}

export function loadAccountState(accountId: string | null): UserState | null {
  try {
    const raw = localStorage.getItem(stateKeyFor(accountId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as UserState) : null;
  } catch {
    return null;
  }
}

export function saveAccountState(accountId: string | null, state: UserState): void {
  try {
    const json = JSON.stringify(state);
    localStorage.setItem(STATE_KEY, json);
    localStorage.setItem(stateKeyFor(accountId), json);
  } catch {
    // 忽略
  }
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
  else for (let i = 0; i < bytes; i += 1) arr[i] = Math.floor(Math.random() * 256);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fallbackHash(password: string, salt: string): string {
  let h = 2166136261;
  const input = `${salt}:${password}`;
  for (let round = 0; round < 64; round += 1) {
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i) + round;
      h = Math.imul(h, 16777619);
    }
  }
  return `fnv64-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

async function deriveHash(password: string, salt: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
      const saltBytes = Uint8Array.from(salt.match(/../g)?.map((h) => parseInt(h, 16)) ?? []);
      const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
        key,
        256,
      );
      return `pbkdf2-${Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
    } catch {
      // 旧环境退回本地摘要
    }
  }
  return fallbackHash(password, salt);
}

export function validateUsername(raw: string): string | null {
  const u = raw.trim().toLowerCase();
  if (u.length < 2 || u.length > 20) return '账号需为 2–20 个字符';
  if (!/^[a-z0-9_\-\u4e00-\u9fa5]+$/.test(u)) return '账号只能包含字母、数字、下划线、短横线或汉字';
  return null;
}

export async function createAccount(username: string, password: string, nickname: string): Promise<AuthResult> {
  const u = username.trim().toLowerCase();
  const err = validateUsername(u);
  if (err) return { ok: false, error: err };
  if (password.length < 6 || password.length > 32) return { ok: false, error: '密码需为 6–32 个字符' };
  const accounts = loadAccounts();
  if (accounts.some((a) => a.username === u)) return { ok: false, error: '这个账号已存在，请直接登录' };
  const salt = randomHex(16);
  const hash = await deriveHash(password, salt);
  const record: AccountRecord = {
    id: `acc_${randomHex(8)}`,
    username: u,
    nickname: nickname.trim().slice(0, 20) || u,
    salt,
    hash,
    createdAt: Date.now(),
  };
  saveAccounts([...accounts, record]);
  setSessionAccountId(record.id);
  return { ok: true, account: publicOf(record) };
}

export async function authenticate(username: string, password: string): Promise<AuthResult> {
  const u = username.trim().toLowerCase();
  const accounts = loadAccounts();
  const found = accounts.find((a) => a.username === u);
  if (!found) return { ok: false, error: '账号不存在，请先注册' };
  const hash = await deriveHash(password, found.salt);
  if (hash !== found.hash) return { ok: false, error: '密码不正确' };
  setSessionAccountId(found.id);
  return { ok: true, account: publicOf(found) };
}

export function getAccountById(id: string | null): PublicAccount | null {
  if (!id) return null;
  const found = loadAccounts().find((a) => a.id === id);
  return found ? publicOf(found) : null;
}

export function listPublicAccounts(): PublicAccount[] {
  return loadAccounts().map(publicOf);
}
