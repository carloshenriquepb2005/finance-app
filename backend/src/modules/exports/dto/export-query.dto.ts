import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { ScopeQueryDto } from '../../../common/access/scope-query.dto.js';
import { CalendarDate } from '../../../common/validation/calendar-date.js';

/** Period and filters of an export. Filters only narrow what the caller can read. */
export class ExportQueryDto extends ScopeQueryDto {
  @ApiProperty({ example: '2026-12-01', description: 'First day, inclusive.' })
  @CalendarDate()
  from!: Date;

  @ApiProperty({ example: '2026-12-31', description: 'Last day, inclusive.' })
  @CalendarDate()
  to!: Date;

  @ApiPropertyOptional({ enum: ['INCOME', 'EXPENSE'] })
  @IsOptional()
  @IsIn(['INCOME', 'EXPENSE'])
  type?: 'INCOME' | 'EXPENSE';

  @ApiPropertyOptional({ enum: ['PAID', 'PENDING'] })
  @IsOptional()
  @IsIn(['PAID', 'PENDING'])
  status?: 'PAID' | 'PENDING';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  creditCardId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;
}
