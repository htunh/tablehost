import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { DIRTY_DOZEN_TESTS } from '../firestore.rules.test';

// Run with: bun run test:rules (starts the Firestore emulator via firebase.json).
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tablehost-rules-test',
    firestore: {
      rules: readFileSync(join(__dirname, '..', 'firestore.rules'), 'utf8'),
    },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
});

afterAll(async () => {
  await env.cleanup();
});

function dbFor(uid: string | null) {
  return uid
    ? env.authenticatedContext(uid).firestore()
    : env.unauthenticatedContext().firestore();
}

describe('Firestore rules: Dirty Dozen adversarial payloads', () => {
  for (const tc of DIRTY_DOZEN_TESTS) {
    it(`#${tc.id} ${tc.name} is PERMISSION_DENIED`, async () => {
      const db = dbFor(tc.authUid);
      const path = tc.path.replace(/^\//, '');
      const payload = (tc.payload ?? {}) as Record<string, never>;

      const operation = () => {
        switch (tc.operation) {
          case 'get':
            return getDoc(doc(db, path));
          case 'list':
            return getDocs(collection(db, path));
          case 'create':
            return setDoc(doc(db, path), payload);
          case 'update':
            return updateDoc(doc(db, path), payload);
          case 'delete':
            return deleteDoc(doc(db, path));
        }
      };

      const error = await assertFails(operation());
      if (error.code !== 'permission-denied') {
        throw new Error(`Expected permission-denied, got ${error.code}`);
      }
    });
  }
});
