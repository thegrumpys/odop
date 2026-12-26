import React from 'react';
import { useAuth } from './AuthProvider';

export default function RequireAuth({ children, signedOutFallback = null }) {
  const { authState } = useAuth();
  if (!authState) return null;
  return authState.isAuthenticated ? children : signedOutFallback;
}
