import { Injectable, Logger } from '@nestjs/common';

/**
 * Outbound mail hook. Today it only logs; wire SMTP / a provider later by
 * replacing the body of these methods (same signatures).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async sendVerificationEmail(to: string, verifyUrl: string): Promise<void> {
    this.logger.log(`[mail stub] verification → ${to} | ${verifyUrl}`);
  }

  async sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
    this.logger.log(`[mail stub] password reset → ${to} | ${resetUrl}`);
  }
}
