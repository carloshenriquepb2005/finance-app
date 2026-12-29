import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsIn,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  TransactionStatus,
  TransactionType,
} from '../../../generated/prisma/enums.js';

import { ScopeQueryDto } from '../../../common/access/scope-query.dto.js';

export class TransactionQueryDto extends ScopeQueryDto {
  /** Narrows the result to one family member; never widens visibility. */
  @IsOptional() @IsUUID() ownerId?: string;
  @IsOptional() @IsUUID() creditCardId?: string;
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsEnum(TransactionType) type?: TransactionType;
  /** Same rule as "Guardado" in the monthly sheet. */
  @ApiPropertyOptional({
    enum: ['SAVING'],
    description:
      'SAVING: money put into savings or investment accounts, one line each.',
  })
  @IsOptional()
  @IsIn(['SAVING'])
  kind?: 'SAVING';
  @IsOptional() @IsEnum(TransactionStatus) status?: TransactionStatus;
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
  @IsOptional() @IsNumberString() minAmount?: string;
  @IsOptional() @IsNumberString() maxAmount?: string;
  @IsOptional() @IsUUID() cursor?: string;
}
