import nodemailer from 'nodemailer';

export async function sendVerificationEmail(to: string, displayName: string, code: string) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.EMAIL_FROM || 'MyMoney <no-reply@mymoney.local>';

  if (!host || !user || !pass) {
    console.log('====================================================');
    console.log(`[DEV EMAIL] Verification code for ${to} (${displayName}): ${code}`);
    console.log('Configure SMTP_USER and SMTP_PASS in server/.env to send real emails.');
    console.log('====================================================');
    return;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to,
    subject: 'Verify your MyMoney account',
    text: `Hi ${displayName},\n\nYour MyMoney verification code is: ${code}\n\nThis code expires in 15 minutes.\n`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #efefef; border-radius: 16px;">
        <h2 style="margin: 0 0 8px; color: #181a1a;">Verify your MyMoney account</h2>
        <p style="color: #6e7378; font-size: 14px; line-height: 1.5;">
          Hi ${displayName}, enter this 6-digit code in the app to verify your email address:
        </p>
        <div style="margin: 20px 0; padding: 16px; background: #e5f2ea; border-radius: 12px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #3b6e52;">
          ${code}
        </div>
        <p style="color: #8e949a; font-size: 12px;">
          This code expires in 15 minutes. If you didn't request this, you can safely ignore this email.
        </p>
      </div>
    `,
  });
}
