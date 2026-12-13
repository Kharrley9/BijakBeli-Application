import api from './api';
import { User } from '../types';

export const authService = {
  login: (data: Record<string, string>) => api.post<{ token: string; user: User }>('/auth/login', data),
  /** ID token from Google sign-in on the phone; the server checks it with Google. */
  google: (idToken: string) => api.post<{ token: string; user: User }>('/auth/google', { idToken }),
  register: (data: Record<string, string>) => api.post<{ token: string; user: User }>('/auth/register', data),
  me: () => api.get<{ user: User }>('/auth/me'),
  updateProfile: (data: any) => api.put<{ user: User }>('/auth/profile', data),
};
