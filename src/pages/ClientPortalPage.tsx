import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  CreditCard,
  PiggyBank,
  ReceiptText,
  Settings,
  LogOut,
  Copy,
  Download,
  Search,
  Lock,
  Eye,
  EyeOff,
  Snowflake,
  Plus,
  RotateCcw,
  Globe,
  Sun,
  Moon,
  ArrowUpRight,
  ArrowDownLeft,
  Globe2,
  Send,
  Sparkles,
  Check,
  Repeat,
  Building2,
  User,
  MailCheck,
  ShieldCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  useBanking,
  CardFinish,
  BankAccount,
  ServerAuthUser,
  BankRecipientInfo,
} from '../context/BankingContext';
import { GlassCard } from '../components/GlassCard';
import { MetalCard3D } from '../components/MetalCard3D';
import { BlueOceanLogo } from '../components/BlueOceanLogo';
import { SubscriptionManager } from '../components/SubscriptionManager';
import { SUPPORTED_LOCALES } from '../i18n/translations';

type PortalTab = 'overview' | 'transfers' | 'cards' | 'subscriptions' | 'vaults' | 'ledger' | 'settings';

interface VirtualCardTier {
  finish: CardFinish;
  tierName: string;
  fee: number;
  tagline: string;
  network: string;
  perks: string[];
}

const VIRTUAL_CARD_TIERS: VirtualCardTier[] = [
  {
    finish: 'titanium',
    tierName: 'Standard Virtual Credit',
    fee: 15,
    tagline: 'Everyday online shopping & U.S. subscriptions',
    network: 'VIRTUAL VISA CREDIT',
    perks: [
      'Accepted on Netflix, Amazon Prime, ChatGPT, and 20+ U.S. subscriptions',
      'Instant Apple Pay, Google Pay & online USD checkout',
      'Freeze or adjust spending limits anytime in one tap',
    ],
  },
  {
    finish: 'oceanic',
    tierName: 'Oceanic Virtual Credit',
    fee: 49,
    tagline: 'Multi-currency travel & global online payments',
    network: 'VIRTUAL VISA CREDIT',
    perks: [
      'Spend online in 38+ currencies with clear exchange rates',
      'Higher daily limit for flights, hotels, and software tools',
      'Priority 24/7 customer support in 6 languages',
    ],
  },
  {
    finish: 'crimson',
    tierName: 'Crimson Virtual Credit',
    fee: 149,
    tagline: 'High-limit global & business online spending',
    network: 'VIRTUAL MASTERCARD CREDIT',
    perks: [
      'Up to $75,000 daily online spending limit with custom controls',
      'Dedicated virtual cards for ad spend, cloud hosting & travel',
      '24/7 direct support line and instant replacement if needed',
    ],
  },
];

export const ClientPortalPage: React.FC = () => {
  const { t, locale, setLocale, theme, setTheme, formatCurrency, formatDate, openModal, pushToast } = useApp();
  const {
    isAuthenticated,
    hasServerSession,
    profile,
    accounts,
    transactions,
    cards,
    vaults,
    alertsEnabled,
    signIn,
    enterPortal,
    registerAccount,
    loginWithCredentials,
    verifyEmailCode,
    resendVerificationEmail,
    refreshSessionProfile,
    signOut,
    lookupBankRecipient,
    executeTransfer,
    toggleCardSetting,
    updateCardLimit,
    issueVirtualCard,
    fundVault,
    createVault,
    toggleAlert,
    resetDemoData,
    exportTransactionsCsv,
  } = useBanking();

  // Auth mode & Sign-In form state
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Sign-Up form state (First Name, Surname, Email, SVNR, Password + Privacy Eye)
  const [signupAccountType, setSignupAccountType] = useState<'personal' | 'business'>('personal');
  const [signupBusinessName, setSignupBusinessName] = useState('');
  const [signupFirstName, setSignupFirstName] = useState('');
  const [signupSurname, setSignupSurname] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupSvnr, setSignupSvnr] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Post-Signup Assigned Username & Email Confirmation state
  const [signupSuccess, setSignupSuccess] = useState<{
    user: ServerAuthUser;
    emailDelivery?: 'sent' | 'smtp_not_configured' | 'smtp_error';
    verificationCodePreview?: string;
  } | null>(null);
  const [verificationCodeInput, setVerificationCodeInput] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [copiedUsername, setCopiedUsername] = useState(false);

  // Portal Navigation & Interactive State
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(5);

  // Transfer Form
  const [transferMode, setTransferMode] = useState<'bank_user' | 'internal' | 'wire' | 'bill'>('bank_user');
  const [fromAcc, setFromAcc] = useState(accounts[0]?.id ?? 'acc-checking');
  const [toAcc, setToAcc] = useState(accounts[1]?.id ?? 'acc-savings');
  const [recipientIdentifier, setRecipientIdentifier] = useState('');
  const [verifiedRecipient, setVerifiedRecipient] = useState<BankRecipientInfo | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [externalRecipient, setExternalRecipient] = useState('');
  const [transferAmount, setTransferAmount] = useState('250');
  const [transferMemo, setTransferMemo] = useState('');
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferFeedback, setTransferFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // Card Management & Virtual Card Purchase Studio
  const [selectedCardId, setSelectedCardId] = useState(cards[0]?.id ?? 'card-titanium');
  const [revealedCardIds, setRevealedCardIds] = useState<string[]>([]);
  const [cardsSubView, setCardsSubView] = useState<'manage' | 'buy'>('manage');
  const [buyFinish, setBuyFinish] = useState<CardFinish>('titanium');
  const [buyPayAccountId, setBuyPayAccountId] = useState(accounts[0]?.id ?? 'acc-checking');
  const [buyCustomLabel, setBuyCustomLabel] = useState('');
  const [buyDailyLimit, setBuyDailyLimit] = useState(5000);

  // Vault Creation
  const [newVaultName, setNewVaultName] = useState('');
  const [newVaultTarget, setNewVaultTarget] = useState('25000');

  // Subscription Manager selected card handoff
  const [subCardId, setSubCardId] = useState(cards[0]?.id ?? 'card-titanium');

  // Ledger Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'credit' | 'debit'>('all');

  const totalLiquidity = useMemo(
    () => accounts.reduce((sum, acc) => sum + acc.balance, 0),
    [accounts]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (accountFilter !== 'all' && tx.accountId !== accountFilter) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (
        q &&
        !tx.merchant.toLowerCase().includes(q) &&
        !tx.category.toLowerCase().includes(q) &&
        !tx.reference.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, searchQuery, accountFilter, typeFilter]);

  const activeCard = cards.find((c) => c.id === selectedCardId) ?? cards[0];

  const handleCopyRouting = (routing: string) => {
    navigator.clipboard?.writeText(routing).catch(() => {});
    pushToast(t.portal.routingCopied, 'info');
  };

  const handleCopyAccountReceivingDetails = (acc: BankAccount) => {
    const details = [
      `Account Name: ${acc.name}`,
      `Account Type: ${acc.accountCategory === 'business' ? 'Business Account' : 'Personal Account'}`,
      `Account Number: ${acc.accountNumberMasked}`,
      `Routing Number: ${acc.routingNumber}`,
      `IBAN: ${acc.iban ?? 'GB29 BLOC 2048 1900 4821 01'}`,
      `SWIFT / BIC: ${acc.swiftCode ?? 'BLOCGB2LXXX'}`,
    ].join('\n');
    navigator.clipboard?.writeText(details).catch(() => {});
    pushToast(`Copied receiving details for ${acc.name} — share to receive payments.`, 'success');
  };

  const handleVerifyRecipient = async () => {
    setLookupError(null);
    setVerifiedRecipient(null);
    if (recipientIdentifier.trim().length < 3) {
      setLookupError('Enter the recipient BlueOcean @username or email address.');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await lookupBankRecipient(recipientIdentifier);
      if (!res.ok || !res.recipient) {
        setLookupError(res.error || 'No BlueOcean account found.');
        return;
      }
      setVerifiedRecipient(res.recipient);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferFeedback(null);

    if (profile.transfersBlocked) {
      const msg =
        profile.transferBlockReason?.trim() ||
        'Outbound transfers are currently blocked on your account. Please contact BlueOcean Support.';
      setTransferFeedback({ type: 'error', text: msg });
      pushToast(msg, 'alert');
      return;
    }

    const num = Number(transferAmount);
    if (!Number.isFinite(num) || num <= 0) {
      pushToast('Enter a valid transfer amount greater than $0.', 'alert');
      return;
    }
    if (transferMode === 'bank_user' && recipientIdentifier.trim().length < 3) {
      setLookupError('Enter the recipient BlueOcean @username or email address.');
      return;
    }
    if (transferMode === 'internal' && fromAcc === toAcc) {
      pushToast('Select two different accounts for an internal transfer.', 'alert');
      return;
    }

    setTransferSubmitting(true);
    try {
      const res = await executeTransfer({
        fromAccountId: fromAcc,
        toAccountId: transferMode === 'internal' ? toAcc : undefined,
        recipientIdentifier:
          transferMode === 'bank_user'
            ? verifiedRecipient?.username || recipientIdentifier.trim()
            : undefined,
        externalRecipient:
          transferMode === 'wire' || transferMode === 'bill' ? externalRecipient : undefined,
        amount: num,
        memo: transferMemo,
        mode: transferMode,
      });
      if (!res.ok) {
        const errMsg = res.message || t.portal.insufficientFunds;
        setTransferFeedback({ type: 'error', text: errMsg });
        pushToast(errMsg, 'alert');
        return;
      }

      const successMsg =
        transferMode === 'bank_user' && res.recipientUsername
          ? `Transferred ${formatCurrency(num)} to ${res.recipientName || `@${res.recipientUsername}`} (@${res.recipientUsername}). Automatically debited from your balance${res.reference ? ` (Ref: ${res.reference})` : ''}.`
          : `${t.portal.transferSuccess}${res.reference ? ` (Ref: ${res.reference})` : ''}`;

      setTransferFeedback({ type: 'ok', text: successMsg });
      pushToast(successMsg, 'success');
      setTransferMemo('');
      setExternalRecipient('');
      if (transferMode === 'bank_user') {
        setRecipientIdentifier('');
        setVerifiedRecipient(null);
        setLookupError(null);
      }
    } finally {
      setTransferSubmitting(false);
    }
  };

  const handleFundVault = (vaultId: string) => {
    const res = fundVault(vaultId, 500);
    if (!res.ok) {
      pushToast(t.portal.insufficientFunds, 'alert');
      return;
    }
    pushToast(t.portal.vaultFunded, 'success');
  };

  const handleCreateVault = (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = Number(newVaultTarget);
    if (!newVaultName.trim() || !Number.isFinite(targetNum) || targetNum <= 0) return;
    createVault(newVaultName, targetNum);
    setNewVaultName('');
    pushToast(`Created savings vault "${newVaultName.trim()}"`, 'success');
  };

  const toggleRevealCard = (cardId: string) => {
    setRevealedCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  const selectedBuyTier =
    VIRTUAL_CARD_TIERS.find((tier) => tier.finish === buyFinish) ?? VIRTUAL_CARD_TIERS[0];

  const handleBuyVirtualCard = (e: React.FormEvent) => {
    e.preventDefault();
    const res = issueVirtualCard({
      finish: selectedBuyTier.finish,
      tierName: selectedBuyTier.tierName,
      customLabel: buyCustomLabel,
      fromAccountId: buyPayAccountId,
      fee: selectedBuyTier.fee,
      dailyLimit: buyDailyLimit,
    });
    if (!res.ok) {
      pushToast(t.portal.insufficientFunds, 'alert');
      return;
    }
    if (res.cardId) {
      setSelectedCardId(res.cardId);
      setRevealedCardIds((prev) => [...prev, res.cardId!]);
    }
    setBuyCustomLabel('');
    setCardsSubView('manage');
    pushToast(
      `Virtual card issued! Paid ${formatCurrency(selectedBuyTier.fee, 0)} and activated immediately.`,
      'success'
    );
  };

  // Password strength helper for Sign-Up
  const passwordStrength = useMemo(() => {
    let score = 0;
    if (signupPassword.length >= 8) score += 1;
    if (/[A-Za-z]/.test(signupPassword) && /[0-9]/.test(signupPassword)) score += 1;
    if (/[^A-Za-z0-9]/.test(signupPassword) || signupPassword.length >= 12) score += 1;
    return score; // 0..3
  }, [signupPassword]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!loginIdentifier.trim() || !loginPassword) {
      setAuthError('Enter your assigned username, email, or SVNR and password.');
      return;
    }
    setAuthLoading(true);
    const res = await loginWithCredentials(loginIdentifier.trim(), loginPassword);
    setAuthLoading(false);
    if (!res.ok) {
      setAuthError(res.error || 'Invalid login credentials.');
      return;
    }
    setLoginPassword('');
    pushToast('Welcome back to your BlueOcean Customer Portal.', 'success');
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (signupFirstName.trim().length < 2 || signupSurname.trim().length < 2) {
      setAuthError('Please enter your first name and surname (at least 2 characters each).');
      return;
    }
    if (signupAccountType === 'business' && signupBusinessName.trim().length < 2) {
      setAuthError('Please enter your business or company name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail.trim())) {
      setAuthError('Please enter a valid email address for your confirmation mail.');
      return;
    }
    const cleanSvnr = signupSvnr.replace(/[\s-]+/g, '').toUpperCase();
    if (!/^[A-Z0-9]{8,16}$/.test(cleanSvnr)) {
      setAuthError('Please enter a valid SVNR (8–16 digits or characters, e.g. 1234 010190).');
      return;
    }
    if (signupPassword.length < 8 || !/[A-Za-z]/.test(signupPassword) || !/[0-9]/.test(signupPassword)) {
      setAuthError('Password must be at least 8 characters and include both a letter and a number.');
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setAuthError('Passwords do not match. Please re-enter to confirm.');
      return;
    }

    setAuthLoading(true);
    const res = await registerAccount({
      firstName: signupFirstName.trim(),
      surname: signupSurname.trim(),
      email: signupEmail.trim().toLowerCase(),
      svnr: signupSvnr.trim(),
      password: signupPassword,
      accountType: signupAccountType,
      businessName: signupAccountType === 'business' ? signupBusinessName.trim() : undefined,
    });
    setAuthLoading(false);

    if (!res.ok || !res.user) {
      setAuthError(res.error || 'Could not create your account. Please check your details.');
      return;
    }

    setSignupPassword('');
    setSignupConfirmPassword('');
    setVerificationCodeInput('');
    setVerifyFeedback(null);
    setSignupSuccess({
      user: res.user,
      emailDelivery: res.emailDelivery,
      verificationCodePreview: res.verificationCodePreview,
    });
    pushToast(`Account created! Your assigned username is ${res.user.username}.`, 'success');
  };

  const handleVerifyCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyFeedback(null);
    if (!verificationCodeInput.trim()) {
      setVerifyFeedback({ type: 'error', text: 'Enter the 6-digit confirmation code.' });
      return;
    }
    setVerifyLoading(true);
    const res = await verifyEmailCode(verificationCodeInput.trim());
    setVerifyLoading(false);
    if (!res.ok) {
      setVerifyFeedback({ type: 'error', text: res.error || 'Invalid code.' });
      return;
    }
    setVerificationCodeInput('');
    setVerifyFeedback({ type: 'ok', text: 'Email address confirmed!' });
    if (signupSuccess) {
      setSignupSuccess({
        ...signupSuccess,
        user: { ...signupSuccess.user, emailVerified: true },
      });
    }
    pushToast('Your email address has been confirmed.', 'success');
  };

  const handleResendEmail = async () => {
    setVerifyFeedback(null);
    setResendLoading(true);
    const res = await resendVerificationEmail();
    setResendLoading(false);
    if (!res.ok) {
      setVerifyFeedback({ type: 'error', text: res.error || 'Could not resend email.' });
      return;
    }
    if (res.alreadyVerified) {
      setVerifyFeedback({ type: 'ok', text: 'Your email is already confirmed.' });
      return;
    }
    if (signupSuccess && res.verificationCodePreview) {
      setSignupSuccess({
        ...signupSuccess,
        emailDelivery: res.emailDelivery,
        verificationCodePreview: res.verificationCodePreview,
      });
    }
    setVerifyFeedback({
      type: 'ok',
      text:
        res.emailDelivery === 'sent'
          ? 'A fresh confirmation email has been sent to your inbox.'
          : res.verificationCodePreview
            ? `New code generated: ${res.verificationCodePreview} (configure SMTP on your server to send real emails).`
            : 'Confirmation email re-queued.',
    });
  };

  const handleCopyUsername = (uname: string) => {
    navigator.clipboard?.writeText(uname).catch(() => {});
    setCopiedUsername(true);
    pushToast(`Copied username "${uname}"`, 'info');
    window.setTimeout(() => setCopiedUsername(false), 2000);
  };

  // ARCHITECTURAL GLASS VAULT CUSTOMER PORTAL SIGN-IN & SIGN-UP
  if (!isAuthenticated) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          {/* Left Deep Oceanic Vault Identity Panel */}
          <GlassCard
            variant="oceanic"
            className="lg:col-span-5 p-7 sm:p-9 flex flex-col justify-between gap-8"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <BlueOceanLogo size={38} variant="light" />
                <div>
                  <div className="font-display font-bold text-lg tracking-tight text-white">
                    BlueOcean
                  </div>
                  <div className="text-[11px] font-mono text-[#8FD1FA]">
                    {t.nav.portal} · Protected Access
                  </div>
                </div>
              </div>

              <h1
                className="font-display text-2xl sm:text-3xl font-semibold text-white leading-tight pt-1"
                style={{ textWrap: 'balance' }}
              >
                {authMode === 'signup'
                  ? 'Open Your Personal or Business Account'
                  : t.portal.loginTitle}
              </h1>
              <p className="text-sm text-[#C3DAEE] leading-relaxed">
                {authMode === 'signup'
                  ? 'Register with your full legal name, email, and SVNR. We assign your unique banking username and send a confirmation email immediately.'
                  : t.portal.loginSubtitle}
              </p>
            </div>

            <div className="py-2">
              <MetalCard3D
                finish="titanium"
                title="BlueOcean Virtual Credit"
                holder={
                  signupFirstName || signupSurname
                    ? `${signupFirstName} ${signupSurname}`.trim().toUpperCase()
                    : profile.name.toUpperCase()
                }
                maskedNumber="4532  ••••  ••••  4821"
                network="VIRTUAL CREDIT"
                compact
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/14 text-xs text-[#CFE2F4]">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#7AC8F8] shrink-0 mt-0.5" />
                <span>SVNR verified signup &amp; auto-assigned banking username</span>
              </div>
              <div className="flex items-start gap-2">
                <MailCheck className="w-4 h-4 text-[#7AC8F8] shrink-0 mt-0.5" />
                <span>Instant confirmation email with verification link &amp; code</span>
              </div>
            </div>
          </GlassCard>

          {/* Right Frosted Glass Sign-In / Sign-Up Card */}
          <GlassCard className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center space-y-5">
            {signupSuccess ? (
              /* POST-SIGNUP ASSIGNED USERNAME & EMAIL CONFIRMATION SCREEN */
              <div className="space-y-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <MailCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      Account Registered
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[#0A1D37] dark:text-white mt-0.5">
                      Welcome, {signupSuccess.user.firstName} {signupSuccess.user.surname}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#4A607A] dark:text-[#A9BED6] mt-1">
                      Save your assigned username below. You can sign in anytime using your username, email, or SVNR.
                    </p>
                  </div>
                </div>

                {/* Assigned Username Box */}
                <div className="p-4 rounded-2xl bg-[#0A5C99]/8 dark:bg-[#0A5C99]/20 border border-[#0A5C99]/22 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#4A6482] dark:text-[#9EC4E6]">
                      Your Assigned Banking Username
                    </div>
                    <div className="font-mono text-xl font-bold text-[#0A5C99] dark:text-[#8CD2FA] truncate mt-0.5">
                      {signupSuccess.user.username}
                    </div>
                    <div className="text-[11px] font-mono text-[#5C6F87] dark:text-[#96AFCB] mt-0.5">
                      SVNR: {signupSuccess.user.svnrMasked} · {signupSuccess.user.accountType === 'business' ? 'Business Account' : 'Personal Account'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyUsername(signupSuccess.user.username)}
                    className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-[#071D38] border border-[#0A2342]/12 dark:border-white/15 text-xs font-semibold text-[#0A1D37] dark:text-white hover:bg-[#EDF4FB] dark:hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    {copiedUsername ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUsername ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {/* Confirmation Email Status & 6-Digit Code Entry */}
                {signupSuccess.user.emailVerified ? (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-3 text-sm text-emerald-800 dark:text-emerald-300">
                    <Check className="w-5 h-5 shrink-0" />
                    <span>
                      Email <strong>{signupSuccess.user.email}</strong> is confirmed and active.
                    </span>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-white/75 dark:bg-[#061830]/75 border border-[#0A2342]/12 dark:border-white/12 space-y-3.5">
                    <div className="text-xs sm:text-sm text-[#2A4462] dark:text-[#C5DAF0] leading-relaxed">
                      {signupSuccess.emailDelivery === 'sent' ? (
                        <>
                          We sent a confirmation email to{' '}
                          <strong className="text-[#0A1D37] dark:text-white">{signupSuccess.user.email}</strong>. Click the link in your email or enter the 6-digit code below.
                        </>
                      ) : signupSuccess.emailDelivery === 'smtp_not_configured' ? (
                        <>
                          Your account is saved in the database. SMTP email delivery is not configured in this environment yet—use this confirmation code to verify now (real emails send automatically once SMTP is set in your Ubuntu <code className="font-mono">.env</code>):
                          {signupSuccess.verificationCodePreview && (
                            <span className="ml-2 inline-block px-2.5 py-0.5 rounded-lg bg-[#921B2D]/12 text-[#921B2D] dark:text-[#F48797] font-mono font-bold tracking-widest">
                              {signupSuccess.verificationCodePreview}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          Your account was created, but the mail server could not deliver to{' '}
                          <strong>{signupSuccess.user.email}</strong>. Check your SMTP settings and click Resend.
                        </>
                      )}
                    </div>

                    <form onSubmit={handleVerifyCodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={verificationCodeInput}
                        onChange={(e) => setVerificationCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit code"
                        className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#071D38] border border-[#0A2342]/15 dark:border-white/15 font-mono text-sm tracking-[0.25em] text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                      />
                      <button
                        type="submit"
                        disabled={verifyLoading}
                        className="px-4 h-11 rounded-xl bg-[#0A5C99] hover:bg-[#0C6BB3] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {verifyLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Confirm Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResendEmail}
                        disabled={resendLoading}
                        className="px-3.5 h-11 rounded-xl bg-[#0A2342]/7 hover:bg-[#0A2342]/12 dark:bg-white/10 dark:hover:bg-white/16 text-[#0A1D37] dark:text-white text-xs font-medium whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${resendLoading ? 'animate-spin' : ''}`} />
                        <span>Resend</span>
                      </button>
                    </form>

                    {verifyFeedback && (
                      <div
                        className={`text-xs font-medium ${
                          verifyFeedback.type === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#921B2D] dark:text-[#F48797]'
                        }`}
                      >
                        {verifyFeedback.text}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSignupSuccess(null);
                      enterPortal();
                    }}
                    className="flex-1 h-12 rounded-xl bg-[#921B2D] hover:bg-[#A82236] text-white text-sm font-semibold transition-all shadow-[0_12px_28px_-8px_rgba(146,27,45,0.5)] cursor-pointer"
                  >
                    Enter Customer Portal →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginIdentifier(signupSuccess.user.username);
                      setSignupSuccess(null);
                      setAuthMode('login');
                    }}
                    className="px-5 h-12 rounded-xl bg-[#0A2342]/7 hover:bg-[#0A2342]/12 dark:bg-white/10 dark:hover:bg-white/15 text-[#0A1D37] dark:text-white text-xs sm:text-sm font-medium cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </div>
            ) : (
              /* SIGN IN / CREATE ACCOUNT SWITCHER & FORMS */
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono font-medium text-[#0A5C99] dark:text-[#78C7F6]">
                      {t.nav.portal}
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[#0A1D37] dark:text-white mt-0.5">
                      {authMode === 'login' ? t.portal.signInCta : 'Create Banking Account'}
                    </h2>
                  </div>

                  {/* Mode Switcher */}
                  <div className="inline-flex p-1 rounded-xl bg-[#0A2342]/7 dark:bg-white/10 border border-[#0A2342]/10 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setAuthError(null);
                      }}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        authMode === 'login'
                          ? 'bg-[#0A5C99] text-white shadow-sm'
                          : 'text-[#39516E] dark:text-[#BDD0E4]'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setAuthError(null);
                      }}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        authMode === 'signup'
                          ? 'bg-[#921B2D] text-white shadow-sm'
                          : 'text-[#39516E] dark:text-[#BDD0E4]'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-[#921B2D]/10 dark:bg-[#921B2D]/25 border border-[#921B2D]/25 text-xs sm:text-sm text-[#921B2D] dark:text-[#F89AA7] flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                {authMode === 'login' ? (
                  /* SIGN IN FORM */
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="bo-login-id"
                        className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5"
                      >
                        Assigned Username, Email, or SVNR
                      </label>
                      <input
                        id="bo-login-id"
                        type="text"
                        autoComplete="username"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="e.g. john.doe4821 or name@email.com or SVNR"
                        className="w-full h-12 px-4 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="bo-login-password"
                        className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5"
                      >
                        {t.portal.passwordLabel}
                      </label>
                      <div className="relative">
                        <input
                          id="bo-login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full h-12 pl-4 pr-12 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          title={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#5C6F87] dark:text-[#9AB4CF] hover:bg-[#0A2342]/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full h-12 rounded-xl bg-[#921B2D] hover:bg-[#A82236] disabled:opacity-60 active:scale-[0.99] text-white text-sm font-semibold transition-all shadow-[0_12px_28px_-8px_rgba(146,27,45,0.5)] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{t.portal.signInCta}</span>
                    </button>

                    <div className="text-center text-xs text-[#4A607A] dark:text-[#A9BED6]">
                      New to BlueOcean?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('signup');
                          setAuthError(null);
                        }}
                        className="font-semibold text-[#0A5C99] dark:text-[#78C7F6] hover:underline cursor-pointer"
                      >
                        Create your banking account →
                      </button>
                    </div>
                  </form>
                ) : (
                  /* SIGN UP FORM (First Name, Surname, Email, SVNR, Password + Privacy Eye) */
                  <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                    {/* Account Type Selector */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSignupAccountType('personal')}
                        className={`flex items-center justify-center gap-2 h-10 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          signupAccountType === 'personal'
                            ? 'bg-[#0A5C99] text-white border-[#0A5C99]'
                            : 'bg-white/70 dark:bg-white/6 text-[#39516E] dark:text-[#BDD0E4] border-[#0A2342]/12 dark:border-white/12'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Personal Account</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSignupAccountType('business')}
                        className={`flex items-center justify-center gap-2 h-10 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          signupAccountType === 'business'
                            ? 'bg-[#921B2D] text-white border-[#921B2D]'
                            : 'bg-white/70 dark:bg-white/6 text-[#39516E] dark:text-[#BDD0E4] border-[#0A2342]/12 dark:border-white/12'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Business Account</span>
                      </button>
                    </div>

                    {signupAccountType === 'business' && (
                      <div>
                        <label
                          htmlFor="bo-signup-biz"
                          className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1"
                        >
                          Business / Company Name
                        </label>
                        <input
                          id="bo-signup-biz"
                          type="text"
                          value={signupBusinessName}
                          onChange={(e) => setSignupBusinessName(e.target.value)}
                          placeholder="e.g. Horizon Logistics LLC"
                          className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                    )}

                    {/* First Name & Surname */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="bo-signup-first"
                          className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1"
                        >
                          First Name
                        </label>
                        <input
                          id="bo-signup-first"
                          type="text"
                          autoComplete="given-name"
                          value={signupFirstName}
                          onChange={(e) => setSignupFirstName(e.target.value)}
                          placeholder="First name"
                          className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="bo-signup-surname"
                          className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1"
                        >
                          Surname
                        </label>
                        <input
                          id="bo-signup-surname"
                          type="text"
                          autoComplete="family-name"
                          value={signupSurname}
                          onChange={(e) => setSignupSurname(e.target.value)}
                          placeholder="Surname / Last name"
                          className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                    </div>

                    {/* Email & SVNR */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="bo-signup-email"
                          className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1"
                        >
                          Email Address
                        </label>
                        <input
                          id="bo-signup-email"
                          type="email"
                          autoComplete="email"
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="bo-signup-svnr"
                          className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1"
                        >
                          SVNR (Social Insurance Number)
                        </label>
                        <input
                          id="bo-signup-svnr"
                          type="text"
                          value={signupSvnr}
                          onChange={(e) => setSignupSvnr(e.target.value)}
                          placeholder="e.g. 1234 010190"
                          className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 font-mono text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                          required
                        />
                      </div>
                    </div>

                    {/* Password & Confirm Password with Privacy Eye Toggles */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="bo-signup-password"
                          className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1"
                        >
                          Create Password
                        </label>
                        <div className="relative">
                          <input
                            id="bo-signup-password"
                            type={showSignupPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={signupPassword}
                            onChange={(e) => setSignupPassword(e.target.value)}
                            placeholder="8+ chars, letter & number"
                            className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowSignupPassword((v) => !v)}
                            aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                            title={showSignupPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#5C6F87] dark:text-[#9AB4CF] hover:bg-[#0A2342]/6 dark:hover:bg-white/10 cursor-pointer"
                          >
                            {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="bo-signup-confirm"
                          className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1"
                        >
                          Confirm Password
                        </label>
                        <div className="relative">
                          <input
                            id="bo-signup-confirm"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={signupConfirmPassword}
                            onChange={(e) => setSignupConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white/90 dark:bg-[#061830]/80 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((v) => !v)}
                            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#5C6F87] dark:text-[#9AB4CF] hover:bg-[#0A2342]/6 dark:hover:bg-white/10 cursor-pointer"
                          >
                            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Password Strength Indicator */}
                    {signupPassword.length > 0 && (
                      <div className="space-y-1">
                        <div className="grid grid-cols-3 gap-1.5 h-1.5">
                          <div
                            className={`rounded-full transition-colors ${
                              passwordStrength >= 1 ? 'bg-[#921B2D]' : 'bg-[#0A2342]/10 dark:bg-white/10'
                            }`}
                          />
                          <div
                            className={`rounded-full transition-colors ${
                              passwordStrength >= 2 ? 'bg-amber-500' : 'bg-[#0A2342]/10 dark:bg-white/10'
                            }`}
                          />
                          <div
                            className={`rounded-full transition-colors ${
                              passwordStrength >= 3 ? 'bg-emerald-500' : 'bg-[#0A2342]/10 dark:bg-white/10'
                            }`}
                          />
                        </div>
                        <div className="text-[11px] text-[#5C6F87] dark:text-[#96AFCB]">
                          {passwordStrength <= 1
                            ? 'Use at least 8 characters with letters and numbers'
                            : passwordStrength === 2
                              ? 'Good password strength'
                              : 'Strong password'}
                        </div>
                      </div>
                    )}

                    <div className="text-[11px] text-[#4A607A] dark:text-[#9BB4CE] bg-[#0A5C99]/6 dark:bg-white/6 rounded-xl px-3.5 py-2.5">
                      Your unique banking <strong>username</strong> is assigned automatically upon registration and sent to your email with a confirmation link &amp; 6-digit code.
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full h-12 rounded-xl bg-[#921B2D] hover:bg-[#A82236] disabled:opacity-60 active:scale-[0.99] text-white text-sm font-semibold transition-all shadow-[0_12px_28px_-8px_rgba(146,27,45,0.5)] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Create Account &amp; Assign Username</span>
                    </button>
                  </form>
                )}

                <div className="relative flex items-center justify-center">
                  <div className="h-px w-full bg-[#0A2342]/10 dark:bg-white/12" />
                </div>

                <button
                  type="button"
                  onClick={() => signIn()}
                  className="w-full h-11 rounded-xl bg-[#0A5C99]/10 hover:bg-[#0A5C99]/18 dark:bg-white/10 dark:hover:bg-white/16 border border-[#0A5C99]/18 dark:border-white/12 text-[#0A5C99] dark:text-[#8CD2FA] text-xs sm:text-sm font-medium transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{t.portal.demoQuickCta}</span>
                </button>

                <p className="text-[11px] text-center text-[#5C6F87] dark:text-[#90AAC7] flex items-center justify-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Protected with encrypted passwords &amp; database-backed sessions</span>
                </p>
              </>
            )}
          </GlassCard>
        </motion.div>
      </div>
    );
  }

  // AUTHENTICATED CUSTOMER PORTAL WORKSPACE
  const portalTabs: { id: PortalTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: t.portal.tabOverview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'transfers', label: t.portal.tabTransfers, icon: <ArrowLeftRight className="w-4 h-4" /> },
    { id: 'cards', label: t.portal.tabCards, icon: <CreditCard className="w-4 h-4" /> },
    { id: 'subscriptions', label: 'Subscription Manager', icon: <Repeat className="w-4 h-4" /> },
    { id: 'vaults', label: t.portal.tabVaults, icon: <PiggyBank className="w-4 h-4" /> },
    { id: 'ledger', label: t.portal.tabLedger, icon: <ReceiptText className="w-4 h-4" /> },
    { id: 'settings', label: t.portal.tabSettings, icon: <Settings className="w-4 h-4" /> },
  ];

  // Cashflow visualization data (6 months)
  const cashflowBars = [
    { month: 'Jun', inVal: 19400, outVal: 9200 },
    { month: 'Jul', inVal: 22100, outVal: 11400 },
    { month: 'Aug', inVal: 20800, outVal: 10100 },
    { month: 'Sep', inVal: 24600, outVal: 12300 },
    { month: 'Oct', inVal: 23200, outVal: 9800 },
    { month: 'Nov', inVal: 26850, outVal: 10940 },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Portal Sidebar (Desktop) & Horizontal Tab Strip (Mobile) */}
        <aside className="lg:col-span-3 space-y-4">
          <GlassCard className="p-5 space-y-5">
            <div>
              <div className="text-xs text-[#5C6F87] dark:text-[#96AFCB]">
                {t.portal.welcomeBack}
              </div>
              <div className="font-display text-lg font-semibold text-[#0A1D37] dark:text-white mt-0.5">
                {profile.name}
              </div>
              {profile.username && (
                <div className="mt-1 flex items-center gap-1.5 text-xs font-mono text-[#0A5C99] dark:text-[#78C7F6]">
                  <span>@{profile.username}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyUsername(profile.username!)}
                    title="Copy username"
                    className="p-1 rounded hover:bg-[#0A5C99]/10 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              )}
              <div className="text-xs text-[#4A6482] dark:text-[#96AFCB] mt-0.5">
                {profile.tier}
              </div>
              {profile.svnrMasked && (
                <div className="text-[11px] font-mono text-[#5C6F87] dark:text-[#8CA6C3] mt-1">
                  SVNR: {profile.svnrMasked}
                </div>
              )}
              {hasServerSession && (
                <div className="mt-2">
                  {profile.emailVerified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                      <span>Email Confirmed</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Email Confirmation Pending</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {portalTabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2.5 px-3.5 min-h-[42px] rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0A5C99] text-white shadow-sm'
                        : 'text-[#324966] dark:text-[#C4D5E8] hover:bg-[#0A2342]/6 dark:hover:bg-white/8'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="hidden lg:block pt-3 border-t border-[#0A2342]/10 dark:border-white/10">
              <button
                type="button"
                onClick={signOut}
                className="w-full flex items-center gap-2.5 px-3.5 h-10 rounded-xl text-xs font-medium text-[#921B2D] dark:text-[#F06D80] hover:bg-[#921B2D]/8 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.portal.signOut}</span>
              </button>
            </div>
          </GlassCard>
        </aside>

        {/* Portal Main Viewport */}
        <main className="lg:col-span-9 space-y-6">
          {/* Email Confirmation Banner for Unverified Registered Users */}
          {hasServerSession && !profile.emailVerified && (
            <GlassCard className="p-4 sm:p-5 border border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/35">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
                    <MailCheck className="w-4 h-4 shrink-0" />
                    <span>Confirm your email address ({profile.email})</span>
                  </div>
                  <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                    Enter the 6-digit code from your confirmation email, click the link we sent, or request a new email.
                  </p>
                  {verifyFeedback && (
                    <div
                      className={`text-xs font-medium pt-1 ${
                        verifyFeedback.type === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-[#921B2D] dark:text-[#F89AA7]'
                      }`}
                    >
                      {verifyFeedback.text}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleVerifyCodeSubmit}
                  className="flex flex-wrap items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={verificationCodeInput}
                    onChange={(e) =>
                      setVerificationCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="6-digit code"
                    className="w-32 h-9 px-3 rounded-lg bg-white dark:bg-[#071D38] border border-amber-500/35 font-mono text-xs tracking-widest text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                  />
                  <button
                    type="submit"
                    disabled={verifyLoading}
                    className="px-3.5 h-9 rounded-lg bg-[#0A5C99] hover:bg-[#0C6BB3] text-white text-xs font-semibold cursor-pointer"
                  >
                    {verifyLoading ? 'Checking...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={handleResendEmail}
                    disabled={resendLoading}
                    className="px-3 h-9 rounded-lg bg-white/80 dark:bg-white/10 border border-[#0A2342]/12 dark:border-white/15 text-[#0A1D37] dark:text-white text-xs font-medium cursor-pointer"
                  >
                    {resendLoading ? 'Sending...' : 'Resend'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      refreshSessionProfile();
                      pushToast('Checked email confirmation status.', 'info');
                    }}
                    title="Refresh status"
                    className="w-9 h-9 rounded-lg bg-white/80 dark:bg-white/10 border border-[#0A2342]/12 dark:border-white/15 text-[#0A1D37] dark:text-white flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </GlassCard>
          )}

          {/* Top Liquidity Banner */}
          <div className="rounded-2xl bg-gradient-to-r from-[#071D38] via-[#0B305C] to-[#0E4479] text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-white/14 shadow-xl">
            <div>
              <div className="text-xs text-[#9CC5E8]">
                {t.portal.totalLiquidity} · 38+ Currencies Ready
              </div>
              <div className="mt-1 font-mono tabular-nums text-3xl sm:text-4xl font-semibold">
                {formatCurrency(totalLiquidity)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {hasServerSession && (
                <button
                  type="button"
                  onClick={async () => {
                    await refreshSessionProfile();
                    pushToast('Synced latest balance and transactions from your account.', 'info');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Balance</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('transfers')}
                className="px-4 h-10 rounded-xl bg-[#921B2D] hover:bg-[#A82236] text-white text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                {t.portal.tabTransfers}
              </button>
              <button
                type="button"
                onClick={() => handleCopyRouting('BLOCGB2LXXX')}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white/12 hover:bg-white/20 text-white font-mono text-xs whitespace-nowrap transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>SWIFT BLOCGB2LXXX</span>
              </button>
            </div>
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Tactile Glass Quick Actions Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('transfers')}
                  className="glass-panel rounded-2xl p-4 text-left hover:bg-white/90 dark:hover:bg-white/12 transition-all flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#921B2D]/12 dark:bg-[#921B2D]/25 text-[#921B2D] dark:text-[#F06D80] flex items-center justify-center shrink-0">
                    <Send className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0A1D37] dark:text-white truncate">
                      {t.portal.tabTransfers}
                    </div>
                    <div className="text-[11px] text-[#5C6F87] dark:text-[#96AFCB] truncate">
                      ACH &amp; SWIFT
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('cards');
                    setCardsSubView('buy');
                  }}
                  className="glass-panel rounded-2xl p-4 text-left hover:bg-white/90 dark:hover:bg-white/12 transition-all flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#0A5C99]/12 dark:bg-[#0A5C99]/25 text-[#0A5C99] dark:text-[#78C7F6] flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0A1D37] dark:text-white truncate">
                      Buy Virtual Card
                    </div>
                    <div className="text-[11px] text-[#5C6F87] dark:text-[#96AFCB] truncate">
                      {cards.length} Active · Issue Now
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('vaults')}
                  className="glass-panel rounded-2xl p-4 text-left hover:bg-white/90 dark:hover:bg-white/12 transition-all flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#0A5C99]/12 dark:bg-[#0A5C99]/25 text-[#0A5C99] dark:text-[#78C7F6] flex items-center justify-center shrink-0">
                    <PiggyBank className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0A1D37] dark:text-white truncate">
                      {t.portal.tabVaults}
                    </div>
                    <div className="text-[11px] text-[#5C6F87] dark:text-[#96AFCB] truncate">
                      4.85% APY
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('subscriptions')}
                  className="glass-panel rounded-2xl p-4 text-left hover:bg-white/90 dark:hover:bg-white/12 transition-all flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#921B2D]/12 dark:bg-[#921B2D]/25 text-[#921B2D] dark:text-[#F06D80] flex items-center justify-center shrink-0">
                    <Repeat className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0A1D37] dark:text-white truncate">
                      Subscription Manager
                    </div>
                    <div className="text-[11px] text-[#5C6F87] dark:text-[#96AFCB] truncate">
                      20 U.S. Card Controls
                    </div>
                  </div>
                </button>
              </div>

              {/* Personal & Business Accounts Header + Grid */}
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#0A1D37] dark:text-white">
                      Personal &amp; Business Accounts
                    </h3>
                    <p className="text-xs text-[#5C6F87] dark:text-[#96AFCB]">
                      {accounts.filter((a) => (a.accountCategory ?? 'personal') === 'personal').length} Personal ·{' '}
                      {accounts.filter((a) => a.accountCategory === 'business').length} Business · Share IBAN or SWIFT to receive payments
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openModal({
                          mode: 'account',
                          defaultAccountType: 'personal',
                          defaultProduct: 'Personal Global Account + Virtual Credit Card',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#0A5C99]/10 hover:bg-[#0A5C99]/18 dark:bg-white/10 dark:hover:bg-white/16 text-[#0A5C99] dark:text-[#78C7F6] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Personal Account</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openModal({
                          mode: 'account',
                          defaultAccountType: 'business',
                          defaultProduct: 'Business Account — Receive Client Payments',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#921B2D] hover:bg-[#A82236] text-white text-xs font-semibold transition-colors shadow-sm cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Business Account</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {accounts.map((acc) => {
                    const isBusiness =
                      acc.accountCategory === 'business' ||
                      acc.type === 'Business' ||
                      acc.type === 'Treasury';
                    return (
                      <GlassCard key={acc.id} className="p-5 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                                isBusiness
                                  ? 'bg-[#921B2D]/12 dark:bg-[#921B2D]/28 text-[#921B2D] dark:text-[#F28293]'
                                  : 'bg-[#0A5C99]/10 dark:bg-[#0A5C99]/25 text-[#0A5C99] dark:text-[#78C7F6]'
                              }`}
                            >
                              {isBusiness ? (
                                <Building2 className="w-3 h-3" />
                              ) : (
                                <User className="w-3 h-3" />
                              )}
                              <span>{isBusiness ? 'Business' : 'Personal'}</span>
                            </span>
                            <span className="font-mono tabular-nums text-[#0A5C99] dark:text-[#78C7F6]">
                              {acc.apy.toFixed(2)}% APY
                            </span>
                          </div>
                          <h3 className="mt-2 font-display text-base font-semibold text-[#0A1D37] dark:text-white">
                            {acc.name}
                          </h3>
                          <div className="mt-0.5 text-[11px] font-mono text-[#5C6F87] dark:text-[#96AFCB]">
                            {acc.accountNumberMasked} · {acc.receivingCurrencies ?? 'USD · EUR · GBP'}
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="font-mono tabular-nums text-2xl font-semibold text-[#0A1D37] dark:text-white">
                            {formatCurrency(acc.balance)}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyAccountReceivingDetails(acc)}
                            className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#0A2342]/5 hover:bg-[#0A2342]/10 dark:bg-white/7 dark:hover:bg-white/12 text-[11px] font-medium text-[#2A4462] dark:text-[#C5DAF0] transition-colors cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{isBusiness ? 'Copy Client Payment Details' : 'Copy Receiving Details'}</span>
                          </button>
                        </div>
                      </GlassCard>
                    );
                  })}
                </div>
              </div>

              {/* Interactive 6-Month Cashflow Chart */}
              <GlassCard className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#0A1D37] dark:text-white">
                      6-Month Money In &amp; Out
                    </h3>
                    <p className="text-xs text-[#5C6F87] dark:text-[#96AFCB]">
                      Tap any month to see your deposits and spending
                    </p>
                  </div>
                  {cashflowBars[selectedMonthIdx] && (
                    <div className="flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-xl bg-[#0A2342]/6 dark:bg-white/8 text-xs font-mono tabular-nums">
                      <span className="font-semibold text-[#0A1D37] dark:text-white">
                        {cashflowBars[selectedMonthIdx].month}
                      </span>
                      <span className="text-[#0A5C99] dark:text-[#78C7F6]">
                        +{formatCurrency(cashflowBars[selectedMonthIdx].inVal, 0)}
                      </span>
                      <span className="text-[#921B2D] dark:text-[#F06D80]">
                        -{formatCurrency(cashflowBars[selectedMonthIdx].outVal, 0)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-6 gap-2 sm:gap-5 items-end h-44 pt-4">
                  {cashflowBars.map((b, idx) => {
                    const inH = Math.round((b.inVal / 28000) * 100);
                    const outH = Math.round((b.outVal / 28000) * 100);
                    const isSelected = idx === selectedMonthIdx;
                    return (
                      <button
                        key={b.month}
                        type="button"
                        onClick={() => setSelectedMonthIdx(idx)}
                        className={`flex flex-col items-center h-full justify-end gap-2 rounded-xl p-1.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#0A5C99]/10 dark:bg-white/10'
                            : 'hover:bg-[#0A2342]/4 dark:hover:bg-white/5'
                        }`}
                      >
                        <div className="w-full flex items-end justify-center gap-1.5 h-full">
                          <div
                            title={`Inflow: ${formatCurrency(b.inVal, 0)}`}
                            className={`w-3 sm:w-5 rounded-t-md transition-all duration-300 ${
                              isSelected
                                ? 'bg-[#0A5C99] dark:bg-[#78C7F6]'
                                : 'bg-[#0A5C99]/75 dark:bg-[#67C2F5]/75'
                            }`}
                            style={{ height: `${inH}%` }}
                          />
                          <div
                            title={`Outflow: ${formatCurrency(b.outVal, 0)}`}
                            className={`w-3 sm:w-5 rounded-t-md transition-all duration-300 ${
                              isSelected
                                ? 'bg-[#921B2D] dark:bg-[#EE5D72]'
                                : 'bg-[#921B2D]/70 dark:bg-[#DF5167]/70'
                            }`}
                            style={{ height: `${outH}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-xs ${
                            isSelected
                              ? 'font-semibold text-[#0A1D37] dark:text-white'
                              : 'text-[#5C6F87] dark:text-[#96AFCB]'
                          }`}
                        >
                          {b.month}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </GlassCard>

              {/* Recent Transactions Preview */}
              <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-lg font-semibold text-[#0A1D37] dark:text-white">
                    Recent Ledger Activity
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ledger')}
                    className="text-xs font-medium text-[#0A5C99] dark:text-[#78C7F6] hover:underline cursor-pointer"
                  >
                    {t.portal.tabLedger} →
                  </button>
                </div>
                <div className="divide-y divide-[#0A2342]/8 dark:divide-white/8">
                  {transactions.slice(0, 5).map((tx) => (
                    <div
                      key={tx.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            tx.type === 'credit'
                              ? 'bg-[#0A5C99]/10 text-[#0A5C99] dark:bg-[#6BC2F5]/15 dark:text-[#78C7F6]'
                              : 'bg-[#0A2342]/6 text-[#3C5370] dark:bg-white/8 dark:text-[#C5D6E8]'
                          }`}
                        >
                          {tx.type === 'credit' ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#0A1D37] dark:text-white truncate">
                            {tx.merchant}
                          </div>
                          <div className="text-xs text-[#5C6F87] dark:text-[#96AFCB]">
                            {tx.category} · {formatDate(tx.date)}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`font-mono tabular-nums text-sm font-semibold shrink-0 ${
                          tx.type === 'credit'
                            ? 'text-[#0A5C99] dark:text-[#78C7F6]'
                            : 'text-[#0A1D37] dark:text-white'
                        }`}
                      >
                        {tx.type === 'credit' ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </div>
          )}

          {/* TAB 2: TRANSFERS & BILL PAY */}
          {activeTab === 'transfers' && (
            <GlassCard className="p-6 sm:p-8 space-y-6">
              {profile.transfersBlocked && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-[#921B2D]/10 dark:bg-[#921B2D]/20 border border-[#921B2D]/35 text-[#921B2D] dark:text-[#FF8C9C] flex items-start gap-3"
                >
                  <Lock className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs sm:text-sm">
                    <div className="font-semibold">Outbound Transfers Are Currently Blocked</div>
                    <p className="opacity-90 leading-relaxed">
                      {profile.transferBlockReason?.trim() ||
                        'An administrator has restricted outbound transfers on your account. You can still view balances and receive funds. Contact BlueOcean Support if you need assistance.'}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#0A2342]/6 dark:bg-white/8 w-fit">
                {(
                  [
                    ['bank_user', 'To BlueOcean Account'],
                    ['internal', t.portal.internalTransfer],
                    ['wire', t.portal.externalWire],
                    ['bill', t.portal.billPay],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setTransferMode(mode);
                      setTransferFeedback(null);
                      setLookupError(null);
                    }}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      transferMode === mode
                        ? 'bg-[#0A5C99] text-white shadow-sm'
                        : 'text-[#3C5370] dark:text-[#BDD0E4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {transferFeedback && (
                <div
                  role={transferFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 max-w-xl ${
                    transferFeedback.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                      : 'bg-[#921B2D]/10 border-[#921B2D]/30 text-[#921B2D] dark:text-[#FF8C9C]'
                  }`}
                >
                  {transferFeedback.type === 'ok' ? (
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{transferFeedback.text}</span>
                </div>
              )}

              <form onSubmit={handleTransferSubmit} className="space-y-4 max-w-xl">
                <div>
                  <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5">
                    {t.portal.fromAccount}
                  </label>
                  <select
                    value={fromAcc}
                    onChange={(e) => setFromAcc(e.target.value)}
                    disabled={Boolean(profile.transfersBlocked) || transferSubmitting}
                    className="w-full h-11 px-3.5 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white disabled:opacity-60"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({formatCurrency(acc.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                {transferMode === 'bank_user' ? (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4]">
                      Recipient BlueOcean Account (@username or email)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={recipientIdentifier}
                        onChange={(e) => {
                          setRecipientIdentifier(e.target.value);
                          setVerifiedRecipient(null);
                          setLookupError(null);
                        }}
                        placeholder="e.g. john.doe4821 or recipient@email.com"
                        disabled={Boolean(profile.transfersBlocked) || transferSubmitting}
                        required
                        className="flex-1 h-11 px-3.5 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={handleVerifyRecipient}
                        disabled={
                          lookupLoading ||
                          Boolean(profile.transfersBlocked) ||
                          recipientIdentifier.trim().length < 3
                        }
                        className="px-4 h-11 rounded-xl border border-[#0A5C99]/30 bg-[#0A5C99]/10 hover:bg-[#0A5C99]/18 dark:bg-[#0A5C99]/25 dark:hover:bg-[#0A5C99]/35 text-[#0A5C99] dark:text-[#78C7F6] text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {lookupLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Search className="w-3.5 h-3.5" />
                        )}
                        <span>Verify</span>
                      </button>
                    </div>

                    {verifiedRecipient && (
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0A1D37] dark:text-white truncate">
                              {verifiedRecipient.displayName}
                            </div>
                            <div className="font-mono text-emerald-700 dark:text-emerald-300">
                              @{verifiedRecipient.username} ·{' '}
                              {verifiedRecipient.accountType === 'business'
                                ? 'Business Account'
                                : 'Personal Account'}
                            </div>
                          </div>
                        </div>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                          Verified
                        </span>
                      </div>
                    )}

                    {lookupError && (
                      <div className="text-xs text-[#921B2D] dark:text-[#FF8C9C] flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{lookupError}</span>
                      </div>
                    )}

                    {!hasServerSession && (
                      <div className="text-xs text-amber-700 dark:text-amber-300">
                        Note: You are in Quick Demo Preview. Sign in with a registered BlueOcean account to transfer live to another customer in the bank database.
                      </div>
                    )}
                  </div>
                ) : transferMode === 'internal' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5">
                      {t.portal.toDestination}
                    </label>
                    <select
                      value={toAcc}
                      onChange={(e) => setToAcc(e.target.value)}
                      disabled={Boolean(profile.transfersBlocked) || transferSubmitting}
                      className="w-full h-11 px-3.5 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white disabled:opacity-60"
                    >
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.accountNumberMasked})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5">
                      {t.portal.toDestination}
                    </label>
                    <input
                      type="text"
                      value={externalRecipient}
                      onChange={(e) => setExternalRecipient(e.target.value)}
                      placeholder={
                        transferMode === 'wire'
                          ? 'Beneficiary Name / Routing & Account'
                          : 'Biller Name (e.g. Con Edison, IRS, Amex)'
                      }
                      disabled={Boolean(profile.transfersBlocked) || transferSubmitting}
                      required
                      className="w-full h-11 px-3.5 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white disabled:opacity-60"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5">
                      {t.portal.amount}
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      disabled={Boolean(profile.transfersBlocked) || transferSubmitting}
                      required
                      className="w-full h-11 px-3.5 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 font-mono tabular-nums text-sm text-[#0A1D37] dark:text-white disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5">
                      {t.portal.memo}
                    </label>
                    <input
                      type="text"
                      value={transferMemo}
                      onChange={(e) => setTransferMemo(e.target.value)}
                      placeholder={
                        transferMode === 'bank_user'
                          ? 'Invoice #402 / Family Support'
                          : 'Q4 Liquidity Rebalance'
                      }
                      disabled={Boolean(profile.transfersBlocked) || transferSubmitting}
                      className="w-full h-11 px-3.5 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white disabled:opacity-60"
                    />
                  </div>
                </div>

                {transferMode === 'bank_user' && (
                  <p className="text-xs text-[#5C6F87] dark:text-[#96AFCB]">
                    Funds are automatically debited from your selected account and credited immediately to the recipient&apos;s BlueOcean balance.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={Boolean(profile.transfersBlocked) || transferSubmitting}
                  className="px-6 h-12 rounded-xl bg-[#921B2D] hover:bg-[#A82236] disabled:opacity-50 text-white text-sm font-medium transition-colors shadow-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {transferSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {profile.transfersBlocked
                      ? 'Transfers Blocked'
                      : transferMode === 'bank_user'
                        ? 'Send Instant Transfer'
                        : t.portal.submitTransfer}
                  </span>
                </button>
              </form>
            </GlassCard>
          )}

          {/* TAB 3: MY CARDS & BUY VIRTUAL CARD STUDIO */}
          {activeTab === 'cards' && activeCard && (
            <div className="space-y-6">
              {/* Sub-mode Switcher: Manage Active Cards vs Buy & Pay for a Virtual Card */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-white/75 dark:bg-white/8 border border-[#0A2342]/12 dark:border-white/12">
                  <button
                    type="button"
                    onClick={() => setCardsSubView('manage')}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      cardsSubView === 'manage'
                        ? 'bg-[#0A5C99] text-white shadow-sm'
                        : 'text-[#39516E] dark:text-[#BDD0E4] hover:text-[#0A1D37] dark:hover:text-white'
                    }`}
                  >
                    My Active Cards ({cards.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardsSubView('buy')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      cardsSubView === 'buy'
                        ? 'bg-[#921B2D] text-white shadow-sm'
                        : 'text-[#921B2D] dark:text-[#F06D80] hover:bg-[#921B2D]/8 dark:hover:bg-[#921B2D]/20'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Buy Virtual Card</span>
                  </button>
                </div>

                {cardsSubView === 'manage' && (
                  <button
                    type="button"
                    onClick={() => setCardsSubView('buy')}
                    className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#921B2D] hover:bg-[#A82236] text-white text-xs sm:text-sm font-medium shadow-md transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Order New Virtual Card</span>
                  </button>
                )}
              </div>

              {cardsSubView === 'manage' ? (
                <GlassCard className="p-6 sm:p-8 space-y-8">
                  <div className="flex flex-wrap gap-2">
                    {cards.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setSelectedCardId(card.id)}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                          card.id === activeCard.id
                            ? 'bg-[#0A5C99] text-white'
                            : 'bg-[#0A2342]/6 dark:bg-white/8 text-[#29415E] dark:text-[#C5D6E8]'
                        }`}
                      >
                        {card.name} · {card.last4}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-6 space-y-4">
                      <MetalCard3D
                        finish={activeCard.finish}
                        title={activeCard.name}
                        holder={activeCard.holder}
                        maskedNumber={
                          revealedCardIds.includes(activeCard.id)
                            ? activeCard.fullNumber
                            : `${activeCard.fullNumber.slice(0, 4)}  ••••  ••••  ${activeCard.last4}`
                        }
                        expiry={activeCard.expiry}
                        network={activeCard.network.toUpperCase()}
                        frozen={activeCard.frozen}
                      />
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleRevealCard(activeCard.id)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A2342]/6 dark:bg-white/8 text-xs font-medium text-[#0A1D37] dark:text-white cursor-pointer"
                        >
                          {revealedCardIds.includes(activeCard.id) ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>
                                {t.portal.hideNumber} (CVV: {activeCard.cvv})
                              </span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>{t.portal.revealNumber}</span>
                            </>
                          )}
                        </button>
                        {activeCard.isVirtual && (
                          <span className="inline-flex items-center px-3 py-2 rounded-xl bg-[#0A5C99]/10 dark:bg-[#0A5C99]/25 text-xs font-medium text-[#0A5C99] dark:text-[#78C7F6]">
                            Instant Virtual Card
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-6 space-y-5">
                      <div className="flex items-center justify-between pb-3 border-b border-[#0A2342]/10 dark:border-white/10">
                        <div>
                          <div className="text-xs text-[#5C6F87] dark:text-[#96AFCB]">Card Status</div>
                          <div
                            className={`text-sm font-semibold mt-0.5 ${
                              activeCard.frozen
                                ? 'text-[#921B2D] dark:text-[#F06D80]'
                                : 'text-[#0A5C99] dark:text-[#78C7F6]'
                            }`}
                          >
                            {activeCard.frozen ? t.portal.cardFrozen : t.portal.cardActive}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCardSetting(activeCard.id, 'frozen')}
                          className={`inline-flex items-center gap-2 px-4 h-10 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                            activeCard.frozen
                              ? 'bg-[#0A5C99] text-white'
                              : 'bg-[#921B2D] text-white'
                          }`}
                        >
                          <Snowflake className="w-3.5 h-3.5" />
                          <span>{t.portal.freezeCard}</span>
                        </button>
                      </div>

                      {/* Toggles */}
                      <div className="space-y-3">
                        <label className="flex items-center justify-between text-sm cursor-pointer">
                          <span className="text-[#0A1D37] dark:text-white font-medium">
                            {t.portal.contactless}
                          </span>
                          <input
                            type="checkbox"
                            checked={activeCard.contactless}
                            onChange={() => toggleCardSetting(activeCard.id, 'contactless')}
                            className="w-4 h-4 accent-[#0A5C99]"
                          />
                        </label>

                        <label className="flex items-center justify-between text-sm cursor-pointer">
                          <span className="text-[#0A1D37] dark:text-white font-medium">
                            {t.portal.international}
                          </span>
                          <input
                            type="checkbox"
                            checked={activeCard.international}
                            onChange={() => toggleCardSetting(activeCard.id, 'international')}
                            className="w-4 h-4 accent-[#0A5C99]"
                          />
                        </label>
                      </div>

                      {/* Daily Spend Limit Slider */}
                      <div className="pt-2 space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-[#3C5370] dark:text-[#BDD0E4] font-medium">
                            {t.portal.dailyLimit}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#0A1D37] dark:text-white">
                            {formatCurrency(activeCard.dailyLimit, 0)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1000}
                          max={75000}
                          step={1000}
                          value={activeCard.dailyLimit}
                          onChange={(e) => updateCardLimit(activeCard.id, Number(e.target.value))}
                          className="w-full bo-slider"
                        />
                      </div>

                      <div className="pt-3 border-t border-[#0A2342]/10 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => {
                            setSubCardId(activeCard.id);
                            setActiveTab('subscriptions');
                          }}
                          className="w-full h-10 px-4 rounded-xl bg-[#0A5C99]/10 hover:bg-[#0A5C99]/18 dark:bg-white/10 dark:hover:bg-white/16 text-[#0A5C99] dark:text-[#78C7F6] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Repeat className="w-3.5 h-3.5" />
                          <span>Manage 20 U.S. Subscription Authorizations for this card →</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </GlassCard>
              ) : (
                /* BUY & PAY FOR A VIRTUAL CARD STUDIO (Inside Customer Portal) */
                <GlassCard className="p-6 sm:p-8 space-y-8">
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#921B2D] dark:text-[#F06D80]">
                      Instant Virtual Credit Cards · Accepted Worldwide
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A1D37] dark:text-white">
                      Buy &amp; activate a virtual credit card right from your balance.
                    </h2>
                    <p className="text-sm text-[#4A607A] dark:text-[#A9BED6] max-w-2xl">
                      Pick a virtual credit card below, pay the one-time issuance fee directly from your BlueOcean account, and get your working card number and CVV immediately for online shopping and U.S. subscriptions.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left: Live 3D Preview & Tier Selector */}
                    <div className="lg:col-span-6 space-y-6">
                      <div className="rounded-2xl bg-gradient-to-br from-[#071D38] via-[#0B2D56] to-[#081E3B] p-6 sm:p-7 border border-white/14 shadow-xl space-y-6">
                        <MetalCard3D
                          finish={selectedBuyTier.finish}
                          title={
                            buyCustomLabel.trim()
                              ? `${buyCustomLabel.trim()} · Virtual`
                              : selectedBuyTier.tierName
                          }
                          holder={profile.name.toUpperCase()}
                          maskedNumber={
                            selectedBuyTier.finish === 'crimson'
                              ? '5412  ••••  ••••  NEW'
                              : '4532  ••••  ••••  NEW'
                          }
                          expiry="11/30"
                          network={selectedBuyTier.network}
                        />

                        <div className="space-y-2.5">
                          <div className="text-xs font-medium text-[#9AC9ED]">
                            Choose Your Virtual Card
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {VIRTUAL_CARD_TIERS.map((tier) => {
                              const active = buyFinish === tier.finish;
                              return (
                                <button
                                  key={tier.finish}
                                  type="button"
                                  onClick={() => setBuyFinish(tier.finish)}
                                  className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                                    active
                                      ? 'bg-white text-[#081A33] border-white shadow-md'
                                      : 'bg-white/8 text-white border-white/14 hover:bg-white/14'
                                  }`}
                                >
                                  <div className="text-xs font-semibold leading-snug">
                                    {tier.tierName}
                                  </div>
                                  <div
                                    className={`mt-1 font-mono tabular-nums text-xs font-semibold ${
                                      active ? 'text-[#921B2D]' : 'text-[#8FD1FA]'
                                    }`}
                                  >
                                    {formatCurrency(tier.fee, 0)} once
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5 px-1">
                        <div className="text-xs font-semibold text-[#0A1D37] dark:text-white">
                          Included with {selectedBuyTier.tierName}
                        </div>
                        <ul className="space-y-2">
                          {selectedBuyTier.perks.map((perk) => (
                            <li
                              key={perk}
                              className="flex items-start gap-2.5 text-xs sm:text-sm text-[#3D536E] dark:text-[#BDD0E4]"
                            >
                              <Check className="w-4 h-4 text-[#0A5C99] dark:text-[#78C7F6] shrink-0 mt-0.5" />
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Right: Checkout & Instant Payment Form */}
                    <form
                      onSubmit={handleBuyVirtualCard}
                      className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white/70 dark:bg-[#061830]/70 border border-[#0A2342]/12 dark:border-white/14 space-y-5"
                    >
                      <div>
                        <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5">
                          Pay From Account
                        </label>
                        <select
                          value={buyPayAccountId}
                          onChange={(e) => setBuyPayAccountId(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#081E3B] border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                        >
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} — {formatCurrency(acc.balance)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#3C5370] dark:text-[#BDD0E4] mb-1.5">
                          Card Nickname (Optional)
                        </label>
                        <input
                          type="text"
                          value={buyCustomLabel}
                          onChange={(e) => setBuyCustomLabel(e.target.value)}
                          placeholder="e.g. Online Shopping, Europe Trip, Subscriptions"
                          maxLength={28}
                          className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-[#081E3B] border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white focus:outline-none focus:border-[#0A5C99]"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between text-xs sm:text-sm">
                          <span className="font-medium text-[#3C5370] dark:text-[#BDD0E4]">
                            Starting Daily Limit
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#0A1D37] dark:text-white">
                            {formatCurrency(buyDailyLimit, 0)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={500}
                          max={25000}
                          step={500}
                          value={buyDailyLimit}
                          onChange={(e) => setBuyDailyLimit(Number(e.target.value))}
                          className="w-full bo-slider"
                        />
                      </div>

                      {/* Transparent Payment Summary */}
                      <div className="p-4 rounded-xl bg-[#0A5C99]/7 dark:bg-[#0A5C99]/20 border border-[#0A5C99]/18 space-y-2 text-xs sm:text-sm">
                        <div className="flex justify-between">
                          <span className="text-[#4A607A] dark:text-[#B4CCE4]">Selected Card</span>
                          <span className="font-medium text-[#0A1D37] dark:text-white">
                            {selectedBuyTier.tierName}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#4A607A] dark:text-[#B4CCE4]">Activation</span>
                          <span className="font-medium text-[#0A5C99] dark:text-[#78C7F6]">
                            Instant virtual number &amp; CVV
                          </span>
                        </div>
                        <div className="h-px bg-[#0A2342]/10 dark:bg-white/10 my-1" />
                        <div className="flex justify-between items-baseline">
                          <span className="font-medium text-[#0A1D37] dark:text-white">
                            One-Time Issuance Fee
                          </span>
                          <span className="font-mono tabular-nums text-lg font-semibold text-[#921B2D] dark:text-[#F06D80]">
                            {formatCurrency(selectedBuyTier.fee, 2)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full h-12 rounded-xl bg-[#921B2D] hover:bg-[#A82236] active:scale-[0.99] text-white text-sm font-semibold shadow-lg transition-all cursor-pointer"
                      >
                        Pay {formatCurrency(selectedBuyTier.fee, 0)} &amp; Issue Virtual Card
                      </button>

                      <p className="text-[11px] text-[#5C6F87] dark:text-[#96AFCB] text-center">
                        The fee is deducted from your chosen account and logged immediately in your Activity history.
                      </p>
                    </form>
                  </div>
                </GlassCard>
              )}
            </div>
          )}

          {/* TAB 3B: SUBSCRIPTION MANAGER — 20 U.S. SUBSCRIPTIONS & VIRTUAL CARD AUTHORIZATIONS */}
          {activeTab === 'subscriptions' && (
            <SubscriptionManager
              initialCardId={subCardId}
              onBuyVirtualCard={() => {
                setActiveTab('cards');
                setCardsSubView('buy');
              }}
            />
          )}

          {/* TAB 4: SAVINGS VAULTS */}
          {activeTab === 'vaults' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {vaults.map((vault) => {
                  const pct = Math.min(100, Math.round((vault.saved / Math.max(vault.target, 1)) * 100));
                  return (
                    <GlassCard key={vault.id} className="p-6 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-semibold text-[#0A1D37] dark:text-white">
                            {vault.name}
                          </h3>
                          <span className="font-mono text-xs text-[#0A5C99] dark:text-[#78C7F6]">
                            {vault.apy.toFixed(2)}% APY
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-semibold text-[#0A1D37] dark:text-white">
                          {pct}%
                        </span>
                      </div>

                      <div className="h-2.5 rounded-full bg-[#0A2342]/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0A5C99] to-[#2995D9] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#5C6F87] dark:text-[#96AFCB]">
                        <span>{formatCurrency(vault.saved, 0)}</span>
                        <span>/ {formatCurrency(vault.target, 0)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleFundVault(vault.id)}
                        className="w-full h-10 rounded-xl bg-[#0A5C99]/10 hover:bg-[#0A5C99]/18 dark:bg-white/10 dark:hover:bg-white/16 text-[#0A5C99] dark:text-[#78C7F6] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {t.portal.fundVault}
                      </button>
                    </GlassCard>
                  );
                })}
              </div>

              <GlassCard className="p-6">
                <h3 className="font-display text-base font-semibold text-[#0A1D37] dark:text-white mb-4 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#921B2D]" />
                  <span>{t.portal.createVault}</span>
                </h3>
                <form
                  onSubmit={handleCreateVault}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs text-[#5C6F87] dark:text-[#96AFCB] mb-1">
                      {t.portal.vaultName}
                    </label>
                    <input
                      type="text"
                      value={newVaultName}
                      onChange={(e) => setNewVaultName(e.target.value)}
                      placeholder="European Travel Reserve"
                      required
                      className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5C6F87] dark:text-[#96AFCB] mb-1">
                      {t.portal.targetAmount}
                    </label>
                    <input
                      type="number"
                      min="100"
                      value={newVaultTarget}
                      onChange={(e) => setNewVaultTarget(e.target.value)}
                      required
                      className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 font-mono tabular-nums text-sm text-[#0A1D37] dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-[#921B2D] hover:bg-[#A82236] text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    {t.portal.createVault}
                  </button>
                </form>
              </GlassCard>
            </div>
          )}

          {/* TAB 5: TRANSACTION LEDGER & CSV EXPORT */}
          {activeTab === 'ledger' && (
            <GlassCard className="p-6 space-y-5">
              <div className="flex flex-col md:flex-row gap-3 justify-between">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#5C6F87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.portal.searchPlaceholder}
                    className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-sm text-[#0A1D37] dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                    className="h-10 px-3 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-xs font-medium text-[#0A1D37] dark:text-white"
                  >
                    <option value="all">{t.portal.allAccounts}</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as 'all' | 'credit' | 'debit')}
                    className="h-10 px-3 rounded-xl bg-white/85 dark:bg-[#061830]/75 border border-[#0A2342]/14 dark:border-white/15 text-xs font-medium text-[#0A1D37] dark:text-white"
                  >
                    <option value="all">{t.portal.allTypes}</option>
                    <option value="credit">{t.portal.credits}</option>
                    <option value="debit">{t.portal.debits}</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => exportTransactionsCsv(filteredTransactions)}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#0A5C99] hover:bg-[#0C6BB0] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.portal.exportCsv}</span>
                  </button>
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm text-[#5C6F87] dark:text-[#96AFCB]">
                    {t.portal.emptyLedger}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setAccountFilter('all');
                      setTypeFilter('all');
                    }}
                    className="px-4 h-9 rounded-xl bg-[#0A5C99]/10 text-[#0A5C99] dark:text-[#78C7F6] text-xs font-medium cursor-pointer"
                  >
                    {t.portal.resetFilters}
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-[#0A2342]/10 dark:border-white/10 text-xs font-medium text-[#5C6F87] dark:text-[#96AFCB]">
                        <th className="py-3 pr-4">Date</th>
                        <th className="py-3 px-4">Description</th>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 pl-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0A2342]/8 dark:divide-white/8 text-sm">
                      {filteredTransactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="hover:bg-[#0A5C99]/4 dark:hover:bg-white/4 transition-colors"
                        >
                          <td className="py-3.5 pr-4 font-mono tabular-nums text-xs text-[#5C6F87] dark:text-[#96AFCB] whitespace-nowrap">
                            {formatDate(tx.date)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[#0A1D37] dark:text-white">
                              {tx.merchant}
                            </div>
                            <div className="text-xs text-[#5C6F87] dark:text-[#96AFCB]">
                              {tx.category}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-[#5C6F87] dark:text-[#96AFCB]">
                            {tx.reference}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#435A75] dark:text-[#B4C8DE]">
                            {tx.status}
                          </td>
                          <td
                            className={`py-3.5 pl-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                              tx.type === 'credit'
                                ? 'text-[#0A5C99] dark:text-[#78C7F6]'
                                : 'text-[#0A1D37] dark:text-white'
                            }`}
                          >
                            {tx.type === 'credit' ? '+' : '-'}
                            {formatCurrency(tx.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </GlassCard>
          )}

          {/* TAB 6: SETTINGS, LANGUAGE, THEME & DEMO RESET */}
          {activeTab === 'settings' && (
            <GlassCard className="p-6 sm:p-8 space-y-6">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#0A1D37] dark:text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#0A5C99] dark:text-[#78C7F6]" />
                  <span>{t.nav.languageLabel}</span>
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUPPORTED_LOCALES.map((loc) => (
                    <button
                      key={loc.code}
                      type="button"
                      onClick={() => setLocale(loc.code)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        locale === loc.code
                          ? 'bg-[#0A5C99] text-white'
                          : 'bg-[#0A2342]/6 dark:bg-white/8 text-[#29415E] dark:text-[#C5D6E8]'
                      }`}
                    >
                      {loc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-px bg-[#0A2342]/10 dark:bg-white/10" />

              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="font-display text-base font-semibold text-[#0A1D37] dark:text-white">
                  {t.nav.themeLabel}
                </span>
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0A2342]/6 dark:bg-white/8">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                      theme === 'light'
                        ? 'bg-white text-[#0A1D37] shadow-sm'
                        : 'text-[#5C6F87] dark:text-[#B4C6DA]'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>{t.nav.daylight}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-[#0B2D56] text-white shadow-sm'
                        : 'text-[#5C6F87] dark:text-[#B4C6DA]'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>{t.nav.deepOcean}</span>
                  </button>
                </div>
              </div>

              <div className="h-px bg-[#0A2342]/10 dark:bg-white/10" />

              <div className="space-y-3">
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span className="text-[#0A1D37] dark:text-white">
                    Alert on outbound wires exceeding $5,000
                  </span>
                  <input
                    type="checkbox"
                    checked={alertsEnabled.largeTransfers}
                    onChange={() => toggleAlert('largeTransfers')}
                    className="w-4 h-4 accent-[#0A5C99]"
                  />
                </label>
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span className="text-[#0A1D37] dark:text-white">
                    Instant international card authorization notifications
                  </span>
                  <input
                    type="checkbox"
                    checked={alertsEnabled.cardInternational}
                    onChange={() => toggleAlert('cardInternational')}
                    className="w-4 h-4 accent-[#0A5C99]"
                  />
                </label>
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span className="text-[#0A1D37] dark:text-white">
                    Automated monthly PDF &amp; CSV statement delivery
                  </span>
                  <input
                    type="checkbox"
                    checked={alertsEnabled.monthlyStatement}
                    onChange={() => toggleAlert('monthlyStatement')}
                    className="w-4 h-4 accent-[#0A5C99]"
                  />
                </label>
              </div>

              <div className="h-px bg-[#0A2342]/10 dark:bg-white/10" />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    resetDemoData();
                    pushToast('Demo balances, cards, and ledger reset to initial state.', 'info');
                  }}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#0A2342]/8 dark:bg-white/10 text-xs font-medium text-[#0A1D37] dark:text-white hover:bg-[#0A2342]/14 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.portal.resetDemo}</span>
                </button>

                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#921B2D]/12 text-xs font-medium text-[#921B2D] dark:text-[#F06D80] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.portal.signOut}</span>
                </button>
              </div>
            </GlassCard>
          )}
        </main>
      </div>
    </div>
  );
};
