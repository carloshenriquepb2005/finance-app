import { IsPositiveMoney } from '../../common/validation/money.js';
import { CalendarDate } from '../../common/validation/calendar-date.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsHexColor, IsOptional, IsString, MaxLength } from 'class-validator';
export class CreateGoalDto {
  @ApiProperty() @IsString() @MaxLength(100) name!: string;
  @ApiProperty({ example: '15000.00' })
  @IsPositiveMoney()
  targetAmount!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @CalendarDate()
  targetDate?: Date;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) icon?: string;
  @ApiPropertyOptional() @IsOptional() @IsHexColor() color?: string;
}
export class ContributeGoalDto {
  @ApiProperty({ example: '250.00' })
  @IsPositiveMoney()
  amount!: string;
  @ApiProperty() @CalendarDate() date!: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
