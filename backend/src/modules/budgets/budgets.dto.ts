import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsDate, IsInt, IsUUID, Matches, Max, Min } from 'class-validator';

export class CreateBudgetDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() categoryId!: string;
  @ApiProperty({ example: '2026-09-01' })
  @Type(() => Date)
  @IsDate()
  month!: Date;
  @ApiProperty({ example: '800.00' })
  @Matches(/^\d{1,15}(\.\d{1,4})?$/)
  limit!: string;
  @ApiPropertyOptional({ default: 80 }) @IsInt() @Min(1) @Max(100) alertAt = 80;
}
export class UpdateBudgetDto extends PartialType(CreateBudgetDto) {}
