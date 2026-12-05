export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponse {
  message: string;
}

export interface AuthContextType {
  isAuthenticated: boolean;
  /** true while the stored session is being confirmed with the server */
  checking: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => Promise<void>;
}
