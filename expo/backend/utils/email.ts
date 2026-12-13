import { Resend } from "resend";

const apiKey = process.env.RESEND_API_KEY;
if (!apiKey) {
  console.error("[Email] RESEND_API_KEY is not set!");
}
const resend = new Resend(apiKey);

const configuredFrom = process.env.RESEND_FROM_EMAIL;
const fromEmail = configuredFrom
  ? (configuredFrom.includes("<") ? configuredFrom : `KNC Solutions <${configuredFrom}>`)
  : "KNC Solutions <info@kncsolutions.co.uk>";

console.log("[Email] Configured from address:", fromEmail);

export async function sendPasswordResetEmail(
  to: string,
  code: string,
  userName?: string
): Promise<boolean> {
  console.log(`[Email] Sending password reset email to ${to} with code ${code}`);

  try {
    console.log("[Email] Attempting to send via Resend. API key present:", !!apiKey, "From:", fromEmail, "To:", to);

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: "Your KNC Solutions Password Reset Code",
      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f4f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6f8;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:480px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
          <tr>
            <td style="background-color:#1a3a5c;padding:28px 32px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;">KNC Solutions</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 8px;font-size:16px;color:#333;">Hello${userName ? ` ${userName}` : ""},</p>
              <p style="margin:0 0 24px;font-size:15px;color:#555;line-height:1.5;">
                We received a request to reset your password. Use the code below to complete the process. This code expires in <strong>15 minutes</strong>.
              </p>
              <div style="background-color:#f0f4f8;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
                <span style="font-size:36px;font-weight:800;letter-spacing:8px;color:#1a3a5c;">${code}</span>
              </div>
              <p style="margin:0 0 24px;font-size:14px;color:#777;line-height:1.5;">
                If you did not request a password reset, please ignore this email. Your account remains secure.
              </p>
              <hr style="border:none;border-top:1px solid #eee;margin:24px 0;" />
              <p style="margin:0;font-size:12px;color:#aaa;text-align:center;">
                This is an automated message from KNC Solutions. Please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `.trim(),
    });

    if (error) {
      console.error("[Email] Resend API error:", JSON.stringify(error));
      console.error("[Email] Error name:", error.name, "Message:", error.message);

      if (error.message?.includes("verify") || error.message?.includes("domain")) {
        console.error("[Email] Domain verification issue. Using Resend test domain is recommended for development.");
        console.error("[Email] Set RESEND_FROM_EMAIL to a verified email address.");
      }

      return false;
    }

    console.log("[Email] Password reset email sent successfully. ID:", data?.id);
    return true;
  } catch (err: any) {
    console.error("[Email] Failed to send password reset email:", err?.message || err);
    console.error("[Email] Full error:", JSON.stringify(err, null, 2));
    return false;
  }
}
