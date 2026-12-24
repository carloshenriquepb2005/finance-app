import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { TransactionStatus } from '../../generated/prisma/enums.js';

export class UploadStatementDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Account the statement is from.',
  })
  @IsUUID()
  accountId!: string;
}

export const CONFIRM_ACTIONS = [
  'EXPENSE',
  'INCOME',
  'SAVING',
  'TRANSFER',
  'INVOICE_PAYMENT',
  'MATCH',
] as const;
export type ConfirmAction = (typeof CONFIRM_ACTIONS)[number];

export class ConfirmStatementLineDto {
  @ApiProperty({ enum: CONFIRM_ACTIONS })
  @IsIn(CONFIRM_ACTIONS)
  action!: ConfirmAction;
  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  description?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;
  @ApiPropertyOptional({ enum: TransactionStatus })
  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'SAVING / TRANSFER: the other own account.',
  })
  @IsOptional()
  @IsUUID()
  destinationAccountId?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'INVOICE_PAYMENT only.' })
  @IsOptional()
  @IsUUID()
  invoiceId?: string;
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'MATCH only: the transaction already recorded.',
  })
  @IsOptional()
  @IsUUID()
  matchTransactionId?: string;
  @ApiPropertyOptional({
    description: 'Remember this category for similar descriptions.',
  })
  @IsOptional()
  @IsBoolean()
  learnRule?: boolean;
}

export class ConfirmStatementBatchItemDto extends ConfirmStatementLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  lineId!: string;
}

export class ConfirmStatementBatchDto {
  @ApiProperty({
    type: [ConfirmStatementBatchItemDto],
    description: 'Up to 200 lines. All are saved, or none.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ConfirmStatementBatchItemDto)
  items!: ConfirmStatementBatchItemDto[];
}
