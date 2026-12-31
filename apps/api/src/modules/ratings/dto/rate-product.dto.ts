import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import { RATING_MAX, RATING_MIN, type RateProductDto as RateProductBody } from '@zarify/shared-types';

export class RateProductDto implements RateProductBody {
  @ApiProperty({ minimum: RATING_MIN, maximum: RATING_MAX, example: 5, description: 'Whole stars, 1–5' })
  @IsInt()
  @Min(RATING_MIN)
  @Max(RATING_MAX)
  value: number;
}
