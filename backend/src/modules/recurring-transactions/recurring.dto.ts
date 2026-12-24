import { IsPositiveMoney } from '../../common/validation/money.js';
import { CalendarDate } from '../../common/validation/calendar-date.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Frequency, TransactionType } from '../../generated/prisma/enums.js';
export class CreateRecurringDto {
  @ApiProperty() @IsUUID() accountId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiProperty({ enum: [TransactionType.INCOME, TransactionType.EXPENSE] })
  @IsEnum(TransactionType)
  type!: TransactionType;
  @ApiProperty() @IsPositiveMoney() amount!: string;
  @ApiProperty() @IsString() @MaxLength(160) description!: string;
  @ApiProperty({ enum: Frequency }) @IsEnum(Frequency) frequency!: Frequency;
  @ApiPropertyOptional({ default: 1 }) @IsInt() @Min(1) @Max(365) interval = 1;
  @ApiProperty() @CalendarDate() nextRunAt!: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @CalendarDate()
  endDate?: Date;
}
