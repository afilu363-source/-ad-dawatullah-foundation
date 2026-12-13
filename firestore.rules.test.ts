/**
 * Dirty Dozen Security Rule Adversarial Payloads & Invariant Assertions
 * Verifies payload shape & boundary guards aligned with firestore.rules.
 */

export interface DirtyPayloadCase {
  id: string;
  title: string;
  targetPath: string;
  expectedResult: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyPayloadCase[] = [
  {
    id: 'DD-01',
    title: 'Unverified admin email spoof',
    targetPath: '/members/mem_01',
    expectedResult: 'PERMISSION_DENIED',
    payload: { email: 'afilu363@gmail.com', email_verified: false },
  },
  {
    id: 'DD-02',
    title: 'Self-assigned admin role by volunteer',
    targetPath: '/staff_roles/volunteer@example.com',
    expectedResult: 'PERMISSION_DENIED',
    payload: { email: 'volunteer@example.com', role: 'admin', active: true },
  },
  {
    id: 'DD-03',
    title: 'Volunteer reading isolated PII contact doc',
    targetPath: '/members/mem_01/private/contact',
    expectedResult: 'PERMISSION_DENIED',
    payload: { operation: 'get', role: 'volunteer' },
  },
  {
    id: 'DD-04',
    title: 'Shadow field injection on contribution',
    targetPath: '/contributions/c_01',
    expectedResult: 'PERMISSION_DENIED',
    payload: { memberId: 'mem_01', amount: 500, approvedByAdmin: true },
  },
  {
    id: 'DD-05',
    title: 'Client-forged backdated createdAt timestamp',
    targetPath: '/expenses/e_01',
    expectedResult: 'PERMISSION_DENIED',
    payload: { title: 'Test', amount: 200, createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-06',
    title: 'Impersonated recordedBy UID',
    targetPath: '/contributions/c_02',
    expectedResult: 'PERMISSION_DENIED',
    payload: { recordedBy: 'another_user_uid', amount: 1000 },
  },
  {
    id: 'DD-07',
    title: 'Cashier tampering with terminal paid contribution',
    targetPath: '/contributions/c_paid',
    expectedResult: 'PERMISSION_DENIED',
    payload: { existingStatus: 'paid', amount: 1 },
  },
  {
    id: 'DD-08',
    title: 'Cashier attempting to delete a member',
    targetPath: '/members/mem_01',
    expectedResult: 'PERMISSION_DENIED',
    payload: { operation: 'delete', role: 'cashier' },
  },
  {
    id: 'DD-09',
    title: 'Oversized document ID poisoning',
    targetPath: `/projects/${'x'.repeat(300)}`,
    expectedResult: 'PERMISSION_DENIED',
    payload: { title: 'Poison ID Project' },
  },
  {
    id: 'DD-10',
    title: 'Orphaned contribution referencing missing member',
    targetPath: '/contributions/c_03',
    expectedResult: 'PERMISSION_DENIED',
    payload: { memberId: 'missing_member_999', amount: 500 },
  },
  {
    id: 'DD-11',
    title: 'Negative expense amount poisoning',
    targetPath: '/expenses/e_02',
    expectedResult: 'PERMISSION_DENIED',
    payload: { title: 'Refund Hack', amount: -500 },
  },
  {
    id: 'DD-12',
    title: 'Unauthenticated blanket list scrape of staff_roles',
    targetPath: '/staff_roles',
    expectedResult: 'PERMISSION_DENIED',
    payload: { operation: 'list', auth: null },
  },
];
