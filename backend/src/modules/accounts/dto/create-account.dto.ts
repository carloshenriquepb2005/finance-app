import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsHexColor,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { AccountType } from '../../../generated/prisma/enums.js';

export class CreateAccountDto {
  @ApiProperty({ example: 'Conta principal' })
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiProperty({ enum: AccountType, example: AccountType.CHECKING })
  @IsEnum(AccountType)
  type!: AccountType;

  @ApiProperty({
    example: '1500.00',
    description: 'Decimal string, never a float.',
  })
  @Matches(/^-?\d{1,15}(\.\d{1,4})?$/)
  initialBalance!: string;

  @ApiPropertyOptional({ default: 'BRL' })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @ApiPropertyOptional({ example: 'Nubank' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  institution?: string;

  @ApiPropertyOptional({ example: '#5B5CE2' })
  @IsOptional()
  @IsHexColor()
  color?: string;

  @ApiPropertyOptional({ example: 'wallet' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  icon?: string;
}
