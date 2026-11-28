/**
 * Security Rules Specification Verification Matrix for CapyPera
 * Run against Firebase Emulator Suite when testing locally with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  { id: 'DD-01', description: 'Cross-user list on accounts', path: '/users/userA/accounts', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 'DD-02', description: 'Identity spoofing userId mismatch', path: '/users/userA/accounts/acc1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-03', description: 'Unverified email workspace write', path: '/users/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-04', description: 'Ghost field injection isAdmin', path: '/users/userA/accounts/acc1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-05', description: 'Client timestamp forgery on create', path: '/users/userA/transactions/tx1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-06', description: 'Immutable createdAt mutation on update', path: '/users/userA/accounts/acc1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-07', description: 'Overlong document ID poisoning', path: '/users/userA/transactions/' + 'a'.repeat(200), operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-08', description: 'Invalid customBgHex pattern', path: '/users/userA', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-09', description: 'customPlatforms exceeds max 10 items', path: '/users/userA', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-10', description: 'Orphaned installment referencing missing card', path: '/users/userA/installments/inst1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-11', description: 'Update on terminal paid pautang record', path: '/users/userA/pautang/p1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-12', description: 'Unauthenticated read on user workspace', path: '/users/userA', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 'DD-13', description: 'Update on terminal paid borrowedDebts record', path: '/users/userA/borrowedDebts/debt1', operation: 'update', expected: 'PERMISSION_DENIED' },
];
