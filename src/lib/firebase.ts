import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const SYNTHETIC_DOMAIN = 'players.subwaydash.app';
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/\s+/g, '');
}

export function validateUsernameAndPassword(usernameRaw: string, password: string): string | null {
  const clean = normalizeUsername(usernameRaw);
  if (clean.length < 3 || clean.length > 24) {
    return 'O nome precisa ter entre 3 e 24 caracteres.';
  }
  if (!USERNAME_PATTERN.test(clean)) {
    return 'Use apenas letras, números, ponto, traço ou underline no nome.';
  }
  if (password.length < 6) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  return null;
}

function usernameToEmail(usernameRaw: string): string {
  return `${normalizeUsername(usernameRaw).toLowerCase()}@${SYNTHETIC_DOMAIN}`;
}

export function getDisplayUsername(user: User | null): string {
  if (!user) return '';
  if (user.displayName && user.displayName.trim()) {
    return user.displayName.trim().slice(0, 30);
  }
  if (user.email && user.email.endsWith(`@${SYNTHETIC_DOMAIN}`)) {
    return user.email.slice(0, -(SYNTHETIC_DOMAIN.length + 1)).slice(0, 30);
  }
  return 'Corredor';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  details?: Record<string, string | number | boolean | string[]>;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  details?: Record<string, string | number | boolean | string[]>
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
    ...(details ? { details } : {}),
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function registerWithUsername(usernameRaw: string, password: string): Promise<User> {
  const cleanName = normalizeUsername(usernameRaw);
  const email = usernameToEmail(cleanName);
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: cleanName });
  await cred.user.reload();
  return auth.currentUser || cred.user;
}

export async function signInWithUsername(usernameRaw: string, password: string): Promise<User> {
  const email = usernameToEmail(usernameRaw);
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}
