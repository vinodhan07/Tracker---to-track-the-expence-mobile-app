import nodemailer from 'nodemailer';

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!user || !pass) {
    throw new Error(
      'SMTP is not configured. Set SMTP_USER and SMTP_PASS (Gmail App Password) in server/.env to send OTP emails.'
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function verifySmtpConnection(): Promise<void> {
  try {
    const transporter = createTransporter();
    await transporter.verify();
    console.log(`[SMTP] Ready to send OTP emails as ${process.env.SMTP_USER}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[SMTP WARN] ${msg}`);
  }
}

export async function sendVerificationEmail(to: string, displayName: string, code: string) {
  const transporter = createTransporter();
  const from = process.env.EMAIL_FROM?.trim() || `"MyMoney" <${process.env.SMTP_USER}>`;

  await transporter.sendMail({
    from,
    to,
    subject: 'Your MyMoney Verification OTP',
    text: `Hi ${displayName},\n\nYour MyMoney verification OTP is: ${code}\n\nThis code expires in 15 minutes.\n`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #efefef; border-radius: 16px;">
        <h2 style="margin: 0 0 8px; color: #181a1a;">Verify your MyMoney account</h2>
        <p style="color: #6e7378; font-size: 14px; line-height: 1.5;">
          Hi ${displayName}, enter this 6-digit OTP in the app to verify your email address:
        </p>
        <div style="margin: 20px 0; padding: 16px; background: #e5f2ea; border-radius: 12px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #3b6e52;">
          ${code}
        </div>
        <p style="color: #8e949a; font-size: 12px;">
          This OTP expires in 15 minutes. If you didn't request this, you can safely ignore this email.
        </p>
      </div>
    `,
  });
}
