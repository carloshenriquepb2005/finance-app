import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDate,
  IsHexColor,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
export class CreateGoalDto {
  @ApiProperty() @IsString() @MaxLength(100) name!: string;
  @ApiProperty({ example: '15000.00' })
  @Matches(/^\d{1,15}(\.\d{1,4})?$/)
  targetAmount!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  targetDate?: Date;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) icon?: string;
  @ApiPropertyOptional() @IsOptional() @IsHexColor() color?: string;
}
export class ContributeGoalDto {
  @ApiProperty({ example: '250.00' })
  @Matches(/^\d{1,15}(\.\d{1,4})?$/)
  amount!: string;
  @ApiProperty() @Type(() => Date) @IsDate() date!: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
