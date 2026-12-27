
export class ChangeEmailTemplate {
  private static escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };

      return entities[character];
    });
  }

  static generate(
    firstName: string,
    otp: string,
    expirationMinutes: number,
  ): string {
    const safeFirstName = this.escapeHtml(firstName);
    const safeOtp = this.escapeHtml(otp);

    return `
      <!DOCTYPE html>
      <html>
        <body style="font-family: Arial, sans-serif; background-color: #f4f4f4; padding: 30px;">
          <div style="max-width: 500px; margin: auto; background: #ffffff; padding: 30px; border-radius: 8px;">
            <h2 style="color: #222;">Confirm Your New Email Address</h2>

            <p>Hello ${safeFirstName},</p>

            <p>We received a request to change the email address associated with your account.</p>

            <p>Use the verification code below to confirm your new email address.</p>

            <div style="text-align: center; margin: 30px 0;">
              <h1 style="letter-spacing: 8px; color: #2563eb;">
                ${safeOtp}
              </h1>
            </div>

            <p>This code expires in ${expirationMinutes} minutes.</p>

            <p>If you did not request this change, please ignore this email and secure your account.</p>

            <p>Regards,<br />E-commerce Support Team</p>
          </div>
        </body>
      </html>
    `;
  }
}
