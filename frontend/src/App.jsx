import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { TenantProvider } from './context/TenantContext.jsx';
import AppShell from './components/layout/AppShell.jsx';
import {
  ProtectedRoute,
  PublicOnlyRoute,
  TenantRequired,
} from './components/layout/ProtectedRoute.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import NotFound from './pages/NotFound.jsx';
import ShareDownload from './pages/ShareDownload.jsx';
import CreateOrganization from './pages/CreateOrganization.jsx';
import JoinOrganization from './pages/JoinOrganization.jsx';
import Dashboard from './pages/Dashboard.jsx';
import AllFiles from './pages/AllFiles.jsx';
import RecentFiles from './pages/RecentFiles.jsx';
import SharedFiles from './pages/SharedFiles.jsx';
import FileDetails from './pages/FileDetails.jsx';
import VersionHistory from './pages/VersionHistory.jsx';
import StorageUsage from './pages/StorageUsage.jsx';
import ActivityLogs from './pages/ActivityLogs.jsx';
import Members from './pages/Members.jsx';
import OrganizationSettings from './pages/OrganizationSettings.jsx';
import ProfileSettings from './pages/ProfileSettings.jsx';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <TenantProvider>
          <BrowserRouter
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
              </Route>
              <Route path="/s/:token" element={<ShareDownload />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/onboarding" element={<CreateOrganization />} />
                <Route path="/join" element={<JoinOrganization />} />
                <Route element={<TenantRequired />}>
                  <Route path="/app" element={<AppShell />}>
                    <Route index element={<Dashboard />} />
                    <Route path="files" element={<AllFiles />} />
                    <Route path="recent" element={<RecentFiles />} />
                    <Route path="shared" element={<SharedFiles />} />
                    <Route path="files/:id" element={<FileDetails />} />
                    <Route path="files/:id/versions" element={<VersionHistory />} />
                    <Route path="storage" element={<StorageUsage />} />
                    <Route path="activity" element={<ActivityLogs />} />
                    <Route path="members" element={<Members />} />
                    <Route path="settings" element={<OrganizationSettings />} />
                    <Route path="profile" element={<ProfileSettings />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TenantProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
