import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class EmailOnlyDto {
  @ApiProperty({ example: 'buyer@company.ru' })
  @IsEmail()
  email: string;
}

export class TokenDto {
  @ApiProperty({ description: 'One-time token from the email link' })
  @IsString()
  @MinLength(16)
  token: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  token: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  newPassword: string;
}
