import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { ScopeQueryDto } from '../../common/access/scope-query.dto.js';

export class MonthlySheetQueryDto extends ScopeQueryDto {
  @ApiProperty({ example: '2026-12', description: 'Month as YYYY-MM.' })
  @Matches(/^[0-9]{4}-(0[1-9]|1[0-2])$/, {
    message: 'Informe o mês no formato AAAA-MM.',
  })
  month!: string;
}
