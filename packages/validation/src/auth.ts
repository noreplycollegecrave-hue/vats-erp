import { z } from 'zod';

const COMMON_COMPROMISED_PASSWORDS = new Set([
  'password1234567',
  '123456789012345',
  'qwertyuiop12345',
  'adminpassword123',
  'welcome12345678',
  'vatsgroup123456',
  'letmein12345678',
  'changeme1234567',
]);

export const passwordPolicySchema = z
  .string()
  .min(15, 'Password must be at least 15 characters long')
  .max(128, 'Password must not exceed 128 characters')
  .refine((val) => {
    const normalized = val.toLowerCase().replace(/\s+/g, '');
    return !COMMON_COMPROMISED_PASSWORDS.has(normalized);
  }, 'This passphrase is too common; please choose a stronger passphrase')
  .refine(
    (val) => !/^(.)\1{10,}$/.test(val),
    'Password cannot consist of a single repeated character',
  );

export const loginBodySchema = z.object({
  companyCode: z.string().trim().max(32).optional(),
  identifier: z.string().trim().min(2, 'Employee ID or email is required').max(255),
  password: z.string().min(1, 'Password is required').max(128),
});

export const forgotPasswordBodySchema = z.object({
  identifier: z.string().trim().min(3, 'Official email is required').max(255),
});

export const resetPasswordBodySchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    error: 'Passwords do not match',
  });

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    error: 'Passwords do not match',
  });

export const reauthenticateBodySchema = z.object({
  password: z.string().min(1, 'Password is required').max(128),
});

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Verification code must be a 6-digit number');

export const mfaConfirmBodySchema = z.object({
  code: totpCodeSchema,
});

export const mfaVerifyBodySchema = z.object({
  challengeToken: z.string().trim().min(16).max(256),
  code: totpCodeSchema,
});

export const mfaRecoveryVerifyBodySchema = z.object({
  challengeToken: z.string().trim().min(16).max(256),
  recoveryCode: z.string().trim().min(6).max(32),
});

export const invitationVerifyBodySchema = z.object({
  token: z.string().trim().min(16).max(256),
});

export const invitationAcceptBodySchema = z
  .object({
    token: z.string().trim().min(16).max(256),
    newPassword: passwordPolicySchema.optional(),
    confirmPassword: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.newPassword !== undefined) {
        return data.newPassword === data.confirmPassword;
      }
      return true;
    },
    {
      path: ['confirmPassword'],
      error: 'Passwords do not match',
    },
  );

export const selectCompanyBodySchema = z.object({
  companyId: z.uuid('Valid companyId is required'),
});
