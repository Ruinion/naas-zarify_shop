import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Иван Петров' })
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional({ example: 'ООО «Оптторг»' })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional({ example: '+79001234567' })
  @IsOptional()
  @IsString()
  @Matches(/^\+?[\d\s\-()]+$/, { message: 'Invalid phone number format' })
  phone?: string;

  @ApiPropertyOptional({ example: 'buyer@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '7712345678', description: 'Tax ID (ИНН)' })
  @IsOptional()
  @IsString()
  inn?: string;

  @ApiPropertyOptional({ example: '771201001', description: 'Tax registration code (КПП)' })
  @IsOptional()
  @IsString()
  kpp?: string;

  @ApiPropertyOptional({ example: 'ООО «Оптторг»', description: 'Legal entity name' })
  @IsOptional()
  @IsString()
  legalName?: string;
}
