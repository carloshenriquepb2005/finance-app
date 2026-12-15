import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDate,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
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
  @Matches(/^\d{1,15}(\.\d{1,4})?$/)
  amount!: string;

  @ApiProperty({ example: 'Supermercado' })
  @IsString()
  @MaxLength(160)
  description!: string;

  @ApiProperty({ example: '2026-09-08' })
  @Type(() => Date)
  @IsDate()
  transactionDate!: Date;

  @ApiPropertyOptional({ example: '2026-09-10' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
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
