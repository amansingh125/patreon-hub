import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-display text-base font-bold tracking-tight text-zinc-950">
            Patreon Hub
          </p>
          <p className="text-sm text-zinc-500">
            Direct creator funding for independent developers, educators, and builders.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-6 text-sm text-zinc-600">
          <Link to="/" className="hover:text-zinc-950 transition-colors">
            Home
          </Link>
          <Link to="/login" className="hover:text-zinc-950 transition-colors">
            Creator Login
          </Link>
          <Link to="/dashboard" className="hover:text-zinc-950 transition-colors">
            Dashboard
          </Link>
        </nav>

        <p className="text-xs text-zinc-500 tabular-nums">
          © {new Date().getFullYear()} Patreon Hub
        </p>
      </div>
    </footer>
  );
}
