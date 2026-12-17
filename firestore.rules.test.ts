// Security TDD specification verifying Dirty Dozen payloads against Firestore rules.
export const DIRTY_DOZEN_CASES = [
  { id: 1, path: '/users/user1', op: 'get', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, path: '/users/user1/private/info', op: 'get', auth: { uid: 'user2', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 3, path: '/users/user1', op: 'create', auth: { uid: 'user1', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { id: 4, path: '/users/user1', op: 'create', auth: { uid: 'user2', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 5, path: '/users/user1', op: 'update', payload: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { id: 6, path: '/users/user1', op: 'create', payload: { isVerified: true }, expected: 'PERMISSION_DENIED' },
  { id: 7, path: '/users/user1', op: 'create', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: 8, path: '/users/user1', op: 'update', payload: { bio: 'a'.repeat(501) }, expected: 'PERMISSION_DENIED' },
  { id: 9, path: '/users/invalid id!!', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 10, path: '/users/user1/saved_providers/p1', op: 'create', auth: { uid: 'user2', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 11, path: '/users/user1/job_drafts/d1', op: 'create', payload: { budgetNgn: -100 }, expected: 'PERMISSION_DENIED' },
  { id: 12, path: '/users/user1/job_drafts/d1', op: 'update', existingStatus: 'published', expected: 'PERMISSION_DENIED' },
] as const;
