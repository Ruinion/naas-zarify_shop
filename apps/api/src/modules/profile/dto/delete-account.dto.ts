import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { DeleteAccountDto as DeleteAccountBody } from '@zarify/shared-types';

/** POST /profile/delete-account: the current password confirms the deletion. */
export class DeleteAccountDto implements DeleteAccountBody {
  @ApiProperty({ example: 'MyPass123' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password: string;
}
