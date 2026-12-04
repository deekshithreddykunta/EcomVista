import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { authApi } from "../services/api";

import { AuthContext } from "./authContextInstance.js";
const TOKEN_KEY = "ecomvista_token";
const ACTIVE_BUSINESS_KEY = "ecomvista_active_business_id";

function normalizeUser(user, membershipData = null, preferredBusinessId = null) {
  const activeMemberships = Array.isArray(user?.memberships)
    ? user.memberships.filter((item) => item?.isActive !== false)
    : [];

  const membership =
    membershipData ||
    activeMemberships.find((item) =>
      item?.business?.id === preferredBusinessId ||
      item?.businessId === preferredBusinessId
    ) ||
    activeMemberships[0] ||
    user?.membership ||
    null;

  const business =
    membership?.business ||
    user?.business ||
    (membership?.businessId
      ? { id: membership.businessId }
      : null);

  return {
    id: user?.id || null,
    name: user?.name || "",
    email: user?.email || "",
    roles: membership?.roles || user?.roles || [],
    business,
    businessId: business?.id || null,
    memberships: user?.memberships || (
      membership ? [membership] : []
    ),
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(
    () => localStorage.getItem(TOKEN_KEY)
  );
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ACTIVE_BUSINESS_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const saveSession = useCallback((responseData) => {
    const receivedToken = responseData?.token;
    const receivedUser = responseData?.user;

    if (!receivedToken || !receivedUser) {
      throw new Error("The server returned an incomplete login response.");
    }

    const preferredBusinessId =
      responseData?.membership?.businessId ||
      localStorage.getItem(ACTIVE_BUSINESS_KEY);

    const normalizedUser = normalizeUser(
      receivedUser,
      responseData?.membership,
      preferredBusinessId
    );

    localStorage.setItem(TOKEN_KEY, receivedToken);
    if (normalizedUser.businessId) {
      localStorage.setItem(ACTIVE_BUSINESS_KEY, normalizedUser.businessId);
    }
    setToken(receivedToken);
    setUser(normalizedUser);
  }, []);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      const savedToken = localStorage.getItem(TOKEN_KEY);

      if (!savedToken) {
        if (active) setLoading(false);
        return;
      }

      try {
        const response = await authApi.me();

        if (active) {
          const restoredUser = normalizeUser(
            response.data.user,
            null,
            localStorage.getItem(ACTIVE_BUSINESS_KEY)
          );

          if (restoredUser.businessId) {
            localStorage.setItem(ACTIVE_BUSINESS_KEY, restoredUser.businessId);
          }

          setToken(savedToken);
          setUser(restoredUser);
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    };

    restoreSession();

    const handleUnauthorized = () => {
      if (active) clearSession();
    };

    window.addEventListener("ecomvista:unauthorized", handleUnauthorized);

    return () => {
      active = false;
      window.removeEventListener(
        "ecomvista:unauthorized",
        handleUnauthorized
      );
    };
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const response = await authApi.login({ email, password });
    saveSession(response.data);
    return response.data;
  }, [saveSession]);

const acceptInvitation = useCallback(async (payload) => {
  const response = await authApi.acceptInvitation(payload);
  saveSession(response.data);
  return response.data;
}, [saveSession]);

  const register = useCallback(async (payload) => {
    const response = await authApi.register(payload);
    saveSession(response.data);
    return response.data;
  }, [saveSession]);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(() => ({
    user,
    token,
    business: user?.business || null,
    businessId: user?.businessId || null,
    roles: user?.roles || [],
    loading,
    isAuthenticated: Boolean(token && user),
    login,
    acceptInvitation,
    register,
    logout,
  }), [user, token, loading, login,acceptInvitation, register, logout]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
