import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: 'OldPass123' })
  @IsString()
  currentPassword: string;

  @ApiProperty({ example: 'NewPass456', description: 'Min 8 chars, letters + digits' })
  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[A-Za-zА-Яа-я])(?=.*\d).+$/, {
    message: 'Password must contain at least one letter and one digit',
  })
  newPassword: string;

  @ApiProperty({ example: 'NewPass456' })
  @IsString()
  confirmPassword: string;
}
