import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { DeleteAccountDto, UpdateProfileDto } from './profiles.dto.js';
import { ProfilesService } from './profiles.service.js';
@ApiTags('profile')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('profile')
export class ProfilesController {
  constructor(private readonly service: ProfilesService) {}
  @Get() get(@CurrentUser() user: AuthenticatedUser) {
    return this.service.get(user.id);
  }
  @Patch() update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.service.update(user.id, dto);
  }
  @Delete()
  @ApiOperation({
    summary:
      'Permanently delete identity and owned data after strong confirmation',
  })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Body() _dto: DeleteAccountDto,
  ) {
    void _dto;
    return this.service.deleteAccount(user.id);
  }
}
