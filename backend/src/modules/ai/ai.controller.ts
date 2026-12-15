import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, IsUUID, Length, Matches } from 'class-validator';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { AiService } from './ai.service.js';

export class ParseTextDto {
  @ApiProperty({ example: 'gastei 80 na farmácia e 250 no mercado' })
  @IsString()
  @Length(2, 1000)
  text!: string;

  @ApiProperty({ example: '2026-12-15', description: "The user's local date" })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  today!: string;
}

export class LearnRuleDto {
  @ApiProperty() @IsString() @Length(3, 160) description!: string;
  @ApiProperty() @IsUUID() categoryId!: string;
}

@ApiTags('ai')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly service: AiService) {}

  @Post('parse')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Turn free text into transaction drafts (nothing is saved)',
  })
  parse(@CurrentUser() user: AuthenticatedUser, @Body() dto: ParseTextDto) {
    return this.service.parse(user.id, dto.text, dto.today);
  }

  @Post('rules')
  @ApiOperation({ summary: 'Remember the category chosen for a description' })
  learn(@CurrentUser() user: AuthenticatedUser, @Body() dto: LearnRuleDto) {
    return this.service.learn(user.id, dto.description, dto.categoryId);
  }
}
