import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { FamiliesService } from './families.service.js';
import {
  FamilyNameDto,
  InviteTokenDto,
  SetSharesDto,
  UpdateMemberDto,
} from './families.dto.js';

@ApiTags('families')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('families')
export class FamiliesController {
  constructor(private readonly service: FamiliesService) {}
  @Get('me') mine(@CurrentUser() user: AuthenticatedUser) {
    return this.service.mine(user.id);
  }
  @Post() create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: FamilyNameDto,
  ) {
    return this.service.create(user.id, dto.name);
  }
  @Patch('me') rename(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: FamilyNameDto,
  ) {
    return this.service.rename(user.id, dto.name);
  }
  @Get('me/invites') invites(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listInvites(user.id);
  }
  @Post('me/invites') invite(@CurrentUser() user: AuthenticatedUser) {
    return this.service.createInvite(user.id);
  }
  @Delete('me/invites/:id') revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.revokeInvite(user.id, id);
  }
  @Post('invites/preview') preview(@Body() dto: InviteTokenDto) {
    return this.service.previewInvite(dto.token);
  }
  @Post('invites/accept') accept(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: InviteTokenDto,
  ) {
    return this.service.acceptInvite(user.id, dto.token);
  }
  @Patch('me/members/:id') updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.service.updateMember(user.id, id, dto.role);
  }
  @Delete('me/members/:id') removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.removeMember(user.id, id);
  }
  @Post('me/leave') leave(@CurrentUser() user: AuthenticatedUser) {
    return this.service.leave(user.id);
  }
  @Get('me/shares') shares(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listShares(user.id);
  }
  @Put('me/shares') setShares(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SetSharesDto,
  ) {
    return this.service.setShares(user.id, dto);
  }
}
