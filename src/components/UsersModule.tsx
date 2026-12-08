import { useEffect, useState, type FormEvent } from 'react';
import { Lock, LogIn, Shield, UserCheck, UserPlus } from 'lucide-react';
import { apiFetch } from '../api.ts';
import type { AuthUser, Branch, ManagedUser, UserRole } from '../types.ts';

interface UsersModuleProps {
  currentUser: AuthUser;
  branches: Branch[];
  onSignInClick?: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  production_manager: 'Production Manager',
  branch_manager: 'Branch Manager',
};

const DEMO_ROLE_MATRIX = [
  {
    role: 'Administrator',
    scope: 'All Factory Branches & Global Configuration',
    permissions: 'Manage branches, run forecasts, approve transfers, upload/reset datasets, and manage team access.',
    accent: 'bg-[#34483F]',
  },
  {
    role: 'Production Manager',
    scope: 'Cross-Branch Production & Logistics',
    permissions: 'Run forecasts, adjust production schedules, balance surplus stock via inter-branch transfers, and export reports.',
    accent: 'bg-[#6D9478]',
  },
  {
    role: 'Branch Manager',
    scope: 'Assigned Plant Only',
    permissions: 'View plant forecasts, update branch stock & safety thresholds, and upload branch operations logs.',
    accent: 'bg-[#4E7D96]',
  },
];

export function UsersModule({ currentUser, branches, onSignInClick }: UsersModuleProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('production_manager');
  const [branchId, setBranchId] = useState<string>(branches[0] ? String(branches[0].id) : '');
  const [creating, setCreating] = useState(false);

  async function loadUsers() {
    if (currentUser.isDemo) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ users: ManagedUser[] }>('/api/users');
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user accounts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, [currentUser.isDemo]);

  if (currentUser.isDemo) {
    return (
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] text-white rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-md border border-[#34483F]">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-[#B8CDBB] mb-1">
              <Lock className="w-3.5 h-3.5" />
              <span>Privacy Protected in Demo Mode</span>
            </div>
            <h3 className="text-lg font-bold text-[#F7F5EF]">Role-Based Access Control Matrix</h3>
            <p className="text-sm text-[#DFECF3]/90 mt-1">
              Registered account emails and credentials are hidden during guest demo sessions so private user information is never exposed.
            </p>
          </div>
          {onSignInClick && (
            <button
              onClick={onSignInClick}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#E8F0E8] text-[#25352E] hover:bg-white rounded-xl cursor-pointer whitespace-nowrap transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-[#34483F]" />
              <span>Admin Sign In</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DEMO_ROLE_MATRIX.map((item) => (
            <div key={item.role} className="tf-card relative overflow-hidden bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
              <div className={`absolute inset-x-0 top-0 h-1 ${item.accent}`} />
              <div className="flex items-center gap-2 text-[#34483F] font-semibold">
                <UserCheck className="w-4 h-4 text-[#34483F]" />
                <span>{item.role}</span>
              </div>
              <div className="text-xs font-medium text-[#4E7D96] mt-1">{item.scope}</div>
              <p className="text-xs text-[#556B60] mt-3 leading-relaxed">{item.permissions}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          branchId: role === 'branch_manager' ? Number(branchId) : null,
        }),
      });
      setName('');
      setEmail('');
      setPassword('');
      setFeedback('User account created with salted scrypt password hash.');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  }

  async function toggleActive(u: ManagedUser) {
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: u.role,
          branchId: u.branch_id,
          isActive: !u.is_active,
        }),
      });
      setFeedback(`Updated account status for ${u.email}.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update user.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <UserPlus className="w-4 h-4 text-[#34483F]" />
          <h3 className="text-base font-semibold text-[#34483F]">Create User Account &amp; Role Assignment</h3>
        </div>

        {feedback && (
          <div className="mb-4 p-3.5 rounded-xl bg-[#E8F0E8] border border-[#B8CDBB] text-sm text-[#25352E]">
            {feedback}
          </div>
        )}
        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
        )}

        <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rohan Deshmukh"
              className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rohan@company.com"
              className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1">Password (min 6 chars)</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl"
            >
              <option value="admin">Administrator</option>
              <option value="production_manager">Production Manager</option>
              <option value="branch_manager">Branch Manager</option>
            </select>
          </div>
          {role === 'branch_manager' ? (
            <div>
              <label className="block text-xs font-medium text-[#556B60] mb-1">Assigned Branch</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl"
              >
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 text-sm font-semibold bg-[#34483F] hover:bg-[#25352E] text-white rounded-xl cursor-pointer transition-colors"
            >
              {creating ? 'Adding...' : 'Create User'}
            </button>
          )}
          {role === 'branch_manager' && (
            <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 text-sm font-semibold bg-[#34483F] hover:bg-[#25352E] text-white rounded-xl cursor-pointer transition-colors"
              >
                {creating ? 'Adding...' : 'Create Branch Manager'}
              </button>
            </div>
          )}
        </form>
      </div>

      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#B8CDBB]/50 flex items-center gap-2 bg-[#E8F0E8]/55">
          <Shield className="w-4 h-4 text-[#34483F]" />
          <h3 className="text-base font-semibold text-[#34483F]">Registered Accounts &amp; Permissions</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-xs font-medium text-[#556B60]">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Branch Scope</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F0E8] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#556B60]">
                    Loading users...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#DFECF3]/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#34483F]">{u.name}</div>
                      <div className="text-xs text-[#556B60]">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-[#34483F]">{ROLE_LABELS[u.role]}</td>
                    <td className="py-3 px-4 text-[#556B60]">
                      {u.role === 'branch_manager' ? u.branch_name || 'Unassigned' : 'All Branches'}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span className={u.is_active ? 'text-[#34483F]' : 'text-rose-700'}>
                        {u.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {u.id === currentUser.id ? (
                        <span className="text-xs text-[#556B60]">Current Session</span>
                      ) : (
                        <button
                          onClick={() => toggleActive(u)}
                          className="text-xs font-medium text-[#34483F] hover:text-[#25352E] cursor-pointer"
                        >
                          {u.is_active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
