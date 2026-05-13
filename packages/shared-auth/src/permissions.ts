export type Role = 'owner' | 'admin' | 'manager' | 'agent' | 'qc' | 'billing' | 'platform_admin' | 'custom';

export type Permission =
  | 'org:read'
  | 'org:write'
  | 'org:delete'
  | 'team:read'
  | 'team:write'
  | 'team:invite'
  | 'conversation:read'
  | 'conversation:read_all'
  | 'conversation:write'
  | 'conversation:transfer'
  | 'conversation:close'
  | 'kb:read'
  | 'kb:write'
  | 'kb:delete'
  | 'workorder:read'
  | 'workorder:write'
  | 'routing:read'
  | 'routing:write'
  | 'ai:read'
  | 'ai:write'
  | 'reports:read'
  | 'reports:export'
  | 'billing:read'
  | 'billing:write'
  | 'audit:read'
  | 'api_key:read'
  | 'api_key:write'
  | 'integration:read'
  | 'integration:write'
  | 'qc:read'
  | 'qc:write'
  | 'platform:admin';

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: [
    'org:read', 'org:write', 'org:delete',
    'team:read', 'team:write', 'team:invite',
    'conversation:read', 'conversation:read_all', 'conversation:write', 'conversation:transfer', 'conversation:close',
    'kb:read', 'kb:write', 'kb:delete',
    'workorder:read', 'workorder:write',
    'routing:read', 'routing:write',
    'ai:read', 'ai:write',
    'reports:read', 'reports:export',
    'billing:read', 'billing:write',
    'audit:read',
    'api_key:read', 'api_key:write',
    'integration:read', 'integration:write',
    'qc:read', 'qc:write',
  ],
  admin: [
    'org:read', 'org:write',
    'team:read', 'team:write', 'team:invite',
    'conversation:read', 'conversation:read_all', 'conversation:write', 'conversation:transfer', 'conversation:close',
    'kb:read', 'kb:write', 'kb:delete',
    'workorder:read', 'workorder:write',
    'routing:read', 'routing:write',
    'ai:read', 'ai:write',
    'reports:read', 'reports:export',
    'audit:read',
    'api_key:read', 'api_key:write',
    'integration:read', 'integration:write',
    'qc:read', 'qc:write',
  ],
  manager: [
    'org:read',
    'team:read',
    'conversation:read', 'conversation:read_all', 'conversation:write', 'conversation:transfer', 'conversation:close',
    'kb:read', 'kb:write',
    'workorder:read', 'workorder:write',
    'routing:read',
    'reports:read', 'reports:export',
    'qc:read', 'qc:write',
  ],
  agent: [
    'org:read',
    'conversation:read', 'conversation:write', 'conversation:transfer',
    'kb:read',
    'workorder:read', 'workorder:write',
  ],
  qc: [
    'org:read',
    'conversation:read_all',
    'kb:read',
    'qc:read', 'qc:write',
    'reports:read',
  ],
  billing: ['org:read', 'billing:read', 'billing:write'],
  platform_admin: ['platform:admin'],
  custom: [],
};

export function hasPermission(role: Role, permission: Permission, customPermissions: Permission[] = []): boolean {
  if (role === 'platform_admin') return true;
  if (role === 'custom') return customPermissions.includes(permission);
  return (ROLE_PERMISSIONS[role] ?? []).includes(permission);
}

export function requirePermission(role: Role, permission: Permission, customPermissions: Permission[] = []): void {
  if (!hasPermission(role, permission, customPermissions)) {
    throw new Error(`[PERM] role "${role}" lacks permission "${permission}"`);
  }
}
