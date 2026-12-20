import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { apiRequest } from '../lib/api.js';
import { Input } from '../components/ui/Input.jsx';
import Button from '../components/ui/Button.jsx';

export default function CreateOrganization() {
  const { user, signOut, refreshMe } = useAuth();
  const { tenants } = useTenant();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 80) {
      setError('Organization name must be 2 to 80 characters.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest('/api/tenants', {
        method: 'POST',
        body: { name: clean },
      });
      await refreshMe();
      toast.success(`${data.tenant?.name || clean} is ready.`);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create the organization. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              CD
            </span>
            <span className="text-lg font-bold text-slate-900">CampusDrive</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="text-xs font-medium text-slate-500 hover:text-slate-700 hover:underline"
          >
            Sign out
          </button>
        </div>

        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-bold text-slate-900">Create your organization</h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as <span className="font-medium text-slate-800">{user?.email}</span>.
            You will be the owner of this organization.
          </p>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <Input
              id="org-name"
              label="Organization name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Example: CSE Department"
              maxLength={80}
              hint="Use 2 to 80 characters."
              required
            />
            <Button type="submit" loading={loading} className="w-full">
              Create organization
            </Button>
          </form>

          <div className="mt-5 space-y-1 text-center text-sm text-slate-600">
            <p>
              Have an invite code?{' '}
              <Link to="/join" className="link">
                Join an organization
              </Link>
            </p>
            {tenants.length > 0 && (
              <p>
                <Link to="/app" className="link">
                  Back to your workspace
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
