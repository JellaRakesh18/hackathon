import { AsyncLocalStorage } from 'node:async_hooks';

export const authTokenStorage = new AsyncLocalStorage<string>();

export function getCurrentAuthToken(): string | undefined {
  return authTokenStorage.getStore();
}
