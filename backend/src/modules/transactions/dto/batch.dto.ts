import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TransactionStatus } from '../../../generated/prisma/enums.js';
import { CalendarDate } from '../../../common/validation/calendar-date.js';
import { IsPositiveMoney } from '../../../common/validation/money.js';

export const BATCH_MAX_ITEMS = 100;

export class BatchTransactionItemDto {
  @ApiProperty({ enum: ['EXPENSE', 'INCOME'] })
  @IsIn(['EXPENSE', 'INCOME'])
  kind!: 'EXPENSE' | 'INCOME';
  @ApiProperty({ format: 'uuid' }) @IsUUID() accountId!: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;
  @ApiProperty({ example: '182.40' }) @IsPositiveMoney() amount!: string;
  @ApiProperty() @IsString() @MaxLength(160) description!: string;
  @ApiProperty({ example: '2026-12-05' })
  @CalendarDate()
  transactionDate!: Date;
  @ApiPropertyOptional({ enum: TransactionStatus })
  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;
}

export class BatchCardPurchaseItemDto {
  @ApiProperty({ enum: ['CARD_PURCHASE'] })
  @IsIn(['CARD_PURCHASE'])
  kind!: 'CARD_PURCHASE';
  @ApiProperty({ format: 'uuid' }) @IsUUID() creditCardId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() categoryId!: string;
  @ApiProperty({ example: '480.00' })
  @IsPositiveMoney(2)
  totalAmount!: string;
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(48)
  installmentCount?: number;
  @ApiProperty({ maxLength: 150 })
  @IsString()
  @MaxLength(150)
  description!: string;
  @ApiProperty({ example: '2026-12-05' })
  @CalendarDate()
  purchaseDate!: Date;
}

export class BatchSavingItemDto {
  @ApiProperty({ enum: ['SAVING'] }) @IsIn(['SAVING']) kind!: 'SAVING';
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Leave it out when the money did not leave a known account.',
  })
  @IsOptional()
  @IsUUID()
  sourceAccountId?: string;
  @ApiProperty({
    format: 'uuid',
    description: 'Must be a SAVINGS or INVESTMENT account.',
  })
  @IsUUID()
  destinationAccountId!: string;
  @ApiProperty({ example: '300.00' }) @IsPositiveMoney() amount!: string;
  @ApiProperty({ example: '2026-12-05' })
  @CalendarDate()
  transactionDate!: Date;
  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  description?: string;
}

export type BatchItemDto =
  BatchTransactionItemDto | BatchCardPurchaseItemDto | BatchSavingItemDto;

export class BatchRequestDto {
  @ApiProperty({
    description: `Up to ${BATCH_MAX_ITEMS} items. All are saved, or none.`,
    type: 'array',
    items: {
      oneOf: [
        { $ref: '#/components/schemas/BatchTransactionItemDto' },
        { $ref: '#/components/schemas/BatchCardPurchaseItemDto' },
        { $ref: '#/components/schemas/BatchSavingItemDto' },
      ],
    },
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BATCH_MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => BatchTransactionItemDto, {
    keepDiscriminatorProperty: true,
    discriminator: {
      property: 'kind',
      subTypes: [
        { value: BatchTransactionItemDto, name: 'EXPENSE' },
        { value: BatchTransactionItemDto, name: 'INCOME' },
        { value: BatchCardPurchaseItemDto, name: 'CARD_PURCHASE' },
        { value: BatchSavingItemDto, name: 'SAVING' },
      ],
    },
  })
  items!: BatchItemDto[];
}
