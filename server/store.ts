import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppStateSnapshot } from '../shared/types.js';
import { createInitialState } from './seedData.js';
import { getCurrentAuthToken } from './authContext.js';
import {
  getSupabaseStatus,
  loadSnapshotFromSupabase,
  syncSnapshotToSupabase,
} from './supabaseClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'rescuenet-data')
  : path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

class PersistentStore {
  private state: AppStateSnapshot;
  private supabaseHydrated = false;
  private hydrationPromise: Promise<void>;
  private pendingSync: Promise<void> | null = null;

  constructor() {
    this.state = this.load();
    this.hydrationPromise = this.hydrateFromSupabase();
  }

  public async ensureHydrated(): Promise<void> {
    await this.hydrationPromise;
  }

  public getPendingSync(): Promise<void> | null {
    return this.pendingSync;
  }

  private async hydrateFromSupabase(): Promise<void> {
    const status = getSupabaseStatus();
    if (!status.configured) return;

    const remote = await loadSnapshotFromSupabase();
    if (remote) {
      this.state = {
        ...this.state,
        ...remote,
      };
      this.saveLocal(this.state);
      this.supabaseHydrated = true;
      console.log(`[RescueNet Supabase] Hydrated live data from project ${status.projectRef}`);
    }
  }

  private load(): AppStateSnapshot {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<AppStateSnapshot>;
        if (parsed && Array.isArray(parsed.emergencies) && Array.isArray(parsed.agents)) {
          const defaults = createInitialState();
          return {
            ...defaults,
            ...parsed,
            facilities: parsed.facilities ?? defaults.facilities,
            roadClosures: parsed.roadClosures ?? defaults.roadClosures,
            sosReports: parsed.sosReports ?? defaults.sosReports,
            distributionHistory: parsed.distributionHistory ?? defaults.distributionHistory,
            auditLogs: parsed.auditLogs ?? defaults.auditLogs,
          };
        }
      }
    } catch (err) {
      console.warn('[RescueNet Store] Failed to read persisted store.json, re-seeding:', err);
    }
    const initial = createInitialState();
    this.saveLocal(initial);
    return initial;
  }

  private saveLocal(nextState: AppStateSnapshot): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(nextState, null, 2), 'utf-8');
    } catch (err) {
      console.error('[RescueNet Store] Failed to save store.json:', err);
    }
  }

  public getState(): AppStateSnapshot {
    return this.state;
  }

  public isSupabaseHydrated(): boolean {
    return this.supabaseHydrated;
  }

  public update(mutator: (draft: AppStateSnapshot) => void): AppStateSnapshot {
    mutator(this.state);
    this.saveLocal(this.state);
    const syncJob = syncSnapshotToSupabase(this.state, getCurrentAuthToken()).finally(() => {
      if (this.pendingSync === syncJob) {
        this.pendingSync = null;
      }
    });
    this.pendingSync = syncJob;
    return this.state;
  }

  public resetToSeed(): AppStateSnapshot {
    this.state = createInitialState();
    this.saveLocal(this.state);
    const syncJob = syncSnapshotToSupabase(this.state, getCurrentAuthToken()).finally(() => {
      if (this.pendingSync === syncJob) {
        this.pendingSync = null;
      }
    });
    this.pendingSync = syncJob;
    return this.state;
  }
}

export const store = new PersistentStore();
