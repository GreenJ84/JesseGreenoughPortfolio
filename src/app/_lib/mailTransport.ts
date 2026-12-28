import 'server-only';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

export function mailTransportOptions(user: string, pass: string): SMTPTransport.Options {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return { service: 'gmail', auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 };
  if (!/^[A-Za-z0-9.-]{1,253}$/.test(host) || host.startsWith('.') || host.endsWith('.')) throw new Error('Invalid SMTP_HOST');
  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SMTP_PORT');
  return { host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 };
}
