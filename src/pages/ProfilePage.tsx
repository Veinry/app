import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { useRouter } from '../router/Router';

export function ProfilePage() {
  const { user, updateProfile, refreshProfile, logout } = useAuth();
  const { navigate } = useRouter();

  const [displayName, setDisplayName] = useState(user?.display_name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url ?? '');

  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name);
      setUsername(user.username);
      setBio(user.bio);
      setAvatarUrl(user.avatar_url ?? '');
    }
  }, [user]);

  if (!user) return null;

  const initials = (user.display_name || user.username).slice(0, 2).toUpperCase();

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMessage(null);
    setError(null);
    try {
      await updateProfile({
        display_name: displayName,
        username,
        bio,
        avatar_url: avatarUrl,
      });
      setSavedMessage('Profile saved to PostgreSQL.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async (all: boolean) => {
    await logout(all);
    navigate('/login', { replace: true });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="mc-panel p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.display_name}
                className="mc-slot h-16 w-16 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-16 w-16 items-center justify-center font-mono text-xl font-black text-accent">
                {initials}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-main">{user.display_name}</h1>
                <span className="mc-slot border-accent/45 px-2 py-0.5 font-mono text-[11px] font-bold text-accent uppercase">
                  {user.role}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-xs text-muted">
                @{user.username} {user.email ? `• ${user.email}` : ''}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {user.linked_providers.length > 0 ? (
                  user.linked_providers.map((prov) => (
                    <span
                      key={prov}
                      className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-logo-secondary uppercase"
                    >
                      OAuth: {prov}
                    </span>
                  ))
                ) : (
                  <span className="mc-slot px-2 py-0.5 font-mono text-[10px] text-muted">
                    Password Auth
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status="ok" label="Redis Session Active" />
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="mc-btn cursor-pointer px-3 py-1.5 font-mono text-xs font-bold uppercase"
            >
              Sync
            </button>
          </div>
        </div>
      </section>

      <section className="mc-panel p-6">
        <h2 className="text-base font-extrabold text-main">Edit Profile</h2>
        <p className="mt-1 text-xs text-muted">
          Protected route backed by JWT access token, automatic refresh rotation, and PostgreSQL.
        </p>

        {savedMessage && (
          <div
            role="status"
            className="mt-4 border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-xs text-status-ok"
          >
            {savedMessage}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mt-4 border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-xs text-status-err"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              className="block font-mono text-[11px] font-bold text-muted uppercase"
              htmlFor="profile-display-name"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              maxLength={64}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mc-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label
              className="block font-mono text-[11px] font-bold text-muted uppercase"
              htmlFor="profile-username"
            >
              Username
            </label>
            <input
              id="profile-username"
              type="text"
              required
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mc-input mt-1 w-full px-3 py-2 font-mono text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              className="block font-mono text-[11px] font-bold text-muted uppercase"
              htmlFor="profile-avatar"
            >
              Avatar URL
            </label>
            <input
              id="profile-avatar"
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://cdn.veinry.com/avatars/..."
              className="mc-input mt-1 w-full px-3 py-2 text-sm placeholder:text-muted/60"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              className="block font-mono text-[11px] font-bold text-muted uppercase"
              htmlFor="profile-bio"
            >
              Bio
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell Bedrock players about your shaders, textures, or behavior packs..."
              className="mc-input mt-1 w-full px-3 py-2 text-sm placeholder:text-muted/60"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase tracking-wide disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleLogout(false)}
                className="mc-btn cursor-pointer px-3 py-2 text-xs font-bold text-muted hover:text-status-err"
              >
                Sign Out
              </button>
              <button
                type="button"
                onClick={() => void handleLogout(true)}
                className="mc-btn-danger cursor-pointer px-3 py-2 text-xs font-bold"
              >
                Revoke All Sessions
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
