import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { ContributeGoalDto, CreateGoalDto } from './goals.dto.js';
import { GoalsService } from './goals.service.js';
@ApiTags('financial-goals')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('financial-goals')
export class GoalsController {
  constructor(private readonly service: GoalsService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser) {
    return this.service.list(user.id);
  }
  @Post() create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateGoalDto,
  ) {
    return this.service.create(user.id, dto);
  }
  @Post(':id/contributions') contribute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ContributeGoalDto,
  ) {
    return this.service.contribute(user.id, id, dto);
  }
}
