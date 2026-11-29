import type { User } from '@/types/domain';
import type { UserRole } from '@/types/rbac';

export interface RegisterPayload {
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  subCity: string;
  password: string;
}

export interface IAuthService {
  getCurrentUser(): Promise<User | null>;
  login(email: string, password: string): Promise<User>;
  register(payload: RegisterPayload): Promise<User>;
  logout(): Promise<void>;
  requestPasswordReset(email: string): Promise<{ message: string }>;
  switchDemoPersona(userId: string): Promise<User>;
}
