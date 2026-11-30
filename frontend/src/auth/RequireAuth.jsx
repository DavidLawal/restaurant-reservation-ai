import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { Alert } from '../components/common/Icon';

// Wrap a page so only logged-in users (optionally with a certain role) can see it
export default function RequireAuth({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="container page-pad muted">Loading…</p>;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (role && user.role !== role) {
    return (
      <div className="container page-pad">
        <Alert type="error">You need an {role} account to see this page.</Alert>
      </div>
    );
  }

  return children;
}
