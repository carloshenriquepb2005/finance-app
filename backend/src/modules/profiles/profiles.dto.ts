import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
export class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{3}$/) currency?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  timezone?: string;
  @ApiPropertyOptional({ enum: ['LIGHT', 'DARK', 'SYSTEM'] })
  @IsOptional()
  @IsIn(['LIGHT', 'DARK', 'SYSTEM'])
  theme?: string;
}
export class DeleteAccountDto {
  @ApiProperty({ example: 'EXCLUIR' })
  @IsIn(['EXCLUIR'])
  confirmation!: 'EXCLUIR';
}
