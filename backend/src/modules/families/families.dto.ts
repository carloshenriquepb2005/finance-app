import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { FamilyRole } from '../../generated/prisma/enums.js';

export class FamilyNameDto {
  @ApiProperty({ example: 'Família Silva' })
  @IsString()
  @Length(2, 80)
  name!: string;
}

export class InviteTokenDto {
  @ApiProperty() @IsString() @Length(16, 128) token!: string;
}

export class UpdateMemberDto {
  @ApiProperty({ enum: FamilyRole }) @IsEnum(FamilyRole) role!: FamilyRole;
}

export class SetSharesDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() accountId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() creditCardId?: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  memberIds!: string[];
}
