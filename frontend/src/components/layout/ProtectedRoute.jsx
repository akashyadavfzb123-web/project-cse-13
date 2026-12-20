import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTenant } from '../../context/TenantContext.jsx';
import Spinner from '../ui/Spinner.jsx';

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center text-blue-600">
      <Spinner className="h-8 w-8" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

// Logged-in pages.
export function ProtectedRoute() {
  const { loading, user } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

// Login and signup pages. Logged-in users go to the app.
export function PublicOnlyRoute() {
  const { loading, user, tenants } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (user) {
    return <Navigate to={tenants.length > 0 ? '/app' : '/onboarding'} replace />;
  }
  return <Outlet />;
}

// App pages need an active organization.
export function TenantRequired() {
  const { loading, user, tenants } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (tenants.length === 0) {
    return <Navigate to="/onboarding" replace />;
  }
  return <Outlet />;
}

// Owner-only content, used inside the app shell.
export function OwnerOnly({ children }) {
  const { isOwner } = useTenant();
  if (!isOwner) {
    return (
      <div className="card px-6 py-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">Owner only</h2>
        <p className="mt-1 text-sm text-slate-500">
          Only the organization owner can open this page.
        </p>
      </div>
    );
  }
  return children;
}
