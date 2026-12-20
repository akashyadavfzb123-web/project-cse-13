import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { Input } from '../components/ui/Input.jsx';
import { OwnerOnly } from '../components/layout/ProtectedRoute.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

function SettingsContent() {
  const navigate = useNavigate();
  const toast = useToast();
  const { activeTenant, activeTenantId, refreshTenants, setUsage } = useTenant();

  const [name, setName] = useState(activeTenant?.name || '');
  const [renameError, setRenameError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setName(activeTenant?.name || '');
    setRenameError('');
  }, [activeTenant?.id, activeTenant?.name]);

  async function handleRename(event) {
    event.preventDefault();
    setRenameError('');
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 80) {
      setRenameError('Organization name must be 2 to 80 characters.');
      return;
    }
    if (clean === activeTenant?.name) return;
    setSaving(true);
    try {
      await apiRequest(`/api/tenants/${activeTenantId}`, {
        method: 'PATCH',
        body: { name: clean },
      });
      await refreshTenants();
      toast.success('Organization name updated.');
    } catch (err) {
      setRenameError(err.message || 'Could not rename the organization.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const result = await apiRequest(`/api/tenants/${activeTenantId}`, {
        method: 'DELETE',
      });
      toast.success('Organization deleted.');
      setUsage(null);
      setConfirmDelete(false);
      await refreshTenants();
      if (result?.deleted_tenant_id) {
        // TenantContext picks the next tenant, or the app redirects to onboarding.
        navigate('/app', { replace: true });
      }
    } catch (err) {
      toast.error(err.message || 'Could not delete the organization.');
    } finally {
      setDeleting(false);
    }
  }

  if (!activeTenant) return null;

  return (
    <>
      <PageHeader
        title="Organization settings"
        description="Owner-only settings for this organization."
      />

      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">Organization name</h2>
          <p className="mt-1 text-xs text-slate-500">
            This name is shown to all members.
          </p>
          <form onSubmit={handleRename} className="mt-4 max-w-md space-y-4" noValidate>
            <Input
              id="rename-org"
              label="Name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={renameError}
              maxLength={80}
              hint="Use 2 to 80 characters."
            />
            <div className="flex items-center gap-3">
              <Button type="submit" loading={saving} disabled={name.trim() === activeTenant.name}>
                Save name
              </Button>
              {name.trim() !== activeTenant.name && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setName(activeTenant.name);
                    setRenameError('');
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">Organization details</h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Role</dt>
              <dd className="mt-0.5 text-slate-800">Owner</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Created
              </dt>
              <dd className="mt-0.5 text-slate-800">{formatDate(activeTenant.created_at)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Organization ID
              </dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-slate-600">
                {activeTenant.id}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="border-red-200 p-5">
          <h2 className="text-sm font-semibold text-red-700">Danger zone</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Deleting this organization removes all its files, all versions, stored
            data, members and invite codes. This cannot be undone.
          </p>
          <Button
            variant="danger"
            className="mt-4"
            onClick={() => setConfirmDelete(true)}
          >
            Delete organization
          </Button>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete organization"
        message={`Delete ${activeTenant.name}? All files, versions, stored data, members and invite codes will be removed. This cannot be undone.`}
        confirmLabel="Delete organization"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}

export default function OrganizationSettings() {
  return (
    <OwnerOnly>
      <SettingsContent />
    </OwnerOnly>
  );
}
