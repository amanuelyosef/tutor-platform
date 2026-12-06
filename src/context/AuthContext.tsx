import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { DATA_PROVIDER } from '@/lib/firebase';
import { authService } from '@/services';
import { subscribeToFirebaseAuth } from '@/services/firebase/firebaseAuthService';
import type { RegisterPayload } from '@/services/interfaces/authService';
import { resetMockState } from '@/services/mock/mockStore';
import type { User } from '@/types/domain';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  dataVersion: number;
  bumpDataVersion: () => void;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  switchDemoPersona: (userId: string) => Promise<User>;
  resetDemoData: () => Promise<User | null>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dataVersion, setDataVersion] = useState(0);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const current = await authService.getCurrentUser();
      setUser(current);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    if (DATA_PROVIDER === 'firebase') {
      const unsubscribe = subscribeToFirebaseAuth((current) => {
        if (active) {
          setUser(current);
          setIsLoading(false);
        }
      });
      return () => {
        active = false;
        unsubscribe();
      };
    }

    authService
      .getCurrentUser()
      .then((current) => {
        if (active) {
          setUser(current);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const loggedIn = await authService.login(email, password);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const created = await authService.register(payload);
    setUser(created);
    return created;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const switchDemoPersona = useCallback(async (userId: string) => {
    const nextUser = await authService.switchDemoPersona(userId);
    setUser(nextUser);
    return nextUser;
  }, []);

  const resetDemoData = useCallback(async () => {
    if (DATA_PROVIDER === 'firebase') {
      return user;
    }
    const previousUserId = user?.id;
    const freshState = resetMockState();
    setDataVersion((v) => v + 1);

    if (previousUserId && freshState.users.some((u) => u.id === previousUserId)) {
      const restored = await authService.switchDemoPersona(previousUserId);
      setUser(restored);
      return restored;
    }

    setUser(null);
    return null;
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      dataVersion,
      bumpDataVersion,
      login,
      register,
      logout,
      switchDemoPersona,
      resetDemoData,
      refreshUser,
    }),
    [
      user,
      isLoading,
      dataVersion,
      bumpDataVersion,
      login,
      register,
      logout,
      switchDemoPersona,
      resetDemoData,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
