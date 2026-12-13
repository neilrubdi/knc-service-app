import { useState, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import createContextHook from '@nkzw/create-context-hook';
import { User, UserRole } from '@/types';
import { trpcClient, setCachedAuthUser } from '@/lib/trpc';
import { logger } from '@/utils/logger';

const STORAGE_KEY = 'knc_auth_user';

export const [AuthProvider, useAuth] = createContextHook(() => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as User;
          setUser(parsed);
          setCachedAuthUser({ id: parsed.id, role: parsed.role, email: parsed.email });
        }
      } catch (e) {
        logger.error('Failed to load auth state', { error: (e as Error)?.message });
      } finally {
        setIsLoading(false);
      }
    };
    void loadUser();
  }, []);

  const login = useCallback(async (email: string, password: string, role: UserRole) => {
    const loginRole = role === 'admin' ? 'admin' : role;
    const result = await trpcClient.auth.login.mutate({ email, password, role: loginRole as any });
    const loggedInUser: User = {
      id: result.id,
      name: result.name,
      email: result.email,
      phone: result.phone,
      role: result.role as UserRole,
    };
    setUser(loggedInUser);
    setCachedAuthUser({ id: loggedInUser.id, role: loggedInUser.role, email: loggedInUser.email });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(loggedInUser));
    return loggedInUser;
  }, []);

  const register = useCallback(async (name: string, email: string, phone: string, password: string, role: UserRole, specialty?: string) => {
    const result = await trpcClient.auth.register.mutate({ name, email, phone, password, role, specialty });
    const newUser: User = {
      id: result.id,
      name: result.name,
      email: result.email,
      phone: result.phone,
      role: result.role as UserRole,
    };
    setUser(newUser);
    setCachedAuthUser({ id: newUser.id, role: newUser.role, email: newUser.email });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newUser));
    return newUser;
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    setCachedAuthUser(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
  }, []);

  const updateProfile = useCallback(async (updates: Partial<User>) => {
    if (!user) return;
    try {
      const result = await trpcClient.auth.updateProfile.mutate({
        id: user.id,
        name: updates.name,
        email: updates.email,
        phone: updates.phone,
        avatar: updates.avatar,
      });
      const updated: User = {
        id: result.id,
        name: result.name,
        email: result.email,
        phone: result.phone,
        role: result.role as UserRole,
        avatar: result.avatar || undefined,
      };
      setUser(updated);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      logger.error('Profile update error', { error: (e as Error)?.message });
      const updated = { ...user, ...updates };
      setUser(updated);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    }
  }, [user]);

  return useMemo(() => ({ user, isLoading, login, register, logout, updateProfile }), [user, isLoading, login, register, logout, updateProfile]);
});
