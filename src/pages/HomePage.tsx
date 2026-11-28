import { ArrowRight, Check, Search, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { useAuth } from '../context/AuthContext';
import { api, PublicCreator } from '../services/api';

const HERO_IMAGE = '/src/assets/images/hero_creator_studio_1795800308815.jpg';
const ABOUT_IMAGE = '/src/assets/images/about_chai_craft_1795800309332.jpg';
const DEFAULT_AVATAR = '/src/assets/images/avatar_sample_creator_1795800310204.jpg';

function matchesCreatorPrefix(creator: PublicCreator, rawQuery: string): boolean {
  const q = rawQuery.trim().replace(/^@/, '').toLowerCase();
  if (!q) return true;
  return (
    creator.username.toLowerCase().startsWith(q) ||
    creator.name.toLowerCase().startsWith(q)
  );
}

export function HomePage() {
  const { user, health, retryingDb, retryDatabaseConnection } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [creators, setCreators] = useState<PublicCreator[]>([]);
  const [creatorsLoading, setCreatorsLoading] = useState(true);
  const [dbConnected, setDbConnected] = useState(true);
  const [lookupHandle, setLookupHandle] = useState('');
  const [heroDropdownOpen, setHeroDropdownOpen] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');
  const [remotePrefixResults, setRemotePrefixResults] = useState<PublicCreator[] | null>(null);
  const heroSearchContainerRef = useRef<HTMLFormElement | null>(null);

  const loadCreators = async () => {
    try {
      const res = await api.listCreators();
      setCreators(res.creators);
      setDbConnected(res.dbConnected);
    } catch {
      setCreators([]);
    } finally {
      setCreatorsLoading(false);
    }
  };

  useEffect(() => {
    loadCreators();
  }, []);

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.hash]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        heroSearchContainerRef.current &&
        !heroSearchContainerRef.current.contains(e.target as Node)
      ) {
        setHeroDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const activeQuery = (directorySearch || lookupHandle).trim().replace(/^@/, '');

  useEffect(() => {
    if (!activeQuery || !dbConnected) {
      setRemotePrefixResults(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.listCreators(activeQuery);
        if (!cancelled) {
          setRemotePrefixResults(res.creators);
        }
      } catch {
        if (!cancelled) {
          setRemotePrefixResults(null);
        }
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeQuery, dbConnected]);

  const heroMatches = useMemo(() => {
    const q = lookupHandle.trim().replace(/^@/, '').toLowerCase();
    if (!q) return [];
    const pool = remotePrefixResults ?? creators;
    return pool.filter((creator) => matchesCreatorPrefix(creator, q));
  }, [lookupHandle, creators, remotePrefixResults]);

  const directoryCreators = useMemo(() => {
    const q = directorySearch.trim().replace(/^@/, '').toLowerCase();
    if (!q) return creators;
    const pool = remotePrefixResults ?? creators;
    return pool.filter((creator) => matchesCreatorPrefix(creator, q));
  }, [directorySearch, creators, remotePrefixResults]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupHandle.trim().replace(/^@/, '').toLowerCase();
    if (!cleaned) return;

    const exact = heroMatches.find((c) => c.username.toLowerCase() === cleaned);
    if (exact) {
      setHeroDropdownOpen(false);
      navigate(`/${exact.username}`);
      return;
    }

    if (heroMatches.length === 1) {
      setHeroDropdownOpen(false);
      navigate(`/${heroMatches[0].username}`);
      return;
    }

    if (heroMatches.length > 1) {
      setHeroDropdownOpen(false);
      setDirectorySearch(lookupHandle.trim());
      const target = document.getElementById('creators');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    setHeroDropdownOpen(false);
    navigate(`/${cleaned}`);
  };

  return (
    <div className="bg-zinc-50">
      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 lg:pt-16 lg:pb-20">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-between lg:col-span-6 lg:py-2">
            <div>
              <p className="text-sm font-medium text-amber-700">
                Direct creator funding platform
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-zinc-950 leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.75rem)',
                  textWrap: 'balance',
                }}
              >
                Fund your favorite creators directly, in seconds.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-600 sm:text-lg">
                Patreon Hub lets independent developers, educators, writers, and artists publish a dedicated funding page where fans can send preset ₹50, ₹100, ₹250, or ₹500 payment requests via Razorpay or scan amount-locked UPI QR codes—with zero manual amount entry on mobile.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to={user ? '/dashboard' : '/login'}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-6 py-3 text-sm font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
                >
                  <span>Start Creating</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href="#creators"
                  className="inline-flex items-center rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-zinc-900 hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Browse creators
                </a>
              </div>
            </div>

            <form
              ref={heroSearchContainerRef}
              onSubmit={handleLookupSubmit}
              className="relative mt-10 border-t border-zinc-200 pt-6"
            >
              <label
                htmlFor="creator-handle-jump"
                className="block text-xs font-medium text-zinc-600 mb-2"
              >
                Search creator by starting letter or handle
              </label>
              <div className="relative max-w-md">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                      aria-hidden="true"
                    />
                    <input
                      id="creator-handle-jump"
                      type="text"
                      autoComplete="off"
                      value={lookupHandle}
                      onFocus={() => {
                        if (lookupHandle.trim()) setHeroDropdownOpen(true);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLookupHandle(val);
                        setHeroDropdownOpen(Boolean(val.trim()));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setHeroDropdownOpen(false);
                        }
                      }}
                      placeholder="Type first letter or @username..."
                      className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-8 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                    />
                    {lookupHandle && (
                      <button
                        type="button"
                        onClick={() => {
                          setLookupHandle('');
                          setHeroDropdownOpen(false);
                        }}
                        aria-label="Clear creator search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Visit page
                  </button>
                </div>

                {heroDropdownOpen && lookupHandle.trim() && (
                  <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg">
                    {heroMatches.length > 0 ? (
                      <ul className="max-h-64 divide-y divide-zinc-100 overflow-y-auto">
                        {heroMatches.slice(0, 6).map((creator) => (
                          <li key={creator.username}>
                            <Link
                              to={`/${creator.username}`}
                              onClick={() => setHeroDropdownOpen(false)}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-zinc-50 transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ImageWithFallback
                                  src={creator.profileImage || DEFAULT_AVATAR}
                                  alt={`${creator.name} avatar`}
                                  className="h-8 w-8 rounded-full border border-zinc-200 object-cover shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-zinc-950">
                                    {creator.name}
                                  </p>
                                  <p className="truncate font-mono text-xs text-zinc-500">
                                    @{creator.username}
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                                ₹{creator.chaiPrice || 50}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="px-4 py-3 text-xs text-zinc-500">
                        No creators found starting with &ldquo;{lookupHandle.trim().replace(/^@/, '')}&rdquo;.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full overflow-hidden rounded-2xl border border-zinc-200 bg-white">
              <ImageWithFallback
                src={HERO_IMAGE}
                alt="Independent creator workspace desk with laptop, sketchbook, and studio microphone"
                className="aspect-video w-full object-cover lg:h-full lg:aspect-auto"
                fallbackLabel="Creator workspace studio"
              />
            </div>
          </div>
        </div>

        {/* Full-width capability strip below hero split */}
        <div className="mt-12 grid gap-6 border-y border-zinc-200 py-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-sm font-semibold text-zinc-950">01. GitHub Sign-In</p>
            <p className="mt-1 text-sm text-zinc-600">
              Authenticate securely with GitHub OAuth and claim your creator handle.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-950">02. Public Funding Page</p>
            <p className="mt-1 text-sm text-zinc-600">
              Share your dedicated funding page at patreon-hub/username with fans.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-950">03. Instant Payment Requests</p>
            <p className="mt-1 text-sm text-zinc-600">
              Generate exact ₹50 or ₹100 Razorpay requests or locked UPI QR codes.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-950">04. Transparent Fund Ledger</p>
            <p className="mt-1 text-sm text-zinc-600">
              Track supporter notes, amounts, and Razorpay payment IDs in your dashboard.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="border-b border-zinc-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
              How Patreon Hub works
            </h2>
            <p className="mt-2 text-base text-zinc-600">
              A focused, zero-friction creator funding workflow built for fast fan contributions.
            </p>
          </div>

          <div className="mt-10 grid gap-8 md:grid-cols-3">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-6">
              <p className="font-mono text-xs font-medium text-amber-700">Step 01</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-zinc-950">
                Set up your funding profile
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                Sign in with GitHub, set your display name, bio, base fund tier, UPI ID, and QR code inside your creator dashboard.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-6">
              <p className="font-mono text-xs font-medium text-amber-700">Step 02</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-zinc-950">
                Share your public link
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                Add your unique creator URL to YouTube descriptions, GitHub READMEs, portfolios, or social bios so fans can reach your page.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-6">
              <p className="font-mono text-xs font-medium text-amber-700">Step 03</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-zinc-950">
                Receive instant funds
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                Supporters select a preset amount like ₹50 or ₹100 to send a Razorpay payment request or scan a locked UPI QR—no manual typing on phone.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Creators Directory */}
      <section id="creators" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
              Creators on Patreon Hub
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600">
              Visit any creator page below to explore their work and send direct funding.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                id="creators-directory-search"
                type="text"
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                placeholder="Search by first letter..."
                aria-label="Filter creators by first letter"
                className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-8 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
              {directorySearch && (
                <button
                  type="button"
                  onClick={() => setDirectorySearch('')}
                  aria-label="Clear creators filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="text-sm font-medium text-amber-700 hover:text-amber-800 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Claim your creator page
            </Link>
          </div>
        </div>

        {creatorsLoading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-xl border border-zinc-200 bg-white p-5"
              />
            ))}
          </div>
        ) : directoryCreators.length > 0 ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {directoryCreators.map((creator) => (
              <Link
                key={creator.username}
                to={`/${creator.username}`}
                className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 hover:border-zinc-400 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-3.5">
                    <ImageWithFallback
                      src={creator.profileImage || DEFAULT_AVATAR}
                      alt={`${creator.name} avatar`}
                      className="h-12 w-12 rounded-full border border-zinc-200 object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold text-zinc-950 group-hover:text-amber-700 transition-colors">
                        {creator.name}
                      </h3>
                      <p className="truncate text-xs text-zinc-500 font-mono">
                        @{creator.username}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-sm text-zinc-600 leading-relaxed">
                    {creator.tagline || creator.bio || 'Independent creator on Patreon Hub.'}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs text-zinc-500 tabular-nums">
                  <span>
                    Base fund ₹{creator.chaiPrice || 50} · {creator.supportersCount || 0} supporters
                  </span>
                  <span className="font-medium text-zinc-900 group-hover:text-amber-700">
                    Fund creator
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : creators.length > 0 && directorySearch.trim() ? (
          <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-8 text-center">
            <h3 className="font-display text-lg font-semibold text-zinc-950">
              No creators starting with &ldquo;{directorySearch.trim().replace(/^@/, '')}&rdquo;
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600">
              Try a different starting letter or clear the filter to view all creators.
            </p>
            <button
              type="button"
              onClick={() => setDirectorySearch('')}
              className="mt-4 inline-flex items-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              Show all creators
            </button>
          </div>
        ) : (
          <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-8 text-center">
            <h3 className="font-display text-lg font-semibold text-zinc-950">
              {dbConnected
                ? 'Be the first creator to launch on Patreon Hub'
                : health?.mongoErrorKind === 'auth_failed'
                  ? 'MongoDB Atlas authentication failed'
                  : health?.mongoConfigured
                    ? 'MongoDB Atlas Network Access needs 0.0.0.0/0'
                    : 'Connect MongoDB Atlas to load live creator profiles'}
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-600">
              {dbConnected
                ? 'Sign in with GitHub to publish your public funding page and start accepting Razorpay and UPI contributions.'
                : health?.mongoErrorKind === 'auth_failed'
                  ? 'Your Atlas cluster is reachable, but the username or password in MONGODB_URI was rejected (bad auth). Check Atlas → Database Access, remove < > brackets around the password, and URL-encode special characters like @ (%40).'
                  : health?.mongoConfigured
                    ? 'Your MONGODB_URI secret is configured, but Atlas blocked the server IP. In MongoDB Atlas → Network Access, add 0.0.0.0/0 (Allow Access from Anywhere) and click Retry.'
                    : 'Once MONGODB_URI and GitHub OAuth credentials are configured, creators who sign in will appear automatically in this directory.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {!dbConnected && health?.mongoConfigured ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await retryDatabaseConnection();
                    if (ok) {
                      await loadCreators();
                    }
                  }}
                  disabled={retryingDb}
                  className="inline-flex items-center rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {retryingDb ? 'Retrying connection...' : 'Retry MongoDB Connection'}
                </button>
              ) : (
                <Link
                  to={user ? '/dashboard' : '/login'}
                  className="inline-flex items-center rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
                >
                  {user ? 'Go to Dashboard' : 'Sign in with GitHub'}
                </Link>
              )}
            </div>
          </div>
        )}
      </section>

      {/* About Section */}
      <section id="about" className="border-t border-zinc-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50">
                <ImageWithFallback
                  src={ABOUT_IMAGE}
                  alt="Creator notebook and fountain pen on a minimalist limestone desk"
                  className="aspect-4/3 w-full object-cover"
                  fallbackLabel="Creator funding workspace"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                About Patreon Hub — Direct Creator Funding
              </h2>
              <p className="text-base leading-relaxed text-zinc-600">
                Patreon Hub is a full-stack creator funding platform designed to help open-source builders, educators, writers, and digital creators receive financial support directly from their audience without complex subscription lock-in.
              </p>
              <p className="text-sm leading-relaxed text-zinc-600">
                Powered by MongoDB Atlas, Express, React, GitHub OAuth, and Razorpay, every creator gets an instant public page where fans can pick preset amounts (such as ₹50, ₹100, ₹250, or ₹500) to trigger an automatic payment request on their phone or scan a locked-amount UPI QR code.
              </p>
              <ul className="space-y-3 text-sm text-zinc-700">
                <li className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Creators own a clean, memorable public URL with custom bio, banner, and UPI payout settings.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Preset ₹50, ₹100, ₹250, and ₹500 payment requests pre-fill and lock the exact amount on mobile—no manual typing required.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Every Razorpay payment is cryptographically verified on the Express backend before appearing in your dashboard ledger.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
