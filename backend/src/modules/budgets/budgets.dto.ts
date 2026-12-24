import { IsPositiveMoney } from '../../common/validation/money.js';
import { CalendarDate } from '../../common/validation/calendar-date.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class CreateBudgetDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() categoryId!: string;
  @ApiProperty({ example: '2026-09-01' })
  @CalendarDate()
  month!: Date;
  @ApiProperty({ example: '800.00' })
  @IsPositiveMoney()
  limit!: string;
  @ApiPropertyOptional({ default: 80 }) @IsInt() @Min(1) @Max(100) alertAt = 80;
}
/** Standalone on purpose: PartialType would copy the alertAt default (80). */
export class UpdateBudgetDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;
  @ApiPropertyOptional({ example: '2026-09-01' })
  @IsOptional()
  @CalendarDate()
  month?: Date;
  @ApiPropertyOptional({ example: '800.00' })
  @IsOptional()
  @IsPositiveMoney()
  limit?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  alertAt?: number;
}
