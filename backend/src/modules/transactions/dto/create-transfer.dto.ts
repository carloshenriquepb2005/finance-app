import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDate,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateTransferDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() sourceAccountId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() destinationAccountId!: string;
  @ApiProperty({ example: '100.00' })
  @Matches(/^\d{1,15}(\.\d{1,4})?$/)
  amount!: string;
  @ApiProperty({ example: 'Nubank para carteira' })
  @IsString()
  @MaxLength(160)
  description!: string;
  @ApiProperty({ example: '2026-09-08' })
  @Type(() => Date)
  @IsDate()
  transactionDate!: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
