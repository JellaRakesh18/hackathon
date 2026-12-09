import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppStateSnapshot } from '../shared/types.js';
import { createInitialState } from './seedData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

class PersistentStore {
  private state: AppStateSnapshot;

  constructor() {
    this.state = this.load();
  }

  private load(): AppStateSnapshot {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as AppStateSnapshot;
        if (parsed && Array.isArray(parsed.emergencies) && Array.isArray(parsed.agents)) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn('[RescueNet Store] Failed to read persisted store.json, re-seeding:', err);
    }
    const initial = createInitialState();
    this.save(initial);
    return initial;
  }

  private save(nextState: AppStateSnapshot): void {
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

  public update(mutator: (draft: AppStateSnapshot) => void): AppStateSnapshot {
    mutator(this.state);
    this.save(this.state);
    return this.state;
  }

  public resetToSeed(): AppStateSnapshot {
    this.state = createInitialState();
    this.save(this.state);
    return this.state;
  }
}

export const store = new PersistentStore();
