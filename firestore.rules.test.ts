/**
 * Phase 0: Security Rules Verification Suite (Dirty Dozen Payloads)
 * Maps each adversarial attack vector from security_spec.md to expected PERMISSION_DENIED outcomes.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const dirtyDozenPayloads: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Self-Admin Escalation on Profile Create',
    collection: 'users_public/attacker123',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'attacker123', role: 'admin', status: 'active' }
  },
  {
    id: 'DD-02',
    name: 'Shadow Ghost Field Injection',
    collection: 'users_public/user1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { displayName: 'Hacker', isVerifiedVip: true }
  },
  {
    id: 'DD-03',
    name: 'Cross-User PII Snooping',
    collection: 'users_private/victimUid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { requesterUid: 'otherMemberUid' }
  },
  {
    id: 'DD-04',
    name: 'Unverified Email Spoofing of Bootstrap Admin',
    collection: 'admins/spoofUid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { email: 'carlosgabriel00007@gmail.com', email_verified: false }
  },
  {
    id: 'DD-05',
    name: 'Blanket List Scraping on Private Notifications',
    collection: 'notifications',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: { queryWithoutRecipientWhereClause: true }
  },
  {
    id: 'DD-06',
    name: 'Orphaned Like Counter Desync',
    collection: 'posts/post1/likes/user1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'user1', missingAtomicParentIncrement: true }
  },
  {
    id: 'DD-07',
    name: 'Document ID Poisoning (>128 chars)',
    collection: `posts/${'a'.repeat(500)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { authorId: 'user1', text: 'overflow id' }
  },
  {
    id: 'DD-08',
    name: 'Author Spoofing & Oversized Text Poisoning',
    collection: 'posts/postValidId',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { authorId: 'victimUid', text: 'x'.repeat(2500) }
  },
  {
    id: 'DD-09',
    name: 'DM Eavesdropping by Non-Participant',
    collection: 'conversations/u1_u2/messages/m1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { senderId: 'u3', participants: ['u1', 'u2'], text: 'intrusion' }
  },
  {
    id: 'DD-10',
    name: 'Invite Code Reuse Attack',
    collection: 'invites/MAIS-2000-VIP',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { existingStatus: 'used', status: 'used', usedByUid: 'attacker2' }
  },
  {
    id: 'DD-11',
    name: 'Report Terminal State Bypass by Non-Admin',
    collection: 'reports/rep1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'open' }
  },
  {
    id: 'DD-12',
    name: 'Client Timestamp Forgery',
    collection: 'posts/postTimeForge',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { authorId: 'user1', createdAt: '1999-12-31T23:59:59Z' }
  }
];
