import { useEffect, useState } from 'react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

function initialsOf(name) {
  return (
    String(name || 'U')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || 'U'
  );
}

export default function ProfileSettings() {
  const { profile, user, updateProfileState } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setAvatarUrl(profile?.avatar_url || '');
  }, [profile?.id]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const next = {};
    const cleanName = fullName.trim();
    if (cleanName.length < 1 || cleanName.length > 100) {
      next.fullName = 'Full name must be 1 to 100 characters.';
    }
    const cleanAvatar = avatarUrl.trim();
    if (cleanAvatar) {
      try {
        const parsed = new URL(cleanAvatar);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          next.avatarUrl = 'Avatar URL must start with http:// or https://.';
        }
      } catch {
        next.avatarUrl = 'Avatar URL must be a valid link.';
      }
      if (cleanAvatar.length > 500) {
        next.avatarUrl = 'Avatar URL can be at most 500 characters.';
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      const data = await apiRequest('/api/me', {
        method: 'PATCH',
        body: { full_name: cleanName, avatar_url: cleanAvatar || null },
      });
      updateProfileState(data.profile);
      toast.success('Profile updated.');
    } catch (err) {
      setError(err.message || 'Could not update the profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Profile settings"
        description="Your name and avatar. These are shown to members of your organizations."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex flex-col items-center text-center">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={`${profile.full_name || 'User'} avatar`}
                className="h-20 w-20 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-100 text-2xl font-bold text-blue-700">
                {initialsOf(profile?.full_name)}
              </span>
            )}
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              {profile?.full_name || 'Unnamed user'}
            </h2>
            <p className="break-all text-sm text-slate-500">{user?.email}</p>
            {profile?.created_at && (
              <p className="mt-2 text-xs text-slate-400">
                Joined {formatDate(profile.created_at)}
              </p>
            )}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Edit profile</h2>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
            <Input
              id="profile-name"
              label="Full name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={errors.fullName}
              maxLength={100}
              required
            />
            <Input
              id="profile-avatar"
              label="Avatar URL (optional)"
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              error={errors.avatarUrl}
              placeholder="https://example.com/avatar.png"
              hint="Leave empty to use your initials."
            />
            <Input
              id="profile-email"
              label="Email"
              type="email"
              value={user?.email || ''}
              disabled
              readOnly
              hint="Email is managed by Supabase Auth and cannot be changed here."
            />
            <Button type="submit" loading={saving}>
              Save changes
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
