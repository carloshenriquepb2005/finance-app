import { IsPositiveMoney } from '../../common/validation/money.js';
import { CalendarDate } from '../../common/validation/calendar-date.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PartialType } from '@nestjs/swagger';
import {
  IsHexColor,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
export class CreateCreditCardDto {
  @ApiProperty() @IsString() @Length(2, 80) name!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  brand?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}$/)
  lastFourDigits?: string;
  @ApiProperty({ example: '8000.00' })
  @IsPositiveMoney(2)
  limit!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(31) closingDay!: number;
  @ApiProperty() @IsInt() @Min(1) @Max(31) dueDay!: number;
  @ApiPropertyOptional() @IsOptional() @IsHexColor() color?: string;
}
export class UpdateCreditCardDto extends PartialType(CreateCreditCardDto) {}
export class CreateInstallmentPurchaseDto {
  @ApiProperty() @IsUUID() categoryId!: string;
  @ApiProperty({ maxLength: 150 })
  @IsString()
  @MaxLength(150)
  description!: string;
  @ApiProperty({ example: '4800.00' })
  @IsPositiveMoney(2)
  totalAmount!: string;
  @ApiProperty({ default: 1 })
  @IsInt()
  @Min(1)
  @Max(48)
  installmentCount!: number;
  @ApiProperty() @CalendarDate() purchaseDate!: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
export class PayInvoiceDto {
  @ApiProperty() @IsUUID() accountId!: string;
}

export class UpdateInstallmentPurchaseDto extends PartialType(
  CreateInstallmentPurchaseDto,
) {}
