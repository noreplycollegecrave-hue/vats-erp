import nodemailer from 'nodemailer';

import type { AppLogger } from '@vats/logger';

export const AUTH_EMAIL_JOB_NAME = 'auth.email.send';

export type AuthEmailTemplate =
  | 'account_invitation'
  | 'account_activated'
  | 'password_reset_request'
  | 'password_changed'
  | 'new_device_signin'
  | 'mfa_enabled'
  | 'mfa_disabled'
  | 'recovery_code_used';

export interface AuthEmailJobPayload {
  idempotencyKey: string;
  template: AuthEmailTemplate;
  toEmail: string;
  recipientName: string;
  companyName?: string;
  actionUrl?: string;
  expiresMinutes?: number;
  deviceLabel?: string;
  ipReference?: string;
  requestedAt: string;
}

export interface EmailTransportConfig {
  driver: 'console' | 'smtp';
  host: string;
  port: number;
  user?: string | undefined;
  password?: string | undefined;
  fromAddress: string;
  fromName: string;
}

export function renderAuthEmail(payload: AuthEmailJobPayload): {
  subject: string;
  text: string;
  html: string;
} {
  let subject = 'VATS ERP Security Notification';
  let heading = 'Security Notification';
  let bodyLine = 'A security event occurred on your VATS ERP account.';
  let ctaLabel: string | null = null;

  switch (payload.template) {
    case 'account_invitation':
      subject = `Activate your VATS ERP account${payload.companyName ? ` — ${payload.companyName}` : ''}`;
      heading = 'Account Activation Invitation';
      bodyLine = `You have been provisioned an account in VATS ERP${payload.companyName ? ` for ${payload.companyName}` : ''}. Use the button below to set your password and activate your account.`;
      ctaLabel = 'Activate Account';
      break;
    case 'account_activated':
      subject = 'Your VATS ERP account is now active';
      heading = 'Account Activated';
      bodyLine = `Your VATS ERP account${payload.companyName ? ` for ${payload.companyName}` : ''} has been activated. You may now sign in.`;
      ctaLabel = 'Sign In to VATS ERP';
      break;
    case 'password_reset_request':
      subject = 'VATS ERP Password Reset Request';
      heading = 'Reset Your Password';
      bodyLine = `We received a request to reset your VATS ERP password. This link expires in ${payload.expiresMinutes ?? 15} minutes.`;
      ctaLabel = 'Reset Password';
      break;
    case 'password_changed':
      subject = 'Your VATS ERP password was changed';
      heading = 'Password Changed';
      bodyLine =
        'Your VATS ERP password was successfully updated. If you did not make this change, contact your administrator immediately.';
      break;
    case 'new_device_signin':
      subject = 'New sign-in to your VATS ERP account';
      heading = 'New Device Sign-In';
      bodyLine = `A sign-in was recorded from ${payload.deviceLabel ?? 'a browser'} (${payload.ipReference ?? 'network unknown'}).`;
      break;
    case 'mfa_enabled':
      subject = 'Multi-factor authentication enabled on VATS ERP';
      heading = 'MFA Enabled';
      bodyLine = 'Authenticator app multi-factor authentication has been enabled on your account.';
      break;
    case 'mfa_disabled':
      subject = 'Multi-factor authentication disabled on VATS ERP';
      heading = 'MFA Disabled';
      bodyLine =
        'Multi-factor authentication has been disabled on your account. Contact your administrator if this was unexpected.';
      break;
    case 'recovery_code_used':
      subject = 'MFA recovery code used on VATS ERP';
      heading = 'Recovery Code Used';
      bodyLine =
        'A single-use MFA recovery code was used to access your account. Consider regenerating your recovery codes in Security Settings.';
      break;
  }

  const ctaHtml =
    ctaLabel && payload.actionUrl
      ? `<p style="margin:24px 0;"><a href="${payload.actionUrl}" style="background:#12365A;color:#FFFFFF;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block;">${ctaLabel}</a></p>`
      : '';

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#F5F7FA;font-family:Inter,Arial,sans-serif;color:#172B3D;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;padding:28px;">
      <div style="font-size:14px;font-weight:700;color:#12365A;letter-spacing:0.04em;">VATS ERP — VATS GROUP</div>
      <h1 style="margin:16px 0 12px;font-size:20px;color:#172B3D;">${heading}</h1>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#172B3D;">Hello ${payload.recipientName},</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#172B3D;">${bodyLine}</p>
      ${ctaHtml}
      <hr style="border:none;border-top:1px solid #E2E8F0;margin:24px 0;" />
      <p style="margin:0;font-size:12px;color:#64748B;">Automated security message from VATS ERP. Do not reply.</p>
    </div>
  </body>
</html>`;

  const text = `${heading}\n\nHello ${payload.recipientName},\n\n${bodyLine}${payload.actionUrl ? `\n\nAction link: ${payload.actionUrl}` : ''}\n\n— VATS ERP Security`;

  return { subject, text, html };
}

export async function processAuthEmailJob(
  transportConfig: EmailTransportConfig,
  logger: AppLogger,
  jobId: string,
  payload: AuthEmailJobPayload,
): Promise<void> {
  const rendered = renderAuthEmail(payload);

  if (transportConfig.driver === 'console') {
    logger.info(
      {
        jobId,
        template: payload.template,
        idempotencyKey: payload.idempotencyKey,
        subject: rendered.subject,
      },
      'Auth email processed via console driver (no external email sent)',
    );
    return;
  }

  const transporter = nodemailer.createTransport({
    host: transportConfig.host,
    port: transportConfig.port,
    secure: false,
    ...(transportConfig.user && transportConfig.password
      ? {
          auth: {
            user: transportConfig.user,
            pass: transportConfig.password,
          },
        }
      : {}),
  });

  await transporter.sendMail({
    from: `"${transportConfig.fromName}" <${transportConfig.fromAddress}>`,
    to: payload.toEmail,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  });

  logger.info(
    {
      jobId,
      template: payload.template,
      idempotencyKey: payload.idempotencyKey,
    },
    'Auth email delivered via SMTP transport',
  );
}
