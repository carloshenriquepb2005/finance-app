import { IsPositiveMoney } from '../../../common/validation/money.js';
import { CalendarDate } from '../../../common/validation/calendar-date.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateTransferDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Where the money came from. Leave it out for savings without an origin: only the destination balance changes, and it must be a SAVINGS or INVESTMENT account.',
  })
  @IsOptional()
  @IsUUID()
  sourceAccountId?: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() destinationAccountId!: string;
  @ApiProperty({ example: '100.00' })
  @IsPositiveMoney()
  amount!: string;
  @ApiProperty({ example: 'Nubank para carteira' })
  @IsString()
  @MaxLength(160)
  description!: string;
  @ApiProperty({ example: '2026-09-08' })
  @CalendarDate()
  transactionDate!: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
