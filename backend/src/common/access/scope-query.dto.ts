import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { ViewScope } from './access.js';

export class ScopeQueryDto {
  @ApiPropertyOptional({ enum: ['mine', 'family'], default: 'mine' })
  @IsOptional()
  @IsIn(['mine', 'family'])
  scope?: ViewScope;
}
