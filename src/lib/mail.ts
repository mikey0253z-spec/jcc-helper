import nodemailer from 'nodemailer';

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendOtpMail(to: string, code: string): Promise<boolean> {
  if (!isMailConfigured()) return false;
  const port = Number(process.env.SMTP_PORT || 465);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: '铲奕局登录验证码',
    text: `你的铲奕局登录验证码是 ${code}，10 分钟内有效。若你不是本人操作，请忽略这封邮件。`,
    html: `<div style="font-family:Arial,'Microsoft YaHei',sans-serif;color:#13231f;line-height:1.7">
      <h2 style="margin:0 0 12px">铲奕局 · 登录验证码</h2>
      <p>你的验证码是：</p>
      <p style="font-size:32px;font-weight:800;letter-spacing:6px;color:#0e7a68">${code}</p>
      <p style="color:#6f7972">10 分钟内有效。若你不是本人操作，请忽略这封邮件。</p>
      <p style="color:#9aa39d;font-size:12px">铲奕局是玩家自制的非官方工具，与腾讯及《金铲铲之战》官方无关。</p>
    </div>`,
  });
  return true;
}
