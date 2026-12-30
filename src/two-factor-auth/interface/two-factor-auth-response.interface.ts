export interface TwoFactorStatusResponse {
  enabled: boolean;
  setupPending: boolean;
}

export interface TwoFactorSetupResponse {
  secret: string;
  otpauthUrl: string;
  qrCode: string;
  expiresAt: Date;
}

export interface TwoFactorEnabledResponse {
  enabled: true;
  recoveryCodes: string[];
}

export interface TwoFactorDisabledResponse {
  enabled: false;
}

export interface TwoFactorLoginChallenge {
  requiresTwoFactor: true;
  loginChallenge: string;
  expiresAt: Date;
}