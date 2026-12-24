import { IsPositiveMoney } from '../../../common/validation/money.js';
import { CalendarDate } from '../../../common/validation/calendar-date.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  TransactionStatus,
  TransactionType,
} from '../../../generated/prisma/enums.js';

export class CreateTransactionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  accountId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiProperty({ enum: [TransactionType.INCOME, TransactionType.EXPENSE] })
  @IsEnum(TransactionType)
  type!: TransactionType;

  @ApiProperty({ example: '182.40' })
  @IsPositiveMoney()
  amount!: string;

  @ApiProperty({ example: 'Supermercado' })
  @IsString()
  @MaxLength(160)
  description!: string;

  @ApiProperty({ example: '2026-09-08' })
  @CalendarDate()
  transactionDate!: Date;

  @ApiPropertyOptional({ example: '2026-09-10' })
  @IsOptional()
  @CalendarDate()
  dueDate?: Date;

  @ApiPropertyOptional({
    enum: TransactionStatus,
    default: TransactionStatus.PAID,
  })
  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
