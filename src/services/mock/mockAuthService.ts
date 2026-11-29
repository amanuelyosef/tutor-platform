import { BRAND_CONFIG } from '@/config/brand';
import type { IAuthService, RegisterPayload } from '@/services/interfaces/authService';
import type { ParentProfile, TutorProfile, User } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function formatEthiopianPhone(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) {
    return `${BRAND_CONFIG.phoneCountryCode} `;
  }
  if (cleaned.startsWith('+251')) {
    return cleaned;
  }
  const digitsOnly = cleaned.replace(/\D/g, '');
  const withoutLeadingZero = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
  const withoutCountry = withoutLeadingZero.startsWith('251')
    ? withoutLeadingZero.slice(3)
    : withoutLeadingZero;
  return `${BRAND_CONFIG.phoneCountryCode} ${withoutCountry}`;
}

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

export const mockAuthService: IAuthService = {
  async getCurrentUser(): Promise<User | null> {
    const state = loadMockState();
    if (!state.currentUserId) {
      return null;
    }
    const found = state.users.find((u) => u.id === state.currentUserId) ?? null;
    if (!found) {
      state.currentUserId = null;
      saveMockState(state);
    }
    return found;
  },

  async login(email: string, password: string): Promise<User> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error('Please enter both your email address and password.');
    }

    const state = loadMockState();
    const user = state.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    const storedPassword = state.credentials[normalizedEmail];

    if (!user || !storedPassword || storedPassword !== password) {
      throw new Error('Invalid email or password. Try a quick demo sign-in below.');
    }

    if (user.status === 'SUSPENDED') {
      throw new Error('This account has been suspended. Please contact platform support.');
    }

    state.currentUserId = user.id;
    saveMockState(state);
    return user;
  },

  async register(payload: RegisterPayload): Promise<User> {
    if (payload.role !== 'PARENT' && payload.role !== 'TUTOR') {
      throw new Error(
        'Self-registration is restricted to Parent and Tutor accounts. Students are added by Parents.',
      );
    }

    const fullName = payload.fullName.trim();
    const normalizedEmail = payload.email.trim().toLowerCase();
    const subCity = payload.subCity.trim() || 'Bole';

    if (!fullName || !normalizedEmail || !payload.password) {
      throw new Error('Please complete all required registration fields.');
    }

    if (payload.password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    const state = loadMockState();
    const duplicate = state.users.some((u) => u.email.toLowerCase() === normalizedEmail);
    if (duplicate) {
      throw new Error('An account with this email address already exists.');
    }

    const formattedPhone = formatEthiopianPhone(payload.phone);
    const userId = generateId(`usr_${payload.role.toLowerCase()}`);

    const newUser: User = {
      id: userId,
      email: normalizedEmail,
      phone: formattedPhone,
      role: payload.role,
      status: 'ACTIVE',
      fullName,
      createdAt: new Date().toISOString(),
    };

    state.users.push(newUser);
    state.credentials[normalizedEmail] = payload.password;

    if (payload.role === 'PARENT') {
      const parentProfile: ParentProfile = {
        id: generateId('par'),
        userId,
        fullName,
        city: BRAND_CONFIG.defaultCity,
        subCity,
        preferredContact: 'PHONE',
      };
      state.parents.push(parentProfile);
    } else {
      const tutorProfile: TutorProfile = {
        id: generateId('tut'),
        userId,
        fullName,
        bio: `New tutor applicant based in ${subCity}, ${BRAND_CONFIG.defaultCity}. Complete your profile and upload credentials for Admin verification.`,
        yearsExperience: 1,
        deliveryMode: 'PHYSICAL',
        serviceAreas: [subCity],
        hourlyRateEtb: 600,
        verificationStatus: 'PENDING',
        curriculumIds: [],
        subjectIds: [],
        isNewTutor: true,
        privateContact: {
          phone: formattedPhone,
          email: normalizedEmail,
        },
      };
      state.tutors.push(tutorProfile);
    }

    state.currentUserId = userId;
    saveMockState(state);
    return newUser;
  },

  async logout(): Promise<void> {
    const state = loadMockState();
    state.currentUserId = null;
    saveMockState(state);
  },

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    return {
      message: `If an account is registered under ${normalizedEmail}, password reset instructions have been sent (demo mode).`,
    };
  },

  async switchDemoPersona(userId: string): Promise<User> {
    const state = loadMockState();
    const targetUser = state.users.find((u) => u.id === userId);
    if (!targetUser) {
      throw new Error('Selected demo persona could not be found.');
    }

    state.currentUserId = targetUser.id;
    saveMockState(state);
    return targetUser;
  },
};
