import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  Firestore,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  getStaffProvisionerAuthAndDb,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AuthProviderType,
  HourlyRate,
  ShiftId,
  ShiftRecord,
  UserAccount,
  UserRole,
} from '../types/attendance';
import { normalizeStaffHourlyRate } from '../utils/storage';

const INTERNAL_USERNAME_DOMAIN = 'ptbilliards.club';

export function normalizeLoginIdentifierToEmail(rawIdentifier: string): {
  authEmail: string;
  username: string;
  realEmail: string;
} {
  const cleaned = rawIdentifier.trim().toLowerCase();
  if (cleaned.includes('@')) {
    const prefix = cleaned.split('@')[0] || 'nhanvien';
    return {
      authEmail: cleaned,
      username: prefix.slice(0, 64),
      realEmail: cleaned,
    };
  }
  const safeUser = cleaned.replace(/[^a-z0-9._-]/g, '') || 'nhanvien';
  return {
    authEmail: `${safeUser}@${INTERNAL_USERNAME_DOMAIN}`,
    username: safeUser.slice(0, 64),
    realEmail: '',
  };
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

function mapDocToAccount(
  uid: string,
  pubData: Record<string, unknown>,
  privData?: Record<string, unknown>
): UserAccount {
  const role: UserRole = pubData.role === 'admin' ? 'admin' : 'staff';
  return {
    id: uid,
    fullName: String(pubData.fullName || pubData.username || 'Nhân viên'),
    username: String(pubData.username || uid.slice(0, 8)),
    email: privData ? String(privData.email || '') : '',
    role,
    authProvider: pubData.authProvider === 'google' ? 'google' : 'password',
    hourlyRate: role === 'admin' ? 0 : normalizeStaffHourlyRate(pubData.hourlyRate),
    createdAt: toMillis(pubData.createdAt),
    updatedAt: toMillis(pubData.updatedAt),
  };
}

function mapDocToShiftRecord(id: string, data: Record<string, unknown>): ShiftRecord {
  const shiftsRaw = Array.isArray(data.shifts) ? data.shifts : [];
  const shifts = shiftsRaw.filter(
    (s): s is ShiftId => s === 'morning' || s === 'afternoon' || s === 'evening'
  );
  const statusRaw = data.status;
  const status =
    statusRaw === 'approved' || statusRaw === 'rejected' ? statusRaw : 'pending';

  return {
    id,
    employeeId: String(data.employeeId || ''),
    employeeName: String(data.employeeName || ''),
    employeeHandle: String(data.employeeHandle || ''),
    workDate: String(data.workDate || ''),
    shifts,
    baseHours: Number(data.baseHours) || 0,
    overtimeMinutes: Number(data.overtimeMinutes) || 0,
    totalMinutes: Number(data.totalMinutes) || 0,
    note: String(data.note || ''),
    status,
    createdAt: toMillis(data.createdAt),
    reviewedAt: data.reviewedAt ? toMillis(data.reviewedAt) : undefined,
  };
}

// ==================== ADMIN LOCK REAL-TIME SUBSCRIPTION ====================
export function subscribeAdminLock(
  onUpdate: (hasAdmin: boolean) => void,
  onStatusError?: () => void
): Unsubscribe {
  const lockRef = doc(db, 'system_state', 'admin_lock');
  return onSnapshot(
    lockRef,
    (snap) => {
      onUpdate(snap.exists() && snap.data()?.hasAdmin === true);
    },
    (err) => {
      if (onStatusError) onStatusError();
      handleFirestoreError(err, OperationType.GET, 'system_state/admin_lock');
    }
  );
}

export async function fetchAdminLockFromServer(): Promise<boolean> {
  const lockRef = doc(db, 'system_state', 'admin_lock');
  try {
    const snap = await getDocFromServer(lockRef);
    return snap.exists() && snap.data()?.hasAdmin === true;
  } catch (err) {
    if (err instanceof Error && err.message.includes('the client is offline')) {
      throw new Error('CLOUD_UNAVAILABLE');
    }
    handleFirestoreError(err, OperationType.GET, 'system_state/admin_lock');
  }
}

// ==================== STRICT CLOUD PROFILE LOOKUP ====================
export async function fetchUserProfile(uid: string): Promise<UserAccount | null> {
  const pubPath = `users_public/${uid}`;
  const privPath = `users_private/${uid}`;
  try {
    const [pubSnap, privSnap, adminSnap] = await Promise.all([
      getDocFromServer(doc(db, 'users_public', uid)),
      getDocFromServer(doc(db, 'users_private', uid)),
      getDocFromServer(doc(db, 'admins', uid)).catch(() => null),
    ]);
    if (!pubSnap.exists()) return null;

    const account = mapDocToAccount(
      uid,
      pubSnap.data() as Record<string, unknown>,
      privSnap.exists() ? (privSnap.data() as Record<string, unknown>) : undefined
    );

    // Trust server /admins/{uid} marker as source of truth if present
    if (adminSnap && adminSnap.exists()) {
      account.role = 'admin';
      account.hourlyRate = 0;
    }
    return account;
  } catch (err) {
    if (err instanceof Error && err.message.includes('the client is offline')) {
      throw new Error('CLOUD_UNAVAILABLE');
    }
    handleFirestoreError(err, OperationType.GET, `${pubPath} | ${privPath}`);
  }
}

async function checkEmailExistsInOtherUid(email: string, currentUid: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  try {
    const snap = await getDocsFromServer(
      query(collection(db, 'users_private'), where('email', '==', normalized))
    );
    let existsOther = false;
    snap.forEach((docItem) => {
      if (docItem.id !== currentUid) {
        existsOther = true;
      }
    });
    return existsOther;
  } catch {
    return false;
  }
}

async function persistNewCloudProfile(params: {
  user: User;
  fullName: string;
  username: string;
  email: string;
  role: UserRole;
  authProvider: AuthProviderType;
  hourlyRate: number;
  targetDb?: Firestore;
}): Promise<UserAccount> {
  const { user, fullName, username, email, role, authProvider, hourlyRate, targetDb } = params;
  const activeDb = targetDb ?? db;
  const uid = user.uid;
  const safeName = fullName.trim().slice(0, 100) || 'Nhân viên';
  const safeUsername = username.trim().slice(0, 64) || uid.slice(0, 10);
  const safeEmail = email.trim().toLowerCase().slice(0, 160);
  const finalRate = role === 'admin' ? 0 : normalizeStaffHourlyRate(hourlyRate);

  const batch = writeBatch(activeDb);

  if (role === 'admin') {
    batch.set(doc(activeDb, 'system_state', 'admin_lock'), {
      hasAdmin: true,
      lockedAt: serverTimestamp(),
    });
    batch.set(doc(activeDb, 'admins', uid), {
      uid,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(activeDb, 'users_public', uid), {
    uid,
    fullName: safeName,
    username: safeUsername,
    role,
    authProvider,
    hourlyRate: finalRate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(activeDb, 'users_private', uid), {
    uid,
    email: safeEmail,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users_public/${uid}`);
  }

  return {
    id: uid,
    fullName: safeName,
    username: safeUsername,
    email: safeEmail,
    role,
    authProvider,
    hourlyRate: finalRate,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// ==================== AUTH OPERATIONS ====================
export async function registerWithPasswordCloud(params: {
  fullName: string;
  rawIdentifier: string;
  password: string;
  chosenRole: UserRole;
  hourlyRate?: HourlyRate;
}): Promise<UserAccount> {
  const { fullName, rawIdentifier, password, chosenRole, hourlyRate } = params;

  // Verify cloud connectivity and admin_lock BEFORE creating Firebase Auth account
  const hasAdmin = await fetchAdminLockFromServer();
  if (chosenRole === 'admin' && hasAdmin) {
    throw new Error('ADMIN_ALREADY_EXISTS');
  }

  const finalRole: UserRole = hasAdmin ? 'staff' : chosenRole;
  if (finalRole === 'staff' && !hourlyRate) {
    throw new Error('MISSING_HOURLY_RATE');
  }

  const { authEmail, username, realEmail } = normalizeLoginIdentifierToEmail(rawIdentifier);
  const credential = await createUserWithEmailAndPassword(auth, authEmail, password);
  await updateProfile(credential.user, { displayName: fullName.trim().slice(0, 100) });

  try {
    return await persistNewCloudProfile({
      user: credential.user,
      fullName,
      username,
      email: realEmail || authEmail,
      role: finalRole,
      authProvider: 'password',
      hourlyRate: finalRole === 'admin' ? 0 : (hourlyRate as HourlyRate),
    });
  } catch (err) {
    try {
      await credential.user.delete();
    } catch {
      await signOut(auth);
    }
    throw err;
  }
}

export async function loginWithPasswordCloud(
  rawIdentifier: string,
  password: string
): Promise<UserAccount> {
  await fetchAdminLockFromServer();

  const { authEmail } = normalizeLoginIdentifierToEmail(rawIdentifier);
  const credential = await signInWithEmailAndPassword(auth, authEmail, password);
  const profile = await fetchUserProfile(credential.user.uid);
  if (!profile) {
    await signOut(auth);
    throw new Error('ACCOUNT_DELETED_BY_ADMIN');
  }
  return profile;
}

export type GoogleLoginOutcome =
  | { status: 'authenticated'; profile: UserAccount }
  | {
      status: 'needs_new_staff_onboarding';
      suggestedName: string;
      email: string;
      hasAdmin: boolean;
    };

export async function loginWithGoogleCloud(): Promise<GoogleLoginOutcome> {
  // Step 1: Confirm Firestore cloud is reachable BEFORE proceeding
  const hasAdmin = await fetchAdminLockFromServer();

  // Step 2: Popup Google Sign-In
  const credential = await signInWithPopup(auth, googleProvider);
  const fbUser = credential.user;
  const email = (fbUser.email || '').trim().toLowerCase();

  // Step 3: Read exact user record from Firestore cloud FIRST (by UID)
  const existingProfile = await fetchUserProfile(fbUser.uid);
  if (existingProfile) {
    return { status: 'authenticated', profile: existingProfile };
  }

  // Step 4: Guard against email collision across different auth UIDs
  const emailRegisteredElsewhere = await checkEmailExistsInOtherUid(email, fbUser.uid);
  if (emailRegisteredElsewhere) {
    await signOut(auth);
    throw new Error('EXISTING_EMAIL_DIFFERENT_AUTH');
  }

  // Step 5: Brand-new Gmail -> require explicit name & hourlyRate selection via onboarding modal
  const suggestedName = fbUser.displayName?.trim() || email.split('@')[0] || 'Nhân viên';

  return {
    status: 'needs_new_staff_onboarding',
    suggestedName,
    email,
    hasAdmin,
  };
}

export async function registerWithGoogleCloud(params: {
  fullName?: string;
  chosenRole: UserRole;
  hourlyRate?: HourlyRate;
}): Promise<UserAccount> {
  const hasAdmin = await fetchAdminLockFromServer();
  if (params.chosenRole === 'admin' && hasAdmin) {
    throw new Error('ADMIN_ALREADY_EXISTS');
  }

  const effectiveDesiredRole: UserRole = hasAdmin ? 'staff' : params.chosenRole;
  if (effectiveDesiredRole === 'staff' && !params.hourlyRate) {
    throw new Error('MISSING_HOURLY_RATE');
  }

  const credential = await signInWithPopup(auth, googleProvider);
  const fbUser = credential.user;
  const email = (fbUser.email || '').trim().toLowerCase();

  // If this Google account ALREADY exists on cloud, preserve its existing role & rate!
  const existingProfile = await fetchUserProfile(fbUser.uid);
  if (existingProfile) {
    return existingProfile;
  }

  const emailRegisteredElsewhere = await checkEmailExistsInOtherUid(email, fbUser.uid);
  if (emailRegisteredElsewhere) {
    await signOut(auth);
    throw new Error('EXISTING_EMAIL_DIFFERENT_AUTH');
  }

  // Re-check admin lock from server after popup closes
  const latestHasAdmin = await fetchAdminLockFromServer();
  if (params.chosenRole === 'admin' && latestHasAdmin) {
    await signOut(auth);
    throw new Error('ADMIN_ALREADY_EXISTS');
  }

  const finalRole: UserRole = latestHasAdmin ? 'staff' : params.chosenRole;
  if (finalRole === 'staff' && !params.hourlyRate) {
    await signOut(auth);
    throw new Error('MISSING_HOURLY_RATE');
  }

  const displayName =
    params.fullName?.trim() || fbUser.displayName?.trim() || email.split('@')[0] || 'Nhân viên';

  return persistNewCloudProfile({
    user: fbUser,
    fullName: displayName,
    username: email.split('@')[0] || 'nhanvien',
    email,
    role: finalRole,
    authProvider: 'google',
    hourlyRate: finalRole === 'admin' ? 0 : (params.hourlyRate as HourlyRate),
  });
}

export async function confirmCreateNewGoogleStaffCloud(
  fullName: string,
  hourlyRate: HourlyRate
): Promise<UserAccount> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('NO_ACTIVE_GOOGLE_SESSION');
  }
  const email = (fbUser.email || '').trim().toLowerCase();
  const existingProfile = await fetchUserProfile(fbUser.uid);
  if (existingProfile) {
    return existingProfile;
  }

  return persistNewCloudProfile({
    user: fbUser,
    fullName: fullName.trim() || fbUser.displayName || email.split('@')[0] || 'Nhân viên',
    username: email.split('@')[0] || 'nhanvien',
    email,
    role: 'staff',
    authProvider: 'google',
    hourlyRate,
  });
}

export async function logoutCloud(): Promise<void> {
  await signOut(auth);
}

export async function changeOwnPasswordCloud(
  oldPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('NO_ACTIVE_SESSION');
  }
  const cred = EmailAuthProvider.credential(user.email, oldPassword);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPassword);
}

export async function updateOwnDisplayNameCloud(
  uid: string,
  fullName: string
): Promise<void> {
  const trimmed = fullName.trim().slice(0, 100);
  if (!trimmed) return;
  try {
    await updateDoc(doc(db, 'users_public', uid), {
      fullName: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
  }
}

// ==================== ADMIN STAFF CREATION & EDITING ====================
export async function adminCreateStaffAccountCloud(params: {
  fullName: string;
  rawIdentifier: string;
  password: string;
  hourlyRate: HourlyRate;
}): Promise<UserAccount> {
  const { fullName, rawIdentifier, password, hourlyRate } = params;
  await fetchAdminLockFromServer();

  const { authEmail, username, realEmail } = normalizeLoginIdentifierToEmail(rawIdentifier);
  const { secAuth, secDb } = getStaffProvisionerAuthAndDb();

  const credential = await createUserWithEmailAndPassword(secAuth, authEmail, password);
  await updateProfile(credential.user, { displayName: fullName.trim().slice(0, 100) });

  try {
    const profile = await persistNewCloudProfile({
      user: credential.user,
      fullName,
      username,
      email: realEmail || authEmail,
      role: 'staff',
      authProvider: 'password',
      hourlyRate,
      targetDb: secDb,
    });
    await signOut(secAuth);
    return profile;
  } catch (err) {
    try {
      await credential.user.delete();
    } catch {
      await signOut(secAuth);
    }
    throw err;
  }
}

export async function adminUpdateStaffProfileCloud(params: {
  uid: string;
  fullName: string;
  hourlyRate: HourlyRate;
}): Promise<void> {
  const { uid, fullName, hourlyRate } = params;
  const trimmed = fullName.trim().slice(0, 100);
  if (!trimmed) return;
  const safeRate = normalizeStaffHourlyRate(hourlyRate);

  try {
    await updateDoc(doc(db, 'users_public', uid), {
      fullName: trimmed,
      hourlyRate: safeRate,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
  }
}

// ==================== REAL-TIME DATA SUBSCRIPTIONS ====================
export function subscribeAdminWorkspace(
  onAccounts: (accounts: UserAccount[]) => void,
  onRecords: (records: ShiftRecord[]) => void,
  onSynced?: () => void
): Unsubscribe {
  let publicMap = new Map<string, Record<string, unknown>>();
  let privateMap = new Map<string, Record<string, unknown>>();

  const emitMergedAccounts = () => {
    const merged: UserAccount[] = [];
    publicMap.forEach((pubData, uid) => {
      merged.push(mapDocToAccount(uid, pubData, privateMap.get(uid)));
    });
    merged.sort((a, b) => a.createdAt - b.createdAt);
    onAccounts(merged);
    if (onSynced) onSynced();
  };

  const unsubPub = onSnapshot(
    collection(db, 'users_public'),
    (snap) => {
      const next = new Map<string, Record<string, unknown>>();
      snap.forEach((d) => next.set(d.id, d.data() as Record<string, unknown>));
      publicMap = next;
      emitMergedAccounts();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users_public')
  );

  const unsubPriv = onSnapshot(
    collection(db, 'users_private'),
    (snap) => {
      const next = new Map<string, Record<string, unknown>>();
      snap.forEach((d) => next.set(d.id, d.data() as Record<string, unknown>));
      privateMap = next;
      emitMergedAccounts();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users_private')
  );

  const unsubRecords = onSnapshot(
    collection(db, 'shift_records'),
    (snap) => {
      const list: ShiftRecord[] = [];
      snap.forEach((d) =>
        list.push(mapDocToShiftRecord(d.id, d.data() as Record<string, unknown>))
      );
      list.sort((a, b) => b.createdAt - a.createdAt);
      onRecords(list);
      if (onSynced) onSynced();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'shift_records')
  );

  return () => {
    unsubPub();
    unsubPriv();
    unsubRecords();
  };
}

export function subscribeStaffRecords(
  uid: string,
  onRecords: (records: ShiftRecord[]) => void,
  onProfileUpdate: (profile: UserAccount | null) => void,
  onSynced?: () => void
): Unsubscribe {
  const q = query(
    collection(db, 'shift_records'),
    where('employeeId', '==', uid)
  );

  const unsubRecords = onSnapshot(
    q,
    (snap) => {
      const list: ShiftRecord[] = [];
      snap.forEach((d) =>
        list.push(mapDocToShiftRecord(d.id, d.data() as Record<string, unknown>))
      );
      list.sort((a, b) => b.createdAt - a.createdAt);
      onRecords(list);
      if (onSynced) onSynced();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'shift_records')
  );

  const unsubProfile = onSnapshot(
    doc(db, 'users_public', uid),
    async (snap) => {
      if (!snap.exists()) {
        onProfileUpdate(null);
        return;
      }
      const privSnap = await getDoc(doc(db, 'users_private', uid)).catch(() => null);
      onProfileUpdate(
        mapDocToAccount(
          uid,
          snap.data() as Record<string, unknown>,
          privSnap && privSnap.exists()
            ? (privSnap.data() as Record<string, unknown>)
            : undefined
        )
      );
      if (onSynced) onSynced();
    },
    (err) => handleFirestoreError(err, OperationType.GET, `users_public/${uid}`)
  );

  return () => {
    unsubRecords();
    unsubProfile();
  };
}

export async function refreshCloudData(user: UserAccount): Promise<{
  accounts?: UserAccount[];
  records: ShiftRecord[];
}> {
  if (user.role === 'admin') {
    try {
      const [pubSnap, privSnap, recSnap] = await Promise.all([
        getDocsFromServer(collection(db, 'users_public')),
        getDocsFromServer(collection(db, 'users_private')),
        getDocsFromServer(collection(db, 'shift_records')),
      ]);
      const privMap = new Map<string, Record<string, unknown>>();
      privSnap.forEach((d) => privMap.set(d.id, d.data() as Record<string, unknown>));

      const accList: UserAccount[] = [];
      pubSnap.forEach((d) =>
        accList.push(
          mapDocToAccount(
            d.id,
            d.data() as Record<string, unknown>,
            privMap.get(d.id)
          )
        )
      );
      accList.sort((a, b) => a.createdAt - b.createdAt);

      const recList: ShiftRecord[] = [];
      recSnap.forEach((d) =>
        recList.push(mapDocToShiftRecord(d.id, d.data() as Record<string, unknown>))
      );
      recList.sort((a, b) => b.createdAt - a.createdAt);

      return { accounts: accList, records: recList };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'shift_records');
    }
  } else {
    try {
      const recSnap = await getDocsFromServer(
        query(
          collection(db, 'shift_records'),
          where('employeeId', '==', user.id)
        )
      );
      const recList: ShiftRecord[] = [];
      recSnap.forEach((d) =>
        recList.push(mapDocToShiftRecord(d.id, d.data() as Record<string, unknown>))
      );
      recList.sort((a, b) => b.createdAt - a.createdAt);
      return { records: recList };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'shift_records');
    }
  }
}

// ==================== SHIFT & ADMIN ACTIONS ====================
export async function createShiftRecordCloud(params: {
  user: UserAccount;
  workDate: string;
  shifts: ShiftId[];
  overtimeMinutes: number;
  note: string;
}): Promise<void> {
  const { user, workDate, shifts, overtimeMinutes, note } = params;
  const recordId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const uniqueShifts = Array.from(new Set(shifts)).slice(0, 3);
  const baseHours = uniqueShifts.length * 5;
  const clampedOt = Math.max(0, Math.min(180, Math.round(overtimeMinutes / 15) * 15));
  const totalMinutes = baseHours * 60 + clampedOt;
  const safeNote = note.trim().slice(0, 300);

  const batch = writeBatch(db);
  batch.set(doc(db, 'shift_records', recordId), {
    employeeId: user.id,
    employeeName: user.fullName.slice(0, 100),
    employeeHandle: (user.email || user.username).slice(0, 160),
    workDate,
    shifts: uniqueShifts,
    baseHours,
    overtimeMinutes: clampedOt,
    totalMinutes,
    note: safeNote,
    status: 'pending',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `shift_records/${recordId}`);
  }
}

export async function cancelPendingShiftCloud(recordId: string): Promise<void> {
  const path = `shift_records/${recordId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'shift_records', recordId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function reviewShiftRecordCloud(
  recordId: string,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const path = `shift_records/${recordId}`;
  try {
    await updateDoc(doc(db, 'shift_records', recordId), {
      status: decision,
      reviewedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function approveAllPendingShiftsCloud(recordIds: string[]): Promise<void> {
  if (recordIds.length === 0) return;
  const batch = writeBatch(db);
  recordIds.forEach((id) => {
    batch.update(doc(db, 'shift_records', id), {
      status: 'approved',
      reviewedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'shift_records');
  }
}

export async function sendPasswordResetForStaffCloud(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function deleteStaffMemberCloud(targetUid: string): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || targetUid === currentUid) {
    throw new Error('CANNOT_DELETE_SELF');
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users_public', targetUid));
  batch.delete(doc(db, 'users_private', targetUid));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users_public/${targetUid}`);
  }
}
