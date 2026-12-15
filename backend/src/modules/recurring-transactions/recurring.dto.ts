import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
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
  @ApiProperty() @Matches(/^\d{1,15}(\.\d{1,4})?$/) amount!: string;
  @ApiProperty() @IsString() @MaxLength(160) description!: string;
  @ApiProperty({ enum: Frequency }) @IsEnum(Frequency) frequency!: Frequency;
  @ApiPropertyOptional({ default: 1 }) @IsInt() @Min(1) @Max(365) interval = 1;
  @ApiProperty() @Type(() => Date) @IsDate() nextRunAt!: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date;
}
