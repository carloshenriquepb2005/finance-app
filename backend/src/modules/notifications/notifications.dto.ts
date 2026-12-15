import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() bills?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() budgets?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() goals?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() subscriptions?: boolean;
  @ApiPropertyOptional({ minimum: 0, maximum: 23 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  preferredHour?: number;
}

export class DeviceTokenDto {
  @ApiProperty()
  @IsString()
  @MaxLength(4096)
  token!: string;

  @ApiProperty({ enum: ['android', 'ios'] })
  @IsIn(['android', 'ios'])
  platform!: 'android' | 'ios';
}
