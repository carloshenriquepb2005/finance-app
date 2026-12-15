import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class VerifySubscriptionDto {
  @ApiProperty({ enum: ['finora_premium_monthly', 'finora_premium_yearly'] })
  @IsIn(['finora_premium_monthly', 'finora_premium_yearly'])
  productId!: string;

  @ApiProperty({
    description: 'Opaque Google Play purchase token; sent only over TLS.',
  })
  @IsString()
  @MinLength(20)
  @MaxLength(4096)
  purchaseToken!: string;
}
