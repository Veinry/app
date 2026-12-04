import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  KeyRound,
  Lock,
  Mail,
  MonitorSmartphone,
  QrCode,
  Save,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  ApiTokenInfo,
  TwoFactorSetupResponse,
  UserSessionInfo,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  FieldError,
  fieldInvalidClass,
  validateEmailField,
  validatePasswordField,
  validateRequiredLength,
  validateUsernameField,
} from '../components/FormFieldError';
import { SelectInput } from '../components/CustomInputs';
import { StatusBadge } from '../components/StatusBadge';
import { Link, useRouter } from '../router/Router';

export type SettingsSection = 'profile' | 'security' | 'sessions' | 'tokens';

const ACCOUNT_NAV: Array<{
  id: SettingsSection;
  label: string;
  to: string;
  icon: typeof User;
}> = [
  { id: 'profile', label: 'Profile', to: '/settings/profile', icon: User },
  { id: 'security', label: 'Security', to: '/settings/security', icon: ShieldCheck },
  { id: 'sessions', label: 'Sessions', to: '/settings/sessions', icon: MonitorSmartphone },
];

const DEVELOPER_NAV: Array<{
  id: SettingsSection;
  label: string;
  to: string;
  icon: typeof KeyRound;
}> = [{ id: 'tokens', label: 'Tokens', to: '/settings/tokens', icon: KeyRound }];

function ProfileSettingsPanel() {
  const { user, updateProfile, uploadAvatar, removeAvatar } = useAuth();
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setBio(user.bio);
    }
  }, [user]);

  if (!user) return null;

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const initials = user.username.slice(0, 2).toUpperCase();
  const nextUsernameChangeAt = user.next_username_change_at
    ? new Date(user.next_username_change_at)
    : null;
  const isUsernameLocked = Boolean(
    nextUsernameChangeAt && nextUsernameChangeAt.getTime() > Date.now(),
  );
  const remainingDays = nextUsernameChangeAt
    ? Math.max(1, Math.ceil((nextUsernameChangeAt.getTime() - Date.now()) / 86_400_000))
    : 0;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavedMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (!isUsernameLocked) {
      const uErr = validateUsernameField(username);
      if (uErr) nextErrors.username = uErr;
    }
    if (bio.trim().length > 500) {
      nextErrors.bio = 'Bio cannot exceed 500 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      await updateProfile({
        username: isUsernameLocked ? undefined : username.trim(),
        bio: bio.trim(),
      });
      setSavedMessage('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingAvatar(true);
    setSavedMessage(null);
    setError(null);
    try {
      await uploadAvatar(file);
      setSavedMessage('Avatar updated and converted to WebP.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    setSavedMessage(null);
    setError(null);
    try {
      await removeAvatar();
      setSavedMessage('Avatar removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
        <div>
          <h1 className="text-2xl font-black text-main">Profile Settings</h1>
          <p className="mt-1 text-base text-muted">
            Customize your public avatar, username, and bio.
          </p>
        </div>
        <Link
          to={`/user/${user.username}`}
          className="mc-btn px-3.5 py-2 text-sm font-bold text-accent"
        >
          View Public Profile ↗
        </Link>
      </div>

      {savedMessage && (
        <div
          role="status"
          className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
        >
          {savedMessage}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      {/* Avatar Section */}
      <div className="space-y-2">
        <div className="block font-mono text-base font-bold text-muted">Profile Avatar</div>
        <div className="mc-panel-muted flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.username}
                className="mc-slot h-20 w-20 shrink-0 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-20 w-20 shrink-0 items-center justify-center font-mono text-2xl font-black text-accent">
                {initials}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Upload avatar image"
              onChange={(e) => void handleAvatarSelected(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold disabled:opacity-60"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>{uploadingAvatar ? 'Uploading...' : 'Upload Image'}</span>
            </button>
            {user.avatar_url && (
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => void handleRemoveAvatar()}
                className="mc-btn-danger cursor-pointer px-3.5 py-2 text-sm font-bold disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>Remove Image</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Username & Bio Form */}
      <form noValidate onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <div>
          <label
            className="block font-mono text-base font-bold text-muted"
            htmlFor="settings-username"
          >
            Username
          </label>
          <input
            id="settings-username"
            type="text"
            disabled={isUsernameLocked}
            aria-invalid={Boolean(fieldErrors.username)}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              clearFieldError('username');
            }}
            className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base disabled:cursor-not-allowed disabled:opacity-60 ${fieldInvalidClass(Boolean(fieldErrors.username))}`}
          />
          <FieldError message={fieldErrors.username} />
          <p className="mt-1.5 text-sm text-muted">
            {isUsernameLocked && nextUsernameChangeAt
              ? `Username can only be changed once every 90 days. Next change available on ${nextUsernameChangeAt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })} (in ${remainingDays} day${remainingDays === 1 ? '' : 's'}).`
              : 'You can change your username once every 90 days.'}
          </p>
        </div>

        <div>
          <label
            className="block font-mono text-base font-bold text-muted"
            htmlFor="settings-bio"
          >
            Bio
          </label>
          <textarea
            id="settings-bio"
            rows={4}
            aria-invalid={Boolean(fieldErrors.bio)}
            value={bio}
            onChange={(e) => {
              setBio(e.target.value);
              clearFieldError('bio');
            }}
            placeholder="Tell Bedrock players about your shaders, resource packs, or add-ons..."
            className={`mc-input mt-1 w-full px-3 py-2 text-base placeholder:text-muted/60 ${fieldInvalidClass(Boolean(fieldErrors.bio))}`}
          />
          <FieldError message={fieldErrors.bio} />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="mc-btn-accent cursor-pointer px-5 py-2.5 text-base font-bold disabled:opacity-60"
          >
            <Save className="h-4 w-4 shrink-0" />
            <span>{saving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function SecuritySettingsPanel() {
  const {
    user,
    changeEmail,
    changePassword,
    setupTwoFactor,
    enableTwoFactor,
    disableTwoFactor,
    exportAccountData,
    deleteAccount,
  } = useAuth();
  const { navigate } = useRouter();

  // Change Email state
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState(user?.email ?? '');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  // Change Password state
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Two-Factor Auth state
  const [twoFactorSetup, setTwoFactorSetup] = useState<TwoFactorSetupResponse | null>(null);
  const [twoFactorClosing, setTwoFactorClosing] = useState(false);
  const [twoFactorEnableCode, setTwoFactorEnableCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedRecoveryCodes, setCopiedRecoveryCodes] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [busyTwoFactor, setBusyTwoFactor] = useState(false);
  const modalCloseTimerRef = useRef<number | null>(null);

  // Data Export state
  const [exportingData, setExportingData] = useState(false);

  // Delete Account state
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteUsername, setDeleteUsername] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteTotpCode, setDeleteTotpCode] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user?.email) {
      setNewEmail(user.email);
    }
  }, [user?.email]);

  const closeTwoFactorModal = () => {
    if (!twoFactorSetup || twoFactorClosing) return;
    setTwoFactorClosing(true);
    if (typeof window !== 'undefined') {
      modalCloseTimerRef.current = window.setTimeout(() => {
        setTwoFactorSetup(null);
        setTwoFactorClosing(false);
        modalCloseTimerRef.current = null;
      }, 150);
    } else {
      setTwoFactorSetup(null);
      setTwoFactorClosing(false);
    }
  };

  useEffect(() => {
    return () => {
      if (modalCloseTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(modalCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!twoFactorSetup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTwoFactorModal();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twoFactorSetup, twoFactorClosing]);

  if (!user) return null;

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleChangeEmail = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    const emailErr = validateEmailField(newEmail);
    if (emailErr) nextErrors.newEmail = emailErr;
    if (user.has_password && !emailCurrentPassword) {
      nextErrors.emailCurrentPassword = 'Current password is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingEmail(true);
    try {
      await changeEmail({
        email: newEmail.trim(),
        current_password: user.has_password ? emailCurrentPassword : null,
      });
      setEmailCurrentPassword('');
      setMessage('Email address updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update email');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (user.has_password && !currentPassword) {
      nextErrors.currentPassword = 'Current password is required.';
    }
    const newPwErr = validatePasswordField(newPassword, 'New password', 8);
    if (newPwErr) nextErrors.newPassword = newPwErr;
    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your new password.';
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = 'New password and confirmation do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingPassword(true);
    try {
      await changePassword({
        current_password: user.has_password ? currentPassword : null,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleStartTwoFactorSetup = async () => {
    setMessage(null);
    setError(null);
    setFieldErrors({});
    setBusyTwoFactor(true);
    try {
      const setup = await setupTwoFactor();
      if (modalCloseTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(modalCloseTimerRef.current);
        modalCloseTimerRef.current = null;
      }
      setTwoFactorClosing(false);
      setTwoFactorSetup(setup);
      setRecoveryCodes(null);
      setTwoFactorEnableCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize 2FA setup');
    } finally {
      setBusyTwoFactor(false);
    }
  };

  const handleEnableTwoFactor = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const trimmedCode = twoFactorEnableCode.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setFieldErrors({ twoFactorEnableCode: 'Enter a valid 6-digit verification code.' });
      return;
    }

    setFieldErrors({});
    setBusyTwoFactor(true);
    try {
      const res = await enableTwoFactor(trimmedCode);
      setTwoFactorSetup(null);
      setTwoFactorEnableCode('');
      setRecoveryCodes(res.recovery_codes);
      setCopiedRecoveryCodes(false);
      setMessage('Two-factor authentication enabled. Save your recovery codes now.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enable 2FA');
    } finally {
      setBusyTwoFactor(false);
    }
  };

  const handleCopyRecoveryCodes = async () => {
    if (!recoveryCodes) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      }
      setCopiedRecoveryCodes(true);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => setCopiedRecoveryCodes(false), 2000);
      }
    } catch {
      // Fallback: field is already select-all
    }
  };

  const handleDisableTwoFactor = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    if (!disablePassword) {
      setFieldErrors({ disablePassword: 'Current password is required to disable 2FA.' });
      return;
    }

    setFieldErrors({});
    setBusyTwoFactor(true);
    try {
      await disableTwoFactor({
        current_password: disablePassword,
      });
      setDisablePassword('');
      setRecoveryCodes(null);
      setMessage('Two-factor authentication disabled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disable 2FA');
    } finally {
      setBusyTwoFactor(false);
    }
  };

  const handleExportData = async () => {
    setMessage(null);
    setError(null);
    setExportingData(true);
    try {
      const exported = await exportAccountData();
      if (typeof document !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const blob = new Blob([JSON.stringify(exported, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `veinry-account-export-${user.username}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      }
      setMessage('Account data exported.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export account data');
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (!deleteUsername.trim()) {
      nextErrors.deleteUsername = 'Please enter your username to confirm.';
    } else if (deleteUsername.trim() !== user.username) {
      nextErrors.deleteUsername = 'Username does not match your account username.';
    }
    if (user.has_password && !deletePassword) {
      nextErrors.deletePassword = 'Current password is required.';
    }
    if (user.totp_enabled && !deleteTotpCode.trim()) {
      nextErrors.deleteTotpCode = 'Two-factor verification or recovery code is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setDeletingAccount(true);
    try {
      await deleteAccount({
        confirm_username: deleteUsername.trim(),
        current_password: user.has_password ? deletePassword : null,
        totp_code: user.totp_enabled ? deleteTotpCode.trim() : null,
      });
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete account');
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b-2 border-border pb-4">
        <h1 className="text-2xl font-black text-main">Security</h1>
        <p className="mt-1 text-base text-muted">
          Manage your email, password, two-factor authentication, account data, and deletion.
        </p>
      </div>

      {message && (
        <div
          role="status"
          className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
        >
          {message}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      {/* 1. Change Email (Collapsible, closed by default with smooth animation) */}
      <div className="mc-panel-muted p-5">
        <button
          type="button"
          aria-expanded={emailOpen}
          onClick={() => setEmailOpen((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
        >
          <span className="flex items-center gap-2.5">
            <Mail className="h-5 w-5 text-accent shrink-0" />
            <span className="text-lg font-extrabold text-main">Change Email</span>
          </span>
          <ChevronDown
            className={`h-5 w-5 text-muted transition-transform duration-200 ease-out ${
              emailOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          aria-hidden={!emailOpen}
          className={`grid transition-all duration-200 ease-out ${
            emailOpen ? 'mt-4 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <form noValidate onSubmit={(e) => void handleChangeEmail(e)}>
              <fieldset disabled={!emailOpen} className="space-y-4 border-t-2 border-border pt-4">
                <div>
                  <label className="block font-mono text-base font-bold text-muted" htmlFor="sec-new-email">
                    New Email Address
                  </label>
                  <input
                    id="sec-new-email"
                    type="email"
                    aria-invalid={Boolean(fieldErrors.newEmail)}
                    value={newEmail}
                    onChange={(e) => {
                      setNewEmail(e.target.value);
                      clearFieldError('newEmail');
                    }}
                    placeholder="you@example.com"
                    className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.newEmail))}`}
                  />
                  <FieldError message={fieldErrors.newEmail} />
                </div>

                {user.has_password && (
                  <div>
                    <label
                      className="block font-mono text-base font-bold text-muted"
                      htmlFor="sec-email-pw"
                    >
                      Current Password
                    </label>
                    <input
                      id="sec-email-pw"
                      type="password"
                      aria-invalid={Boolean(fieldErrors.emailCurrentPassword)}
                      value={emailCurrentPassword}
                      onChange={(e) => {
                        setEmailCurrentPassword(e.target.value);
                        clearFieldError('emailCurrentPassword');
                      }}
                      className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.emailCurrentPassword))}`}
                    />
                    <FieldError message={fieldErrors.emailCurrentPassword} />
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingEmail}
                    className="mc-btn cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                  >
                    <Mail className="h-4 w-4 shrink-0" />
                    <span>{savingEmail ? 'Updating...' : 'Update Email'}</span>
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        </div>
      </div>

      {/* 2. Change / Set Password (Collapsible, closed by default with smooth animation) */}
      <div className="mc-panel-muted p-5">
        <button
          type="button"
          aria-expanded={passwordOpen}
          onClick={() => setPasswordOpen((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
        >
          <span className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-accent shrink-0" />
            <span className="text-lg font-extrabold text-main">
              {user.has_password ? 'Change Password' : 'Set Account Password'}
            </span>
          </span>
          <ChevronDown
            className={`h-5 w-5 text-muted transition-transform duration-200 ease-out ${
              passwordOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          aria-hidden={!passwordOpen}
          className={`grid transition-all duration-200 ease-out ${
            passwordOpen ? 'mt-4 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <form noValidate onSubmit={(e) => void handleChangePassword(e)}>
              <fieldset disabled={!passwordOpen} className="space-y-4 border-t-2 border-border pt-4">
                {user.has_password && (
                  <div>
                    <label
                      className="block font-mono text-base font-bold text-muted"
                      htmlFor="sec-current-pw"
                    >
                      Current Password
                    </label>
                    <input
                      id="sec-current-pw"
                      type="password"
                      aria-invalid={Boolean(fieldErrors.currentPassword)}
                      value={currentPassword}
                      onChange={(e) => {
                        setCurrentPassword(e.target.value);
                        clearFieldError('currentPassword');
                      }}
                      className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.currentPassword))}`}
                    />
                    <FieldError message={fieldErrors.currentPassword} />
                  </div>
                )}

                <div>
                  <label
                    className="block font-mono text-base font-bold text-muted"
                    htmlFor="sec-new-pw"
                  >
                    New Password
                  </label>
                  <input
                    id="sec-new-pw"
                    type="password"
                    aria-invalid={Boolean(fieldErrors.newPassword)}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      clearFieldError('newPassword');
                    }}
                    placeholder="Minimum 8 characters"
                    className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.newPassword))}`}
                  />
                  <FieldError message={fieldErrors.newPassword} />
                </div>

                <div>
                  <label
                    className="block font-mono text-base font-bold text-muted"
                    htmlFor="sec-confirm-pw"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="sec-confirm-pw"
                    type="password"
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.confirmPassword))}`}
                  />
                  <FieldError message={fieldErrors.confirmPassword} />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                  >
                    <Save className="h-4 w-4 shrink-0" />
                    <span>
                      {savingPassword
                        ? 'Updating...'
                        : user.has_password
                          ? 'Update Password'
                          : 'Set Password'}
                    </span>
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        </div>
      </div>

      {/* 3. Two-Factor Authentication */}
      <div className="mc-panel-muted space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-accent" />
            <h2 className="text-lg font-extrabold text-main">Two-Factor Authentication</h2>
          </div>
          <StatusBadge
            status={user.totp_enabled ? 'ok' : 'degraded'}
            label={user.totp_enabled ? 'Enabled' : 'Disabled'}
          />
        </div>
        <p className="text-base text-muted">
          Protect your account with a TOTP authenticator app and single-use recovery codes.
        </p>

        {recoveryCodes && (
          <div
            role="status"
            className="border-2 border-status-ok/45 bg-status-ok/10 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-base font-bold text-status-ok">
                Recovery Codes — save these safely; each code can only be used once:
              </div>
              <button
                type="button"
                onClick={() => void handleCopyRecoveryCodes()}
                className="mc-btn cursor-pointer px-3 py-1.5 text-sm font-bold"
              >
                {copiedRecoveryCodes ? (
                  <>
                    <Check className="h-4 w-4 text-status-ok shrink-0" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" />
                    <span>Copy Codes</span>
                  </>
                )}
              </button>
            </div>
            <textarea
              readOnly
              aria-label="Recovery codes"
              rows={4}
              value={recoveryCodes.join('\n')}
              onClick={(e) => e.currentTarget.select()}
              className="mc-input w-full resize-none px-3 py-2 font-mono text-base text-main select-all"
            />
          </div>
        )}

        {!user.totp_enabled ? (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busyTwoFactor}
              onClick={() => void handleStartTwoFactorSetup()}
              className="mc-btn cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
            >
              <QrCode className="h-4 w-4 shrink-0" />
              <span>{busyTwoFactor ? 'Preparing...' : 'Enable Two-Factor Auth'}</span>
            </button>
          </div>
        ) : user.has_password ? (
          <form
            noValidate
            onSubmit={(e) => void handleDisableTwoFactor(e)}
            className="mc-slot space-y-3 p-4"
          >
            <div className="text-base font-bold text-status-err">Disable Two-Factor Auth</div>
            <div>
              <label
                className="block font-mono text-sm font-bold text-muted"
                htmlFor="sec-disable-2fa-pw"
              >
                Current Password
              </label>
              <input
                id="sec-disable-2fa-pw"
                type="password"
                aria-invalid={Boolean(fieldErrors.disablePassword)}
                value={disablePassword}
                onChange={(e) => {
                  setDisablePassword(e.target.value);
                  clearFieldError('disablePassword');
                }}
                placeholder="Enter your password to disable 2FA"
                className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.disablePassword))}`}
              />
              <FieldError message={fieldErrors.disablePassword} />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyTwoFactor}
                className="mc-btn-danger cursor-pointer px-4 py-2 text-sm font-bold disabled:opacity-60"
              >
                <ShieldOff className="h-4 w-4 shrink-0" />
                <span>Disable Two-Factor</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="mc-slot p-4 text-base text-muted">
            Set an account password above before disabling two-factor authentication.
          </div>
        )}
      </div>

      {/* 4. Connected OAuth Providers */}
      <div className="mc-panel-muted p-5">
        <h2 className="text-lg font-extrabold text-main">Connected OAuth Providers</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {user.linked_providers.length > 0 ? (
            user.linked_providers.map((prov) => (
              <span
                key={prov}
                className="mc-slot px-3 py-1 font-mono text-sm font-bold text-logo-secondary uppercase"
              >
                {prov}
              </span>
            ))
          ) : (
            <span className="text-base text-muted">No OAuth providers linked yet.</span>
          )}
        </div>
      </div>

      {/* 5. Data Export */}
      <div className="mc-panel-muted flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-main">Data Export</h2>
          <p className="mt-1 text-base text-muted">
            Download a JSON archive of your account profile, linked OAuth providers, active
            sessions, and token metadata.
          </p>
        </div>
        <button
          type="button"
          disabled={exportingData}
          onClick={() => void handleExportData()}
          className="mc-btn shrink-0 cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>{exportingData ? 'Exporting...' : 'Export Data'}</span>
        </button>
      </div>

      {/* 6. Delete Account (Danger Zone) */}
      <div className="border-2 border-status-err/50 bg-status-err/5 p-5 space-y-4">
        <div className="flex items-center gap-2.5 text-status-err">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <h2 className="text-lg font-extrabold">Delete Account</h2>
        </div>
        <p className="text-base text-muted">
          Permanently remove your Veinry account, active sessions, OAuth links, and developer
          tokens. This action cannot be undone.
        </p>

        {!confirmDeleteOpen ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>Delete Account</span>
            </button>
          </div>
        ) : (
          <form noValidate onSubmit={(e) => void handleDeleteAccount(e)} className="space-y-4 pt-2">
            <div>
              <label
                className="block font-mono text-base font-bold text-muted"
                htmlFor="sec-delete-username"
              >
                Type <span className="text-main">{user.username}</span> to confirm
              </label>
              <input
                id="sec-delete-username"
                type="text"
                aria-invalid={Boolean(fieldErrors.deleteUsername)}
                value={deleteUsername}
                onChange={(e) => {
                  setDeleteUsername(e.target.value);
                  clearFieldError('deleteUsername');
                }}
                placeholder={user.username}
                className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.deleteUsername))}`}
              />
              <FieldError message={fieldErrors.deleteUsername} />
            </div>

            {user.has_password && (
              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="sec-delete-pw"
                >
                  Current Password
                </label>
                <input
                  id="sec-delete-pw"
                  type="password"
                  aria-invalid={Boolean(fieldErrors.deletePassword)}
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    clearFieldError('deletePassword');
                  }}
                  className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.deletePassword))}`}
                />
                <FieldError message={fieldErrors.deletePassword} />
              </div>
            )}

            {user.totp_enabled && (
              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="sec-delete-2fa"
                >
                  Two-Factor Code
                </label>
                <input
                  id="sec-delete-2fa"
                  type="text"
                  aria-invalid={Boolean(fieldErrors.deleteTotpCode)}
                  value={deleteTotpCode}
                  onChange={(e) => {
                    setDeleteTotpCode(e.target.value);
                    clearFieldError('deleteTotpCode');
                  }}
                  placeholder="123456 or recovery code"
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.deleteTotpCode))}`}
                />
                <FieldError message={fieldErrors.deleteTotpCode} />
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setDeleteUsername('');
                  setDeletePassword('');
                  setDeleteTotpCode('');
                }}
                className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deletingAccount}
                className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>
                  {deletingAccount ? 'Deleting...' : 'Confirm Delete Account'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2FA Setup Modal (Animated, vertical flex-col QR + secret) */}
      {twoFactorSetup && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs ${
            twoFactorClosing ? 'mc-modal-backdrop-out' : 'mc-modal-backdrop-in'
          }`}
          onClick={closeTwoFactorModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="2fa-setup-modal-title"
            onClick={(e) => e.stopPropagation()}
            className={`mc-panel w-full max-w-md p-6 space-y-5 ${
              twoFactorClosing ? 'mc-modal-panel-out' : 'mc-modal-panel-in'
            }`}
          >
            <div className="flex items-start justify-between gap-4 border-b-2 border-border pb-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-accent shrink-0" />
                <h2 id="2fa-setup-modal-title" className="text-xl font-black text-main">
                  Enable Two-Factor Authentication
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={closeTwoFactorModal}
                className="cursor-pointer rounded-xs border-2 border-transparent p-1 text-muted hover:border-border hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
              >
                {error}
              </div>
            )}

            <form noValidate onSubmit={(e) => void handleEnableTwoFactor(e)} className="space-y-4">
              <div className="flex flex-col items-center gap-3 text-center">
                <img
                  src={`data:image/svg+xml;utf8,${encodeURIComponent(twoFactorSetup.qr_svg)}`}
                  alt="Two-factor authentication QR code"
                  className="mc-slot h-44 w-44 shrink-0 p-2"
                />
                <div className="w-full space-y-1.5">
                  <div className="flex items-center justify-center gap-2 text-base font-bold text-main">
                    <QrCode className="h-4 w-4 text-accent shrink-0" />
                    <span>Scan QR code or enter secret</span>
                  </div>
                  <code className="mc-slot block w-full break-all px-3 py-2 font-mono text-sm text-accent select-all">
                    {twoFactorSetup.secret}
                  </code>
                </div>
              </div>

              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="sec-2fa-enable-code"
                >
                  6-Digit Verification Code
                </label>
                <input
                  id="sec-2fa-enable-code"
                  type="text"
                  autoFocus
                  aria-invalid={Boolean(fieldErrors.twoFactorEnableCode)}
                  value={twoFactorEnableCode}
                  onChange={(e) => {
                    setTwoFactorEnableCode(e.target.value);
                    clearFieldError('twoFactorEnableCode');
                  }}
                  placeholder="123456"
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.twoFactorEnableCode))}`}
                />
                <FieldError message={fieldErrors.twoFactorEnableCode} />
              </div>

              <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeTwoFactorModal}
                  className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyTwoFactor}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{busyTwoFactor ? 'Enabling...' : 'Verify & Enable'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function SessionsSettingsPanel() {
  const { listSessions, revokeSession, logout } = useAuth();
  const { navigate } = useRouter();
  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listSessions();
      setSessions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRevoke = async (sessionId: string, isCurrent: boolean) => {
    setError(null);
    try {
      await revokeSession(sessionId);
      if (isCurrent) {
        await logout(false);
        navigate('/login', { replace: true });
        return;
      }
      setSessions((prev) => prev.filter((s) => s.session_id !== sessionId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke session');
    }
  };

  const handleLogoutAll = async () => {
    await logout(true);
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
        <div>
          <h1 className="text-2xl font-black text-main">Active Sessions</h1>
          <p className="mt-1 text-base text-muted">
            Devices and browsers currently signed in via Redis session store.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleLogoutAll()}
            className="mc-btn-danger cursor-pointer px-3.5 py-2 text-sm font-bold"
          >
            Revoke All Sessions
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mc-slot p-4 text-base text-muted">Loading active sessions...</div>
      ) : sessions.length === 0 ? (
        <div className="mc-slot p-4 text-base text-muted">No active sessions found.</div>
      ) : (
        <div className="space-y-3">
          {sessions.map((sess) => (
            <div
              key={sess.session_id}
              className="mc-panel-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-main">
                    {sess.session_id.slice(0, 8)}...
                  </span>
                  {sess.is_current && <StatusBadge status="ok" label="Current Session" />}
                </div>
                <p className="truncate text-sm text-muted">
                  {sess.user_agent || 'Unknown client / API session'}
                </p>
                <p className="font-mono text-xs text-muted">
                  Started: {new Date(sess.created_at).toLocaleString()}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleRevoke(sess.session_id, sess.is_current)}
                className="mc-btn-danger shrink-0 cursor-pointer px-3.5 py-2 text-sm font-bold"
              >
                {sess.is_current ? 'Sign Out' : 'Revoke'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TokensSettingsPanel() {
  const { listTokens, createToken, revokeToken } = useAuth();
  const [tokens, setTokens] = useState<ApiTokenInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('90');
  const [creating, setCreating] = useState(false);
  const [newTokenPlain, setNewTokenPlain] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listTokens();
      setTokens(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load developer tokens');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNewTokenPlain(null);

    const trimmedErr = validateRequiredLength(name, 'Token name', 1, 64);
    if (trimmedErr) {
      setNameError(trimmedErr);
      return;
    }

    setNameError(null);
    setCreating(true);
    try {
      const parsedDays = expiresInDays.trim() ? Number(expiresInDays) : null;
      const res = await createToken({
        name: name.trim(),
        expires_in_days: Number.isFinite(parsedDays) ? parsedDays : null,
      });
      setTokens((prev) => [res.token, ...prev]);
      setNewTokenPlain(res.plain_text_token);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create token');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    setError(null);
    try {
      await revokeToken(tokenId);
      setTokens((prev) => prev.filter((t) => t.id !== tokenId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke token');
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-border pb-4">
        <h1 className="text-2xl font-black text-main">Developer Tokens</h1>
        <p className="mt-1 text-base text-muted">
          Personal access tokens (<code className="text-main">vr_...</code>) for CLI uploads and
          automated registry workflows.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      {newTokenPlain && (
        <div
          role="status"
          className="border-2 border-status-ok/50 bg-status-ok/10 p-4 space-y-2"
        >
          <div className="text-base font-bold text-status-ok">
            Token generated — copy it now, it will not be shown again:
          </div>
          <code className="mc-slot block break-all px-3 py-2 font-mono text-sm text-main select-all">
            {newTokenPlain}
          </code>
        </div>
      )}

      <form
        noValidate
        onSubmit={(e) => void handleCreate(e)}
        className="mc-panel-muted grid gap-4 p-4 sm:grid-cols-[1fr_180px_auto] sm:items-start"
      >
        <div>
          <label className="block font-mono text-sm font-bold text-muted" htmlFor="token-name">
            Token Name
          </label>
          <input
            id="token-name"
            type="text"
            aria-invalid={Boolean(nameError)}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
            placeholder="Enter token name"
            className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(nameError))}`}
          />
          <FieldError message={nameError} />
        </div>
        <div>
          <label className="block font-mono text-sm font-bold text-muted" htmlFor="token-expiry">
            Expires (Days)
          </label>
          <div className="mt-1">
            <SelectInput
              id="token-expiry"
              ariaLabel="Expires (Days)"
              value={expiresInDays}
              onChange={(val) => setExpiresInDays(val)}
              options={[
                { value: '30', label: '30 days' },
                { value: '90', label: '90 days' },
                { value: '365', label: '1 year' },
                { value: '', label: 'No expiration' },
              ]}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={creating}
          className="mc-btn-accent sm:mt-6 cursor-pointer px-4 py-2.5 text-sm font-extrabold uppercase disabled:opacity-60"
        >
          {creating ? 'Generating...' : 'Generate Token'}
        </button>
      </form>

      {loading ? (
        <div className="mc-slot p-4 text-base text-muted">Loading tokens...</div>
      ) : tokens.length === 0 ? (
        <div className="mc-slot p-4 text-base text-muted">
          No developer tokens created yet.
        </div>
      ) : (
        <div className="space-y-3">
          {tokens.map((tok) => (
            <div
              key={tok.id}
              className="mc-panel-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-main">{tok.name}</span>
                  <span className="mc-slot px-2 py-0.5 font-mono text-xs text-accent">
                    {tok.token_prefix}...
                  </span>
                </div>
                <div className="font-mono text-xs text-muted">
                  Created {new Date(tok.created_at).toLocaleDateString()}
                  {tok.last_used_at
                    ? ` • Last used ${new Date(tok.last_used_at).toLocaleDateString()}`
                    : ' • Never used'}
                  {tok.expires_at
                    ? ` • Expires ${new Date(tok.expires_at).toLocaleDateString()}`
                    : ' • Never expires'}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleRevoke(tok.id)}
                className="mc-btn-danger shrink-0 cursor-pointer px-3.5 py-2 text-sm font-bold"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SettingsPage({ section }: { section: SettingsSection }) {
  const { user } = useAuth();
  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="h-fit space-y-3">
        <Link
          to={user?.username ? `/user/${user.username}` : '/'}
          className="mc-btn w-full justify-start! px-3.5 py-2 text-sm font-bold text-muted hover:text-main"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Back to Profile</span>
        </Link>

        {/* Settings Sidebar */}
        <aside className="mc-panel p-4 space-y-6" aria-label="Settings Navigation">
        <div>
          <h2 className="px-2 font-mono text-xs font-extrabold tracking-widest text-logo-secondary uppercase">
            Account
          </h2>
          <nav className="mt-2 space-y-1">
            {ACCOUNT_NAV.map((item) => {
              const active = section === item.id;
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`flex items-center gap-2.5 rounded-xs border-2 px-3 py-2 text-base font-bold transition ${
                    active
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <h2 className="px-2 font-mono text-xs font-extrabold tracking-widest text-logo-secondary uppercase">
            Developer
          </h2>
          <nav className="mt-2 space-y-1">
            {DEVELOPER_NAV.map((item) => {
              const active = section === item.id;
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`flex items-center gap-2.5 rounded-xs border-2 px-3 py-2 text-base font-bold transition ${
                    active
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

      </aside>
      </div>

      {/* Active Settings Panel */}
      <section className="mc-panel min-w-0 p-6">
        {section === 'profile' && <ProfileSettingsPanel />}
        {section === 'security' && <SecuritySettingsPanel />}
        {section === 'sessions' && <SessionsSettingsPanel />}
        {section === 'tokens' && <TokensSettingsPanel />}
      </section>
    </div>
  );
}
