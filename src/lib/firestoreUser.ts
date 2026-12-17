import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';
import type {
  CurrentUser,
  FirestoreJobDraft,
  FirestoreSavedProvider,
  FirestoreUserBundle,
  ProviderCard,
} from '../types.ts';

export function canUseFirestore(): boolean {
  const fbUser = auth.currentUser;
  return Boolean(fbUser && fbUser.emailVerified && /^[a-zA-Z0-9_-]+$/.test(fbUser.uid));
}

function clampStr(val: string | null | undefined, max: number, fallback = ''): string {
  const s = (val ?? '').trim();
  if (!s) return fallback;
  return s.slice(0, max);
}

export async function syncUserProfileToFirestore(
  appUser: CurrentUser,
  overrides?: {
    fullName?: string;
    role?: 'customer' | 'provider';
    language?: 'en' | 'ha';
    state?: string;
    lga?: string;
    bio?: string;
    phone?: string;
    neighborhood?: string;
  },
): Promise<{
  fullName: string;
  role: 'customer' | 'provider';
  language: 'en' | 'ha';
  state: string;
  lga: string;
  bio: string;
  email: string;
  phone: string;
  neighborhood: string;
} | null> {
  if (!canUseFirestore()) return null;
  const fbUser = auth.currentUser!;
  const uid = fbUser.uid;

  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  const role: 'customer' | 'provider' =
    (overrides?.role ?? appUser.role) === 'provider' ? 'provider' : 'customer';
  const language: 'en' | 'ha' =
    (overrides?.language ?? appUser.language) === 'ha' ? 'ha' : 'en';
  const fullName = clampStr(overrides?.fullName ?? appUser.fullName ?? fbUser.displayName, 120, 'AikiConnect User');
  const state = clampStr(overrides?.state, 60, 'Kano');
  const lga = clampStr(overrides?.lga, 80, 'Nassarawa');
  const bio = clampStr(overrides?.bio, 500, '');
  const email = clampStr(appUser.email || fbUser.email, 160, 'user@aikiconnect.ng');
  const phone = clampStr(overrides?.phone ?? appUser.phone ?? '', 32, '');
  const neighborhood = clampStr(overrides?.neighborhood, 100, '');

  const userRef = doc(firestoreDb, 'users', uid);
  try {
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid,
        fullName,
        role,
        language,
        state: state.length >= 2 ? state : 'Kano',
        lga: lga.length >= 2 ? lga : 'Nassarawa',
        bio,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (overrides) {
      await updateDoc(userRef, {
        fullName,
        role,
        language,
        state: state.length >= 2 ? state : 'Kano',
        lga: lga.length >= 2 ? lga : 'Nassarawa',
        bio,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  const privRef = doc(firestoreDb, 'users', uid, 'private', 'info');
  try {
    const privSnap = await getDoc(privRef);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        uid,
        email,
        phone,
        neighborhood,
        updatedAt: serverTimestamp(),
      });
    } else if (overrides) {
      await updateDoc(privRef, {
        email,
        phone,
        neighborhood,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return {
    fullName,
    role,
    language,
    state,
    lga,
    bio,
    email,
    phone,
    neighborhood,
  };
}

export async function loadUserFirestoreBundle(appUser: CurrentUser): Promise<FirestoreUserBundle | null> {
  if (!canUseFirestore()) return null;
  const uid = auth.currentUser!.uid;

  // Guarantee parent /users/{uid} and /private/info exist before reading subcollections
  await syncUserProfileToFirestore(appUser);

  const userRef = doc(firestoreDb, 'users', uid);
  const privRef = doc(firestoreDb, 'users', uid, 'private', 'info');

  let profileData: Record<string, unknown> = {};
  let privateData: Record<string, unknown> = {};

  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      profileData = userSnap.data();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  try {
    const privSnap = await getDoc(privRef);
    if (privSnap.exists()) {
      privateData = privSnap.data();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/info`);
  }

  const savedPath = `users/${uid}/saved_providers`;
  const savedProviders: FirestoreSavedProvider[] = [];
  try {
    const savedQuery = query(
      collection(firestoreDb, savedPath),
      where('ownerId', '==', uid),
      limit(50),
    );
    const savedSnap = await getDocs(savedQuery);
    savedSnap.forEach((docSnap) => {
      const d = docSnap.data();
      savedProviders.push({
        providerId: String(d.providerId || docSnap.id),
        providerSlug: String(d.providerSlug || ''),
        businessName: String(d.businessName || ''),
        serviceLga: String(d.serviceLga || 'Kano'),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, savedPath);
  }

  const draftsPath = `users/${uid}/job_drafts`;
  const jobDrafts: FirestoreJobDraft[] = [];
  try {
    const draftsQuery = query(
      collection(firestoreDb, draftsPath),
      where('ownerId', '==', uid),
      limit(50),
    );
    const draftsSnap = await getDocs(draftsQuery);
    draftsSnap.forEach((docSnap) => {
      const d = docSnap.data();
      jobDrafts.push({
        id: docSnap.id,
        title: String(d.title || ''),
        categoryId: String(d.categoryId || ''),
        state: String(d.state || 'Kano'),
        lga: String(d.lga || 'Nassarawa'),
        budgetNgn: Number(d.budgetNgn || 0),
        description: String(d.description || ''),
        status: d.status === 'published' ? 'published' : 'draft',
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, draftsPath);
  }

  return {
    fullName: String(profileData.fullName || appUser.fullName || 'AikiConnect User'),
    role: profileData.role === 'provider' ? 'provider' : 'customer',
    language: profileData.language === 'ha' ? 'ha' : 'en',
    state: String(profileData.state || 'Kano'),
    lga: String(profileData.lga || 'Nassarawa'),
    bio: String(profileData.bio || ''),
    email: String(privateData.email || appUser.email || ''),
    phone: String(privateData.phone || appUser.phone || ''),
    neighborhood: String(privateData.neighborhood || ''),
    savedProviders,
    jobDrafts,
  };
}

export async function saveProviderToFirestore(
  appUser: CurrentUser,
  provider: ProviderCard,
): Promise<void> {
  if (!canUseFirestore()) return;
  const uid = auth.currentUser!.uid;
  if (!/^[a-zA-Z0-9_-]+$/.test(provider.id)) return;

  await syncUserProfileToFirestore(appUser);
  const docPath = `users/${uid}/saved_providers/${provider.id}`;
  const docRef = doc(firestoreDb, 'users', uid, 'saved_providers', provider.id);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ownerId: uid,
        providerId: provider.id,
        providerSlug: clampStr(provider.slug, 128, provider.id),
        businessName: clampStr(provider.businessName, 140, 'Professional'),
        serviceLga: clampStr(provider.serviceLga, 80, 'Kano'),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeSavedProviderFromFirestore(providerId: string): Promise<void> {
  if (!canUseFirestore()) return;
  const uid = auth.currentUser!.uid;
  if (!/^[a-zA-Z0-9_-]+$/.test(providerId)) return;

  const docPath = `users/${uid}/saved_providers/${providerId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'saved_providers', providerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function saveJobDraftToFirestore(
  appUser: CurrentUser,
  draft: {
    id?: string;
    title: string;
    categoryId: string;
    state: string;
    lga: string;
    budgetNgn: number;
    description: string;
    status?: 'draft' | 'published';
  },
): Promise<string | null> {
  if (!canUseFirestore()) return null;
  const uid = auth.currentUser!.uid;
  const draftId = draft.id && /^[a-zA-Z0-9_-]+$/.test(draft.id) ? draft.id : `draft_${Date.now()}`;

  await syncUserProfileToFirestore(appUser);

  const docPath = `users/${uid}/job_drafts/${draftId}`;
  const docRef = doc(firestoreDb, 'users', uid, 'job_drafts', draftId);

  const payload = {
    title: clampStr(draft.title, 160, 'Untitled Job Request'),
    categoryId: clampStr(draft.categoryId, 128, 'general'),
    state: clampStr(draft.state, 60, 'Kano'),
    lga: clampStr(draft.lga, 80, 'Nassarawa'),
    budgetNgn: Math.max(0, Math.min(500000000, Number(draft.budgetNgn) || 0)),
    description: clampStr(draft.description, 2000, 'Job details pending.'),
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ownerId: uid,
        ...payload,
        status: 'draft',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...payload,
        status: draft.status === 'published' ? 'published' : 'draft',
        updatedAt: serverTimestamp(),
      });
    }
    return draftId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteJobDraftFromFirestore(draftId: string): Promise<void> {
  if (!canUseFirestore()) return;
  const uid = auth.currentUser!.uid;
  if (!/^[a-zA-Z0-9_-]+$/.test(draftId)) return;

  const docPath = `users/${uid}/job_drafts/${draftId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'job_drafts', draftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
