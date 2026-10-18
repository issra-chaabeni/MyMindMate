import { env } from '../config/env';
import { logger } from '../lib/logger';

export interface SendResult {
  delivered: boolean;
  /** Only populated in non-production console mode, so local flows can be verified. */
  preview?: string;
  reason?: string;
}

interface SendInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

async function sendViaSmtp(input: SendInput): Promise<SendResult> {
  // Imported lazily so that installations without SMTP configured do not pay for it.
  const nodemailer = await import('nodemailer');
  const transporter = nodemailer.createTransport({
    host: env.email.host,
    port: env.email.port,
    secure: env.email.port === 465,
    auth: env.email.user ? { user: env.email.user, pass: env.email.pass } : undefined,
  });

  await transporter.sendMail({
    from: env.email.from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });

  return { delivered: true };
}

async function sendViaConsole(input: SendInput): Promise<SendResult> {
  if (env.isProduction) {
    // Refuse to pretend an email was sent in production.
    return {
      delivered: false,
      reason: 'No email provider is configured (EMAIL_PROVIDER=console). Set SMTP credentials to send real email.',
    };
  }
  logger.info('email (console mode - not actually sent)', { to: input.to, subject: input.subject });
  console.log(`\n--- email preview ---\nTo: ${input.to}\nSubject: ${input.subject}\n\n${input.text}\n---------------------\n`);
  return { delivered: false, preview: input.text, reason: 'EMAIL_PROVIDER=console' };
}

export async function sendEmail(input: SendInput): Promise<SendResult> {
  if (env.email.configured) {
    try {
      return await sendViaSmtp(input);
    } catch (error) {
      logger.error('could not send email', { error: String(error) });
      return { delivered: false, reason: 'The email provider rejected the message.' };
    }
  }
  return sendViaConsole(input);
}

export function passwordResetEmail(name: string, resetUrl: string) {
  const text = [
    `Hello ${name},`,
    '',
    'Someone asked to reset the password for your MindMate AI account.',
    'If that was you, open this link to choose a new password:',
    '',
    resetUrl,
    '',
    `The link expires in ${env.email.resetTokenTtlMinutes} minutes and can only be used once.`,
    '',
    'If you did not ask for this, you can safely ignore this message - your password has not changed.',
    '',
    'Take care,',
    'MindMate AI',
  ].join('\n');

  return {
    subject: 'Reset your MindMate AI password',
    text,
    html: `<p>Hello ${escapeHtml(name)},</p>
<p>Someone asked to reset the password for your MindMate AI account. If that was you, open the link below to choose a new password.</p>
<p><a href="${escapeHtml(resetUrl)}">Choose a new password</a></p>
<p>The link expires in ${env.email.resetTokenTtlMinutes} minutes and can only be used once.</p>
<p>If you did not ask for this, you can safely ignore this message - your password has not changed.</p>
<p>Take care,<br />MindMate AI</p>`,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}
