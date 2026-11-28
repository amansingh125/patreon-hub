import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="space-y-4">
          <div className="h-8 w-56 animate-pulse rounded bg-zinc-200" />
          <div className="h-4 w-80 animate-pulse rounded bg-zinc-100" />
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <div className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-white" />
            <div className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-white" />
            <div className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-white" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
