import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDate, timeLeft } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

function initialsOf(name) {
  return (
    String(name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || '?'
  );
}

function inviteStatus(invite) {
  if (invite.revoked_at) return { label: 'Revoked', variant: 'red', active: false };
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    return { label: 'Expired', variant: 'amber', active: false };
  }
  if (invite.uses >= invite.max_uses) {
    return { label: 'Used up', variant: 'gray', active: false };
  }
  return { label: 'Active', variant: 'green', active: true };
}

export default function Members() {
  const { user } = useAuth();
  const { activeTenantId, activeTenant, isOwner } = useTenant();
  const toast = useToast();

  const [members, setMembers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [newInvite, setNewInvite] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    if (!activeTenantId) return;
    setLoading(true);
    setError('');
    try {
      const membersRes = await apiRequest(`/api/tenants/${activeTenantId}/members`);
      setMembers(membersRes.members || []);
      if (isOwner) {
        const invitesRes = await apiRequest(`/api/tenants/${activeTenantId}/invites`);
        setInvites(invitesRes.invites || []);
      } else {
        setInvites([]);
      }
    } catch (err) {
      setError(err.message || 'Could not load members.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, isOwner]);

  useEffect(() => {
    setNewInvite(null);
    load();
  }, [load]);

  async function handleCreateInvite() {
    if (!activeTenantId) return;
    setCreating(true);
    try {
      const data = await apiRequest(`/api/tenants/${activeTenantId}/invites`, {
        method: 'POST',
      });
      setNewInvite(data.invite);
      toast.success('Invite code created.');
      const invitesRes = await apiRequest(`/api/tenants/${activeTenantId}/invites`);
      setInvites(invitesRes.invites || []);
    } catch (err) {
      toast.error(err.message || 'Could not create an invite code.');
    } finally {
      setCreating(false);
    }
  }

  async function copyCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Invite code copied.');
    } catch {
      toast.info(`Copy this code: ${code}`);
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await apiRequest(
        `/api/tenants/${activeTenantId}/members/${removeTarget.user_id}`,
        { method: 'DELETE' },
      );
      toast.success(`${removeTarget.full_name || 'Member'} was removed.`);
      setRemoveTarget(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not remove the member.');
    } finally {
      setRemoving(false);
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await apiRequest(
        `/api/tenants/${activeTenantId}/invites/${revokeTarget.id}`,
        { method: 'DELETE' },
      );
      toast.success('Invite code revoked.');
      if (newInvite?.id === revokeTarget.id) setNewInvite(null);
      setRevokeTarget(null);
      const invitesRes = await apiRequest(`/api/tenants/${activeTenantId}/invites`);
      setInvites(invitesRes.invites || []);
    } catch (err) {
      toast.error(err.message || 'Could not revoke the invite code.');
    } finally {
      setRevoking(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Members"
        description={`People in ${activeTenant?.name || 'this organization'}.`}
        actions={
          isOwner ? (
            <Button onClick={handleCreateInvite} loading={creating}>
              Create invite code
            </Button>
          ) : null
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-16 text-blue-600">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Loading members</span>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-base font-semibold text-slate-900">
              Members ({members.length})
            </h2>
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="hidden px-4 py-3 sm:table-cell">Joined</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {members.map((member) => (
                      <tr key={member.user_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                              {initialsOf(member.full_name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900">
                                {member.full_name || 'Unnamed user'}
                                {member.user_id === user?.id && (
                                  <span className="ml-2 text-xs font-normal text-slate-500">
                                    (you)
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={member.role === 'owner' ? 'blue' : 'gray'}>
                            {member.role === 'owner' ? 'Owner' : 'Member'}
                          </Badge>
                        </td>
                        <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 sm:table-cell">
                          {formatDate(member.joined_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isOwner && member.role !== 'owner' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:bg-red-50"
                              onClick={() => setRemoveTarget(member)}
                            >
                              Remove
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>

          {isOwner && (
            <section>
              <h2 className="mb-3 text-base font-semibold text-slate-900">Invite codes</h2>

              {newInvite && (
                <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                    New invite code
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <span className="rounded-lg bg-white px-4 py-2 font-mono text-2xl font-bold tracking-[0.2em] text-slate-900">
                      {newInvite.code}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => copyCode(newInvite.code)}>
                      Copy code
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-emerald-800">
                    Share this code with the person you want to add. It works for{' '}
                    {newInvite.max_uses} joins and expires on {formatDate(newInvite.expires_at)}.
                  </p>
                </div>
              )}

              {invites.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-sm text-slate-500">
                  No invite codes yet. Create one to invite a member.
                </div>
              ) : (
                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50">
                        <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-4 py-3">Code</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Uses</th>
                          <th className="hidden px-4 py-3 md:table-cell">Expires</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {invites.map((invite) => {
                          const status = inviteStatus(invite);
                          return (
                            <tr key={invite.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold tracking-wider text-slate-900">
                                    {invite.code}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => copyCode(invite.code)}
                                    className="text-xs text-blue-600 hover:underline"
                                  >
                                    Copy
                                  </button>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <Badge variant={status.variant}>{status.label}</Badge>
                              </td>
                              <td className="px-4 py-3 text-slate-600">
                                {invite.uses} / {invite.max_uses}
                              </td>
                              <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                                {formatDate(invite.expires_at)}
                                {status.active && (
                                  <span className="ml-2 text-xs text-slate-500">
                                    ({timeLeft(invite.expires_at)} left)
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {status.active && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-red-600 hover:bg-red-50"
                                    onClick={() => setRevokeTarget(invite)}
                                  >
                                    Revoke
                                  </Button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </section>
          )}

          {!isOwner && (
            <p className="text-sm text-slate-500">
              Only the organization owner can create invite codes or remove members.
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove member"
        message={
          removeTarget
            ? `Remove ${removeTarget.full_name || 'this member'} from ${activeTenant?.name || 'the organization'}? They will lose access to all files in this organization.`
            : ''
        }
        confirmLabel="Remove member"
        loading={removing}
        onConfirm={confirmRemove}
        onClose={() => setRemoveTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke invite code"
        message={
          revokeTarget
            ? `Revoke code ${revokeTarget.code}? Nobody can use it to join after this.`
            : ''
        }
        confirmLabel="Revoke code"
        loading={revoking}
        onConfirm={confirmRevoke}
        onClose={() => setRevokeTarget(null)}
      />
    </>
  );
}
