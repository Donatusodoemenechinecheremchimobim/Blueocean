import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  ClipboardList,
  Search,
  RefreshCw,
  LogOut,
  Eye,
  EyeOff,
  Plus,
  X,
  DollarSign,
  UserCog,
  ShieldAlert,
  ReceiptText,
  Check,
  AlertCircle,
  Loader2,
  KeyRound,
  Trash2,
  Snowflake,
  CheckCircle2,
  Copy,
  Menu,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import { BlueOceanLogo } from '../components/BlueOceanLogo';

interface AdminUser {
  id: number;
  username: string;
  firstName: string;
  surname: string;
  fullName: string;
  email: string;
  svnr: string;
  svnrMasked: string;
  accountType: 'personal' | 'business';
  businessName?: string;
  emailVerified: boolean;
  balance: number;
  savingsBalance: number;
  accountStatus: 'active' | 'under_review' | 'frozen';
  transfersBlocked: boolean;
  transferBlockReason: string;
  adminNotes: string;
  createdAt: string;
}

interface AdminTransaction {
  id: number;
  date: string;
  merchant: string;
  category: string;
  account_bucket: 'checking' | 'savings';
  type: 'credit' | 'debit';
  status: string;
  amount: number;
  reference: string;
  created_at: string;
}

interface AuditLogRow {
  id: number;
  admin_username: string;
  user_id: number | null;
  target_label: string;
  action: string;
  details: string;
  amount_delta: number | null;
  created_at: string;
}

interface OverviewStats {
  totalUsers: number;
  personalCount: number;
  businessCount: number;
  totalCheckingBalance: number;
  totalSavingsBalance: number;
  totalCombinedBalance: number;
  unverifiedCount: number;
  flaggedCount: number;
  transfersBlockedCount: number;
}

type AdminSection = 'accounts' | 'audit';
type AccountFilter = 'all' | 'personal' | 'business' | 'unverified' | 'flagged' | 'transfers_blocked';
type DrawerTab = 'balance' | 'details' | 'security' | 'transactions';

function formatUsd(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(val) ? val : 0);
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const AdminApp: React.FC = () => {
  // Auth state (Bearer token stored strictly in JS memory, never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string>('');
  const [authSource, setAuthSource] = useState<'env' | 'db' | 'none'>('none');
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Login / First-run setup form inputs
  const [loginUser, setLoginUser] = useState('admin');
  const [loginPass, setLoginPass] = useState('');
  const [setupConfirmPass, setSetupConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  // Workspace navigation & data
  const [section, setSection] = useState<AdminSection>('accounts');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<AccountFilter>('all');
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // Selected customer drawer
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [selectedUserTxs, setSelectedUserTxs] = useState<AdminTransaction[]>([]);
  const [selectedActiveSessions, setSelectedActiveSessions] = useState<number>(0);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('balance');
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerSaving, setDrawerSaving] = useState(false);
  const [drawerFeedback, setDrawerFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );

  // Balance editor form
  const [balBucket, setBalBucket] = useState<'checking' | 'savings'>('checking');
  const [balMode, setBalMode] = useState<'credit' | 'debit' | 'set'>('credit');
  const [balAmount, setBalAmount] = useState('');
  const [balReason, setBalReason] = useState('');

  // Account details editor form
  const [editFirstName, setEditFirstName] = useState('');
  const [editSurname, setEditSurname] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editSvnr, setEditSvnr] = useState('');
  const [editAccountType, setEditAccountType] = useState<'personal' | 'business'>('personal');
  const [editBusinessName, setEditBusinessName] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'under_review' | 'frozen'>('active');
  const [editEmailVerified, setEditEmailVerified] = useState(false);
  const [editTransfersBlocked, setEditTransfersBlocked] = useState(false);
  const [editTransferBlockReason, setEditTransferBlockReason] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Security tools inside drawer
  const [quickBlockReason, setQuickBlockReason] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Create customer modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createType, setCreateType] = useState<'personal' | 'business'>('personal');
  const [createBizName, setCreateBizName] = useState('');
  const [createFirst, setCreateFirst] = useState('');
  const [createSurname, setCreateSurname] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createSvnr, setCreateSvnr] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [showCreatePass, setShowCreatePass] = useState(false);
  const [createBalance, setCreateBalance] = useState('0');
  const [createVerified, setCreateVerified] = useState(true);
  const [createSaving, setCreateSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const showToast = useCallback((type: 'ok' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Check initial Admin Auth configuration status
  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean; source?: 'env' | 'db' | 'none' }) => {
        if (!active) return;
        setAuthSource(data.source ?? 'none');
        setAuthStatusLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAuthError('Could not connect to the Admin API.');
        setAuthStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadWorkspaceData = useCallback(
    async (opts?: { q?: string; f?: AccountFilter }) => {
      if (!authToken) return;
      setLoadingData(true);
      try {
        const qVal = opts?.q ?? searchQuery;
        const fVal = opts?.f ?? filter;
        const params = new URLSearchParams();
        if (qVal.trim()) params.set('search', qVal.trim());
        if (fVal !== 'all') params.set('filter', fVal);

        const [overviewRes, usersRes, auditRes] = await Promise.all([
          fetch('/api/admin/overview', { headers: authHeaders() }),
          fetch(`/api/admin/users?${params.toString()}`, { headers: authHeaders() }),
          fetch('/api/admin/audit-logs', { headers: authHeaders() }),
        ]);

        if (overviewRes.status === 401 || usersRes.status === 401) {
          setAuthToken(null);
          setAuthError('Your admin session expired. Please sign in again.');
          return;
        }

        const [ovData, usersData, auditData] = await Promise.all([
          overviewRes.json(),
          usersRes.json(),
          auditRes.json(),
        ]);

        setOverview(ovData);
        setUsers(Array.isArray(usersData.users) ? usersData.users : []);
        setAuditLogs(Array.isArray(auditData.logs) ? auditData.logs : []);
      } catch {
        showToast('error', 'Failed to refresh database records.');
      } finally {
        setLoadingData(false);
      }
    },
    [authToken, authHeaders, searchQuery, filter, showToast]
  );

  useEffect(() => {
    if (!authToken) return;
    const timer = window.setTimeout(() => {
      loadWorkspaceData();
    }, 140);
    return () => window.clearTimeout(timer);
  }, [authToken, searchQuery, filter, loadWorkspaceData]);

  const populateEditFields = useCallback((u: AdminUser) => {
    setEditFirstName(u.firstName);
    setEditSurname(u.surname);
    setEditUsername(u.username);
    setEditEmail(u.email);
    setEditSvnr(u.svnr);
    setEditAccountType(u.accountType);
    setEditBusinessName(u.businessName ?? '');
    setEditStatus(u.accountStatus);
    setEditEmailVerified(u.emailVerified);
    setEditTransfersBlocked(Boolean(u.transfersBlocked));
    setEditTransferBlockReason(u.transferBlockReason ?? '');
    setQuickBlockReason(u.transferBlockReason ?? '');
    setEditNotes(u.adminNotes ?? '');
  }, []);

  const openCustomerDrawer = useCallback(
    async (userId: number, initialTab: DrawerTab = 'balance') => {
      if (!authToken) return;
      setSelectedUserId(userId);
      setDrawerTab(initialTab);
      setDrawerFeedback(null);
      setBalAmount('');
      setBalReason('');
      setResetNewPass('');
      setDeleteConfirmText('');
      setDrawerLoading(true);
      try {
        const res = await fetch(`/api/admin/users/${userId}`, { headers: authHeaders() });
        const data = await res.json();
        if (!res.ok || !data.user) {
          setDrawerFeedback({ type: 'error', text: data.error || 'Could not load customer.' });
          return;
        }
        setSelectedUser(data.user);
        setSelectedUserTxs(Array.isArray(data.transactions) ? data.transactions : []);
        setSelectedActiveSessions(Number(data.activeSessionsCount ?? 0));
        populateEditFields(data.user);
      } catch {
        setDrawerFeedback({ type: 'error', text: 'Failed to load customer details.' });
      } finally {
        setDrawerLoading(false);
      }
    },
    [authToken, authHeaders, populateEditFields]
  );

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (loginPass !== setupConfirmPass) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not complete setup.');
        return;
      }
      setAuthToken(data.token);
      setAdminUsername(data.admin?.username || loginUser.trim());
      setAuthSource('db');
      setLoginPass('');
      setSetupConfirmPass('');
    } catch {
      setAuthError('Server unavailable. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setAuthToken(data.token);
      setAdminUsername(data.admin?.username || loginUser.trim());
      setLoginPass('');
    } catch {
      setAuthError('Server unavailable. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    if (authToken) {
      fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: authHeaders(),
      }).catch(() => {});
    }
    setAuthToken(null);
    setSelectedUserId(null);
    setSelectedUser(null);
  };

  // Balance Preview Calculation
  const balancePreview = useMemo(() => {
    if (!selectedUser) return null;
    const current = balBucket === 'savings' ? selectedUser.savingsBalance : selectedUser.balance;
    const num = Number(balAmount);
    if (!balAmount.trim() || !Number.isFinite(num) || num < 0) {
      return { current, next: current, delta: 0, valid: false };
    }
    let next = current;
    if (balMode === 'credit') next = Number((current + num).toFixed(2));
    else if (balMode === 'debit') next = Number((current - num).toFixed(2));
    else next = Number(num.toFixed(2));
    const delta = Number((next - current).toFixed(2));
    return { current, next, delta, valid: next >= 0 && (balMode === 'set' || num > 0) };
  }, [selectedUser, balBucket, balMode, balAmount]);

  const handleBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setDrawerFeedback(null);
    setDrawerSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}/balance`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          accountBucket: balBucket,
          mode: balMode,
          amount: Number(balAmount),
          reason: balReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setDrawerFeedback({ type: 'error', text: data.error || 'Unable to update balance.' });
        return;
      }
      setSelectedUser(data.user);
      setSelectedUserTxs(Array.isArray(data.transactions) ? data.transactions : []);
      setBalAmount('');
      setBalReason('');
      setDrawerFeedback({
        type: 'ok',
        text: `Balance updated and logged (Ref: ${data.reference}).`,
      });
      showToast('ok', `Updated balance for @${data.user.username}`);
      loadWorkspaceData();
    } catch {
      setDrawerFeedback({ type: 'error', text: 'Request failed. Please try again.' });
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setDrawerFeedback(null);
    setDrawerSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          firstName: editFirstName.trim(),
          surname: editSurname.trim(),
          username: editUsername.trim(),
          email: editEmail.trim(),
          svnr: editSvnr.trim(),
          accountType: editAccountType,
          businessName: editAccountType === 'business' ? editBusinessName.trim() : null,
          accountStatus: editStatus,
          emailVerified: editEmailVerified,
          transfersBlocked: editTransfersBlocked,
          transferBlockReason: editTransferBlockReason.trim(),
          adminNotes: editNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setDrawerFeedback({ type: 'error', text: data.error || 'Could not save details.' });
        return;
      }
      setSelectedUser(data.user);
      populateEditFields(data.user);
      setDrawerFeedback({ type: 'ok', text: 'Account details saved to database.' });
      showToast('ok', `Saved changes for @${data.user.username}`);
      loadWorkspaceData();
    } catch {
      setDrawerFeedback({ type: 'error', text: 'Failed to save changes.' });
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setDrawerFeedback(null);
    setDrawerSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}/reset-password`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ newPassword: resetNewPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrawerFeedback({ type: 'error', text: data.error || 'Password reset failed.' });
        return;
      }
      setResetNewPass('');
      setSelectedActiveSessions(0);
      setDrawerFeedback({
        type: 'ok',
        text: 'Customer password updated and all previous sessions signed out.',
      });
      showToast('ok', `Reset password for @${selectedUser.username}`);
      loadWorkspaceData();
    } catch {
      setDrawerFeedback({ type: 'error', text: 'Password reset failed.' });
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleQuickFreezeToggle = async () => {
    if (!selectedUser) return;
    const nextStatus = selectedUser.accountStatus === 'frozen' ? 'active' : 'frozen';
    setDrawerSaving(true);
    setDrawerFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ accountStatus: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setDrawerFeedback({ type: 'error', text: data.error || 'Could not update status.' });
        return;
      }
      setSelectedUser(data.user);
      populateEditFields(data.user);
      if (nextStatus === 'frozen') setSelectedActiveSessions(0);
      setDrawerFeedback({
        type: 'ok',
        text:
          nextStatus === 'frozen'
            ? 'Account frozen and all active sessions signed out.'
            : 'Account reactivated.',
      });
      loadWorkspaceData();
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleToggleTransferBlock = async (block: boolean) => {
    if (!selectedUser) return;
    setDrawerSaving(true);
    setDrawerFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}/transfer-block`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          blocked: block,
          reason: block ? quickBlockReason.trim() : '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setDrawerFeedback({
          type: 'error',
          text: data.error || 'Could not update client transfer restriction.',
        });
        return;
      }
      setSelectedUser(data.user);
      populateEditFields(data.user);
      const msg = block
        ? `Outbound transfers blocked for @${data.user.username}.`
        : `Outbound transfers unblocked for @${data.user.username}.`;
      setDrawerFeedback({ type: 'ok', text: msg });
      showToast('ok', msg);
      loadWorkspaceData();
    } catch {
      setDrawerFeedback({ type: 'error', text: 'Failed to update transfer restriction.' });
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleRevokeSessions = async () => {
    if (!selectedUser) return;
    setDrawerSaving(true);
    setDrawerFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}/revoke-sessions`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrawerFeedback({ type: 'error', text: data.error || 'Could not clear sessions.' });
        return;
      }
      setSelectedActiveSessions(0);
      setDrawerFeedback({
        type: 'ok',
        text: `Cleared ${data.revokedCount ?? 0} active customer session(s).`,
      });
      loadWorkspaceData();
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (deleteConfirmText.trim() !== selectedUser.username) {
      setDrawerFeedback({
        type: 'error',
        text: `Type "${selectedUser.username}" exactly to confirm deletion.`,
      });
      return;
    }
    setDrawerSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrawerFeedback({ type: 'error', text: data.error || 'Delete failed.' });
        return;
      }
      const deletedName = selectedUser.username;
      setSelectedUserId(null);
      setSelectedUser(null);
      showToast('ok', `Deleted customer account @${deletedName}`);
      loadWorkspaceData();
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateSaving(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          firstName: createFirst.trim(),
          surname: createSurname.trim(),
          email: createEmail.trim(),
          svnr: createSvnr.trim(),
          password: createPassword,
          accountType: createType,
          businessName: createType === 'business' ? createBizName.trim() : undefined,
          startingBalance: Number(createBalance || 0),
          emailVerified: createVerified,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setCreateError(data.error || 'Could not create customer account.');
        return;
      }
      setCreateOpen(false);
      setCreateFirst('');
      setCreateSurname('');
      setCreateEmail('');
      setCreateSvnr('');
      setCreatePassword('');
      setCreateBizName('');
      setCreateBalance('0');
      showToast('ok', `Created account @${data.user.username}`);
      loadWorkspaceData();
    } catch {
      setCreateError('Server unavailable.');
    } finally {
      setCreateSaving(false);
    }
  };

  // --- LOGIN / FIRST-RUN SETUP SCREEN ---
  if (!authToken) {
    const needsSetup = !authStatusLoading && authSource === 'none';

    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-7 sm:p-8 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.18)] space-y-6">
          <div className="flex items-center gap-3">
            <BlueOceanLogo size={36} variant="default" />
            <div>
              <h1 className="font-display text-lg font-bold text-[#0A1D37] leading-tight">
                BlueOcean Operations
              </h1>
              <p className="text-xs text-slate-500">Dedicated Admin Console</p>
            </div>
          </div>

          {authStatusLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking admin access...</span>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                  {needsSetup ? 'Set Up Admin Access' : 'Admin Sign In'}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {needsSetup
                    ? 'Create your initial administrator login. You can also set ADMIN_USERNAME and ADMIN_PASSWORD in your server .env file.'
                    : 'Sign in to inspect customer accounts, adjust balances, and resolve support issues.'}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <form
                onSubmit={needsSetup ? handleAdminSetupSubmit : handleAdminLoginSubmit}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="admin-username"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Admin Username
                  </label>
                  <input
                    id="admin-username"
                    type="text"
                    autoComplete="username"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    placeholder="admin"
                    className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    {needsSetup ? 'Create Admin Password (10+ chars)' : 'Admin Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="admin-password"
                      type={showPass ? 'text' : 'password'}
                      autoComplete={needsSetup ? 'new-password' : 'current-password'}
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder={needsSetup ? 'Letters & numbers, 10+ chars' : 'Enter password'}
                      className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {needsSetup && (
                  <div>
                    <label
                      htmlFor="admin-password-confirm"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Confirm Admin Password
                    </label>
                    <div className="relative">
                      <input
                        id="admin-password-confirm"
                        type={showConfirmPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={setupConfirmPass}
                        onChange={(e) => setSetupConfirmPass(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPass((v) => !v)}
                        aria-label={showConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        {showConfirmPass ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full h-11 rounded-xl bg-[#0A5C99] hover:bg-[#084D82] disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{needsSetup ? 'Save Admin Credentials & Enter' : 'Sign In to Admin Console'}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED ADMIN CONSOLE WORKSPACE ---
  const filterButtons: { id: AccountFilter; label: string }[] = [
    { id: 'all', label: 'All Accounts' },
    { id: 'personal', label: 'Personal' },
    { id: 'business', label: 'Business' },
    { id: 'unverified', label: 'Unverified Email' },
    { id: 'flagged', label: 'Frozen / Review' },
    { id: 'transfers_blocked', label: 'Transfers Blocked' },
  ];

  const quickReasons =
    balMode === 'credit'
      ? ['Wire Deposit Credit', 'Fee Refund', 'Dispute Refund', 'Balance Correction']
      : balMode === 'debit'
        ? ['Chargeback Adjustment', 'Duplicate Credit Reversal', 'Service Fee Correction']
        : ['Manual Balance Reconciliation', 'Opening Balance Correction'];

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F172A] flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-[#071D38] text-white flex-col justify-between border-r border-slate-800">
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-2.5">
            <BlueOceanLogo size={30} variant="light" />
            <span className="font-display text-base font-semibold tracking-tight whitespace-nowrap">
              BlueOcean Admin
            </span>
          </div>

          <nav className="space-y-1" aria-label="Admin sections">
            <button
              type="button"
              onClick={() => setSection('accounts')}
              className={`w-full flex items-center gap-2.5 px-3.5 h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                section === 'accounts'
                  ? 'bg-[#0A5C99] text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Customer Accounts</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('audit')}
              className={`w-full flex items-center gap-2.5 px-3.5 h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                section === 'audit'
                  ? 'bg-[#0A5C99] text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Activity &amp; Audit Log</span>
            </button>
          </nav>
        </div>

        <div className="p-5 border-t border-white/10 space-y-3">
          <div className="text-xs text-slate-300">
            <div className="font-medium text-white truncate">{adminUsername}</div>
            <div className="text-[11px] text-slate-400">
              {authSource === 'env' ? 'Environment Config' : 'Database Admin'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 h-9 rounded-lg text-xs font-medium text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/60"
          />
          <aside className="relative z-10 w-64 bg-[#071D38] text-white flex flex-col justify-between p-5">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BlueOceanLogo size={26} variant="light" />
                  <span className="font-display text-sm font-semibold">BlueOcean Admin</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSection('accounts');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 h-10 rounded-lg text-sm font-medium ${
                    section === 'accounts' ? 'bg-[#0A5C99] text-white' : 'text-slate-300'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Customer Accounts</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSection('audit');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 h-10 rounded-lg text-sm font-medium ${
                    section === 'audit' ? 'bg-[#0A5C99] text-white' : 'text-slate-300'
                  }`}
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>Activity &amp; Audit Log</span>
                </button>
              </nav>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-3 h-10 rounded-lg text-xs font-medium text-red-300 hover:bg-red-500/15"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400">Operations</span>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-900">
                {section === 'accounts' ? 'Customer Accounts' : 'Activity & Audit Log'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => loadWorkspaceData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#0A5C99] hover:bg-[#084D82] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Customer</span>
            </button>
          </div>
        </header>

        {/* Inline Toast Banner */}
        {notice && (
          <div className="px-4 sm:px-8 pt-4">
            <div
              className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                {notice.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-current opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main className="p-4 sm:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
          {/* Summary Metric Strip (Single Flat Surface, Tabular Figures) */}
          <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <div className="text-xs font-medium text-slate-500">Registered Customers</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                {overview ? overview.totalUsers : '—'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {overview
                  ? `${overview.personalCount} Personal · ${overview.businessCount} Business`
                  : 'Loading database'}
              </div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-slate-500">Total Customer Balances</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0A5C99]">
                {overview ? formatUsd(overview.totalCombinedBalance) : '—'}
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                {overview
                  ? `Chk ${formatUsd(overview.totalCheckingBalance)} · Sav ${formatUsd(overview.totalSavingsBalance)}`
                  : '—'}
              </div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-slate-500">Pending Email Verification</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-amber-600">
                {overview ? overview.unverifiedCount : '—'}
              </div>
              <div className="mt-1 text-xs text-slate-500">Can be verified manually</div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-slate-500">Holds &amp; Transfer Blocks</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-red-600">
                {overview ? overview.flaggedCount + overview.transfersBlockedCount : '—'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {overview
                  ? `${overview.flaggedCount} Frozen/Review · ${overview.transfersBlockedCount} Transfers Blocked`
                  : '—'}
              </div>
            </div>
          </div>

          {section === 'accounts' ? (
            /* CUSTOMER ACCOUNTS DIRECTORY */
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {/* Search & Segmented Filter Toolbar */}
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, username, email, SVNR, or business..."
                    className="w-full h-10 pl-10 pr-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0A5C99]"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  {filterButtons.map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setFilter(btn.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        filter === btn.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Accounts Data Table */}
              {users.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-3">
                  <div className="text-base font-semibold text-slate-900">
                    {loadingData ? 'Loading customer accounts...' : 'No customer accounts found'}
                  </div>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    {searchQuery || filter !== 'all'
                      ? 'No records match your current search or filter. Try clearing the filter.'
                      : 'Once clients sign up on the main BlueOcean banking site—or when you create one here—their accounts appear here.'}
                  </p>
                  {!loadingData && (
                    <button
                      type="button"
                      onClick={() => {
                        setCreateError(null);
                        setCreateOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-[#0A5C99] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create First Customer Account</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4">Customer &amp; Username</th>
                        <th className="py-3 px-4">Account Type</th>
                        <th className="py-3 px-4">SVNR</th>
                        <th className="py-3 px-4 text-right">Checking Balance</th>
                        <th className="py-3 px-4 text-right">Savings Balance</th>
                        <th className="py-3 px-4">Status &amp; Email</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {users.map((u) => (
                        <tr
                          key={u.id}
                          onClick={() => openCustomerDrawer(u.id, 'balance')}
                          className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">{u.fullName}</div>
                            <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono text-[#0A5C99]">@{u.username}</span>
                              <span>·</span>
                              <span className="truncate max-w-[200px]">{u.email}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            <div className="font-medium">
                              {u.accountType === 'business' ? 'Business' : 'Personal'}
                            </div>
                            {u.businessName && (
                              <div className="text-slate-500 truncate max-w-[160px]">
                                {u.businessName}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {u.svnr}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {formatUsd(u.balance)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {formatUsd(u.savingsBalance)}
                          </td>
                          <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                            <div
                              className={`font-semibold ${
                                u.accountStatus === 'active'
                                  ? 'text-emerald-700'
                                  : u.accountStatus === 'frozen'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {u.accountStatus === 'active'
                                ? 'Active'
                                : u.accountStatus === 'frozen'
                                  ? 'Frozen'
                                  : 'Under Review'}
                            </div>
                            <div
                              className={`mt-0.5 ${
                                u.emailVerified ? 'text-slate-500' : 'text-amber-600 font-medium'
                              }`}
                            >
                              {u.emailVerified ? 'Email Verified' : 'Email Unverified'}
                            </div>
                            {u.transfersBlocked && (
                              <div className="mt-0.5 text-red-700 font-semibold">
                                Transfers Blocked
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCustomerDrawer(u.id, 'balance');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0A5C99] hover:text-[#0A5C99] text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                            >
                              Edit / Fix
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            /* ACTIVITY & AUDIT LOG VIEW */
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Admin Activity &amp; Adjustment History
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every balance change, profile correction, password reset, and account freeze is permanently recorded here.
                </p>
              </div>
              {auditLogs.length === 0 ? (
                <div className="py-14 text-center text-sm text-slate-500">
                  No admin actions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4">Date &amp; Time</th>
                        <th className="py-3 px-4">Admin</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Action</th>
                        <th className="py-3 px-4">Details</th>
                        <th className="py-3 px-4 text-right">Amount Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                      {auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                            {formatDateTime(log.created_at)}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                            {log.admin_username}
                          </td>
                          <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                            {log.target_label}
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#0A5C99] whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{log.details}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                            {log.amount_delta === null || log.amount_delta === undefined ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <span
                                className={
                                  log.amount_delta >= 0 ? 'text-emerald-700' : 'text-red-700'
                                }
                              >
                                {log.amount_delta >= 0 ? '+' : ''}
                                {formatUsd(log.amount_delta)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* CUSTOMER ACCOUNT MANAGEMENT SLIDE-OVER DRAWER */}
      {selectedUserId !== null && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setSelectedUserId(null)}
            className="fixed inset-0 bg-slate-900/45"
          />
          <div className="relative z-10 w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col">
            {/* Drawer Header */}
            <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs text-slate-500">
                  Customer ID #{selectedUserId}
                  {selectedUser && ` · Joined ${formatDateTime(selectedUser.createdAt)}`}
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                  {selectedUser ? selectedUser.fullName : 'Loading account...'}
                </h2>
                {selectedUser && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                    <span className="font-mono text-[#0A5C99]">@{selectedUser.username}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedUser.username).catch(() => {});
                        showToast('ok', `Copied @${selectedUser.username}`);
                      }}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      title="Copy username"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <span>·</span>
                    <span>{selectedUser.email}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                aria-label="Close drawer"
                className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerLoading || !selectedUser ? (
              <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading customer record...</span>
              </div>
            ) : (
              <div className="p-6 space-y-6 flex-1">
                {/* Live Balance Summary Row */}
                <div className="grid grid-cols-2 gap-4 pb-5 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      Checking / Operating Balance
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900">
                      {formatUsd(selectedUser.balance)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Savings Balance</div>
                    <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#0A5C99]">
                      {formatUsd(selectedUser.savingsBalance)}
                    </div>
                  </div>
                </div>

                {selectedUser.transfersBlocked && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-red-800">
                      <Ban className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                      <div>
                        <div className="font-semibold">Outbound Transfers Blocked</div>
                        <div className="text-red-700 mt-0.5">
                          {selectedUser.transferBlockReason ||
                            'Client cannot send bank transfers, wires, or bill payments.'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleTransferBlock(false)}
                      disabled={drawerSaving}
                      className="px-3 h-8 rounded-lg bg-white border border-red-300 hover:bg-red-100 text-xs font-semibold text-red-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Unblock
                    </button>
                  </div>
                )}

                {/* Drawer Section Tabs */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  {(
                    [
                      { id: 'balance', label: 'Adjust Balance', icon: <DollarSign className="w-3.5 h-3.5" /> },
                      { id: 'details', label: 'Edit Details', icon: <UserCog className="w-3.5 h-3.5" /> },
                      { id: 'security', label: 'Fix & Security', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
                      { id: 'transactions', label: `Transactions (${selectedUserTxs.length})`, icon: <ReceiptText className="w-3.5 h-3.5" /> },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setDrawerTab(tab.id);
                        setDrawerFeedback(null);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        drawerTab === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>

                {drawerFeedback && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2 ${
                      drawerFeedback.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {drawerFeedback.type === 'ok' ? (
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{drawerFeedback.text}</span>
                  </div>
                )}

                {/* TAB 1: BALANCE ADJUSTMENT */}
                {drawerTab === 'balance' && (
                  <form onSubmit={handleBalanceSubmit} className="space-y-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        1. Choose Which Account to Edit
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setBalBucket('checking')}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            balBucket === 'checking'
                              ? 'border-[#0A5C99] bg-[#0A5C99]/6 text-[#0A1D37]'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-semibold">Checking / Operating</div>
                          <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                            {formatUsd(selectedUser.balance)}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBalBucket('savings')}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            balBucket === 'savings'
                              ? 'border-[#0A5C99] bg-[#0A5C99]/6 text-[#0A1D37]'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-semibold">Savings Account</div>
                          <div className="font-mono tabular-nums text-sm font-bold mt-0.5">
                            {formatUsd(selectedUser.savingsBalance)}
                          </div>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        2. Choose Adjustment Type
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'credit', label: 'Add Funds (+)' },
                            { id: 'debit', label: 'Deduct Funds (−)' },
                            { id: 'set', label: 'Set Exact Balance' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBalMode(opt.id)}
                            className={`h-10 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              balMode === opt.id
                                ? opt.id === 'debit'
                                  ? 'bg-[#921B2D] text-white border-[#921B2D]'
                                  : 'bg-[#0A5C99] text-white border-[#0A5C99]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-bal-amount"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        3. {balMode === 'set' ? 'New Exact Balance (USD)' : 'Amount (USD)'}
                      </label>
                      <input
                        id="admin-bal-amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={balAmount}
                        onChange={(e) => setBalAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono tabular-nums text-base text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-bal-reason"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        4. Reason / Ledger Description
                      </label>
                      <input
                        id="admin-bal-reason"
                        type="text"
                        value={balReason}
                        onChange={(e) => setBalReason(e.target.value)}
                        placeholder="e.g. Refund for duplicate wire charge"
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        required
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {quickReasons.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setBalReason(r)}
                            className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Clear Before -> After Preview */}
                    {balancePreview && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs text-slate-500">Preview Before Saving</div>
                          <div className="mt-1 font-mono tabular-nums text-sm text-slate-900">
                            {formatUsd(balancePreview.current)} →{' '}
                            <strong
                              className={
                                balancePreview.next < 0
                                  ? 'text-red-700'
                                  : 'text-[#0A5C99]'
                              }
                            >
                              {formatUsd(balancePreview.next)}
                            </strong>
                          </div>
                        </div>
                        <div
                          className={`font-mono tabular-nums text-sm font-bold ${
                            balancePreview.delta >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {balancePreview.delta >= 0 ? '+' : ''}
                          {formatUsd(balancePreview.delta)}
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={drawerSaving || !balancePreview?.valid}
                      className="w-full h-11 rounded-xl bg-[#0A5C99] hover:bg-[#084D82] disabled:opacity-50 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {drawerSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Apply Balance Update</span>
                    </button>
                  </form>
                )}

                {/* TAB 2: EDIT ACCOUNT DETAILS */}
                {drawerTab === 'details' && (
                  <form onSubmit={handleSaveDetails} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          First Name
                        </label>
                        <input
                          type="text"
                          value={editFirstName}
                          onChange={(e) => setEditFirstName(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Surname
                        </label>
                        <input
                          type="text"
                          value={editSurname}
                          onChange={(e) => setEditSurname(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Assigned Username
                        </label>
                        <input
                          type="text"
                          value={editUsername}
                          onChange={(e) => setEditUsername(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          SVNR
                        </label>
                        <input
                          type="text"
                          value={editSvnr}
                          onChange={(e) => setEditSvnr(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Account Type
                        </label>
                        <select
                          value={editAccountType}
                          onChange={(e) =>
                            setEditAccountType(e.target.value as 'personal' | 'business')
                          }
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        >
                          <option value="personal">Personal Account</option>
                          <option value="business">Business Account</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Account Status
                        </label>
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(
                              e.target.value as 'active' | 'under_review' | 'frozen'
                            )
                          }
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        >
                          <option value="active">Active (Normal)</option>
                          <option value="under_review">Under Review</option>
                          <option value="frozen">Frozen (Login Blocked)</option>
                        </select>
                      </div>
                    </div>

                    {editAccountType === 'business' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Business / Company Name
                        </label>
                        <input
                          type="text"
                          value={editBusinessName}
                          onChange={(e) => setEditBusinessName(e.target.value)}
                          placeholder="Company name"
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        />
                      </div>
                    )}

                    <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          Email Confirmation Verified
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Turn on to manually verify a customer who missed their confirmation mail.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={editEmailVerified}
                        onChange={(e) => setEditEmailVerified(e.target.checked)}
                        className="w-4 h-4 accent-[#0A5C99]"
                      />
                    </label>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                      <label className="flex items-center justify-between cursor-pointer">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            Block Outbound Client Transfers
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Prevents this customer from sending transfers to other accounts, wires, or bills.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={editTransfersBlocked}
                          onChange={(e) => setEditTransfersBlocked(e.target.checked)}
                          className="w-4 h-4 accent-[#921B2D]"
                        />
                      </label>
                      {editTransfersBlocked && (
                        <input
                          type="text"
                          value={editTransferBlockReason}
                          onChange={(e) => setEditTransferBlockReason(e.target.value)}
                          placeholder="Reason shown to client (optional, e.g. Pending compliance check)"
                          className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#921B2D]"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Internal Support Notes (Admin Only)
                      </label>
                      <textarea
                        rows={3}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Record verification checks, support ticket notes, or issue context..."
                        className="w-full p-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={drawerSaving}
                      className="w-full h-11 rounded-xl bg-[#0A5C99] hover:bg-[#084D82] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {drawerSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Save Account Details</span>
                    </button>
                  </form>
                )}

                {/* TAB 3: FIX & SECURITY TOOLS */}
                {drawerTab === 'security' && (
                  <div className="space-y-6">
                    {/* Block / Unblock Client Outbound Transfers */}
                    <div className="space-y-3 pb-5 border-b border-slate-200">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                          <Ban className="w-4 h-4 text-[#921B2D]" />
                          <span>Client Transfer Controls</span>
                        </h3>
                        <span
                          className={`text-xs font-semibold ${
                            selectedUser.transfersBlocked ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {selectedUser.transfersBlocked
                            ? 'Transfers Currently Blocked'
                            : 'Transfers Allowed'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Block this client from initiating bank-to-bank transfers, internal moves, wires, or bill payments while keeping their account readable.
                      </p>
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={quickBlockReason}
                          onChange={(e) => setQuickBlockReason(e.target.value)}
                          placeholder="Optional message shown to client when blocked (e.g. Account verification required)"
                          className="w-full h-10 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                        />
                        <div className="flex flex-wrap items-center gap-2.5">
                          {selectedUser.transfersBlocked ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleTransferBlock(false)}
                                disabled={drawerSaving}
                                className="inline-flex items-center gap-2 px-4 h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                              >
                                <ShieldCheck className="w-4 h-4" />
                                <span>Unblock Client Transfers</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleTransferBlock(true)}
                                disabled={drawerSaving}
                                className="inline-flex items-center gap-2 px-3.5 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                              >
                                <span>Update Block Reason</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleTransferBlock(true)}
                              disabled={drawerSaving}
                              className="inline-flex items-center gap-2 px-4 h-10 rounded-lg bg-[#921B2D] hover:bg-[#7A1525] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Ban className="w-4 h-4" />
                              <span>Block Client Transfers</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Freeze / Unfreeze & Active Sessions */}
                    <div className="space-y-3 pb-5 border-b border-slate-200">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Access &amp; Session Controls
                      </h3>
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleQuickFreezeToggle}
                          disabled={drawerSaving}
                          className={`inline-flex items-center gap-2 px-4 h-10 rounded-lg text-xs font-semibold cursor-pointer ${
                            selectedUser.accountStatus === 'frozen'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-amber-600 hover:bg-amber-700 text-white'
                          }`}
                        >
                          <Snowflake className="w-4 h-4" />
                          <span>
                            {selectedUser.accountStatus === 'frozen'
                              ? 'Unfreeze Account'
                              : 'Freeze Account Immediately'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={handleRevokeSessions}
                          disabled={drawerSaving}
                          className="inline-flex items-center gap-2 px-4 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Sign Out All Devices ({selectedActiveSessions})</span>
                        </button>
                      </div>
                    </div>

                    {/* Reset Customer Password */}
                    <form
                      onSubmit={handleResetPassword}
                      className="space-y-3 pb-5 border-b border-slate-200"
                    >
                      <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-[#0A5C99]" />
                        <span>Reset Customer Password</span>
                      </h3>
                      <p className="text-xs text-slate-500">
                        Set a new password if the customer is locked out. This also signs out all existing sessions.
                      </p>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <input
                            type={showResetPass ? 'text' : 'password'}
                            value={resetNewPass}
                            onChange={(e) => setResetNewPass(e.target.value)}
                            placeholder="New password (8+ chars, letter & number)"
                            className="w-full h-10 pl-3.5 pr-10 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A5C99]"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetPass((v) => !v)}
                            aria-label={showResetPass ? 'Hide password' : 'Show password'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            {showResetPass ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        <button
                          type="submit"
                          disabled={drawerSaving}
                          className="px-4 h-10 rounded-lg bg-[#0A5C99] hover:bg-[#084D82] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          Reset Password
                        </button>
                      </div>
                    </form>

                    {/* Permanent Delete */}
                    <form onSubmit={handleDeleteUser} className="space-y-3">
                      <h3 className="text-sm font-semibold text-red-700 flex items-center gap-2">
                        <Trash2 className="w-4 h-4" />
                        <span>Delete Account Permanently</span>
                      </h3>
                      <p className="text-xs text-slate-600">
                        Type <strong className="font-mono text-slate-900">{selectedUser.username}</strong> below to permanently delete this customer account and its transactions.
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          placeholder={`Type ${selectedUser.username}`}
                          className="flex-1 h-10 px-3.5 rounded-lg border border-red-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-red-500"
                        />
                        <button
                          type="submit"
                          disabled={drawerSaving || deleteConfirmText.trim() !== selectedUser.username}
                          className="px-4 h-10 rounded-lg bg-[#921B2D] hover:bg-[#7A1525] disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          Delete Account
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* TAB 4: CUSTOMER TRANSACTIONS */}
                {drawerTab === 'transactions' && (
                  <div className="space-y-3">
                    {selectedUserTxs.length === 0 ? (
                      <div className="py-10 text-center text-sm text-slate-500 border border-slate-200 rounded-xl">
                        No database transactions recorded for this customer yet. Balance adjustments made in Admin will appear here immediately.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2.5 px-3.5">Date</th>
                              <th className="py-2.5 px-3.5">Description</th>
                              <th className="py-2.5 px-3.5">Account</th>
                              <th className="py-2.5 px-3.5 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {selectedUserTxs.map((tx) => (
                              <tr key={tx.id}>
                                <td className="py-2.5 px-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                                  {tx.date}
                                </td>
                                <td className="py-2.5 px-3.5">
                                  <div className="font-medium text-slate-900">{tx.merchant}</div>
                                  <div className="text-[11px] font-mono text-slate-400">
                                    {tx.category} · {tx.reference}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3.5 text-xs text-slate-600 capitalize">
                                  {tx.account_bucket}
                                </td>
                                <td
                                  className={`py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                    tx.type === 'credit' ? 'text-emerald-700' : 'text-slate-900'
                                  }`}
                                >
                                  {tx.type === 'credit' ? '+' : '-'}
                                  {formatUsd(tx.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE NEW CUSTOMER MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setCreateOpen(false)}
            className="fixed inset-0 bg-slate-900/50"
          />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Create Customer Account
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateCustomer} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCreateType('personal')}
                  className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                    createType === 'personal'
                      ? 'bg-[#0A5C99] text-white border-[#0A5C99]'
                      : 'border-slate-300 text-slate-700'
                  }`}
                >
                  Personal Account
                </button>
                <button
                  type="button"
                  onClick={() => setCreateType('business')}
                  className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                    createType === 'business'
                      ? 'bg-[#921B2D] text-white border-[#921B2D]'
                      : 'border-slate-300 text-slate-700'
                  }`}
                >
                  Business Account
                </button>
              </div>

              {createType === 'business' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Business Name
                  </label>
                  <input
                    type="text"
                    value={createBizName}
                    onChange={(e) => setCreateBizName(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={createFirst}
                    onChange={(e) => setCreateFirst(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Surname</label>
                  <input
                    type="text"
                    value={createSurname}
                    onChange={(e) => setCreateSurname(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SVNR</label>
                  <input
                    type="text"
                    value={createSvnr}
                    onChange={(e) => setCreateSvnr(e.target.value)}
                    placeholder="e.g. 1234 010190"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Temporary Password
                  </label>
                  <div className="relative">
                    <input
                      type={showCreatePass ? 'text' : 'password'}
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                      placeholder="8+ chars, letter & number"
                      className="w-full h-10 pl-3 pr-9 rounded-lg border border-slate-300 text-sm"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePass((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-slate-500 cursor-pointer"
                    >
                      {showCreatePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Opening Balance (USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={createBalance}
                    onChange={(e) => setCreateBalance(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createVerified}
                  onChange={(e) => setCreateVerified(e.target.checked)}
                  className="w-4 h-4 accent-[#0A5C99]"
                />
                <span>Mark email address as verified immediately</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 h-10 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSaving}
                  className="px-4 h-10 rounded-lg bg-[#0A5C99] hover:bg-[#084D82] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {createSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
