import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsHexColor,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { CategoryType } from '../../../generated/prisma/enums.js';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Pets' })
  @IsString()
  @Length(2, 60)
  name!: string;

  @ApiProperty({ enum: CategoryType })
  @IsEnum(CategoryType)
  type!: CategoryType;

  @ApiProperty({ example: 'paw' })
  @IsString()
  @MaxLength(40)
  icon!: string;

  @ApiProperty({ example: '#5B5CE2' })
  @IsHexColor()
  color!: string;
}
