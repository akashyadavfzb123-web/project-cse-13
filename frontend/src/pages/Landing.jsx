import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useConfig } from '../lib/useConfig.js';
import { formatBytes } from '../lib/format.js';

function Feature({ icon, title, text }) {
  return (
    <div className="card p-5">
      <div className="text-xl" aria-hidden="true">
        {icon}
      </div>
      <h3 className="mt-2 text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const config = useConfig();
  const quota = config ? formatBytes(config.storageQuotaBytes) : 'the plan quota';
  const expiry = config ? `${config.shareLinkExpiryMinutes} minutes` : 'a short time';
  const versions = config ? config.maxVersionsPerFile : 3;
  const types = config
    ? config.allowedExtensions.map((e) => e.toUpperCase()).join(', ')
    : 'PDF, PNG, JPG, DOCX';

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              CD
            </span>
            <span className="text-base font-bold text-slate-900">CampusDrive</span>
          </Link>
          <nav className="flex items-center gap-2">
            {user ? (
              <Link
                to="/app"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Open app
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Sign up free
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 text-center sm:px-6 sm:pt-20">
          <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Multi-tenant SaaS file vault
          </span>
          <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            One secure file vault for every organization on campus
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Create an organization, invite your team with a join code, and keep
            documents safe. Each organization has its own space, its own members
            and its own storage quota.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={user ? '/app' : '/signup'}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              {user ? 'Open your workspace' : 'Create your organization'}
            </Link>
            {!user && (
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                I already have an account
              </Link>
            )}
          </div>
        </section>

        <section className="border-y border-slate-200 bg-slate-50 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-center text-2xl font-bold text-slate-900">
              Everything a team needs to store and share files
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Feature
                icon="🏢"
                title="Separate space per organization"
                text="Every organization has its own files, members, quota and owner. One user can belong to many organizations."
              />
              <Feature
                icon="🔐"
                title="Private by design"
                text="Files are stored in a private bucket. The server checks your login and organization membership on every request."
              />
              <Feature
                icon="📦"
                title={`${quota} storage quota`}
                text="See used and remaining space at a glance. Uploads that do not fit are rejected with the exact numbers."
              />
              <Feature
                icon="🕘"
                title={`${versions} versions per file`}
                text="Uploading a file with the same name makes a new version. The oldest version is removed automatically."
              />
              <Feature
                icon="🔗"
                title={`Share links that expire in ${expiry}`}
                text="Create a public download link that stops working after the set time. Expired links return a clear message."
              />
              <Feature
                icon="📄"
                title={`Allowed types: ${types}`}
                text="Each upload is checked by file type and by its real content, not only by the name."
              />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-center text-2xl font-bold text-slate-900">
            How it works
          </h2>
          <ol className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-3">
            {[
              {
                step: '1',
                title: 'Create an account',
                text: 'Sign up with your email and full name.',
              },
              {
                step: '2',
                title: 'Make or join an organization',
                text: 'The creator becomes the owner and can invite others with a join code.',
              },
              {
                step: '3',
                title: 'Upload and share',
                text: 'Upload files, track storage and download them from any device.',
              },
            ].map((item) => (
              <li key={item.step} className="card p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                  {item.step}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{item.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        CampusDrive — Cloud Hackathon 2026, Problem 3
      </footer>
    </div>
  );
}
