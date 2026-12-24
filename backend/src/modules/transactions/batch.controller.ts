import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { BatchService } from './batch.service.js';
import {
  BatchCardPurchaseItemDto,
  BatchRequestDto,
  BatchSavingItemDto,
  BatchTransactionItemDto,
} from './dto/batch.dto.js';

@ApiTags('transactions')
@ApiBearerAuth()
@ApiExtraModels(
  BatchTransactionItemDto,
  BatchCardPurchaseItemDto,
  BatchSavingItemDto,
)
@UseGuards(SupabaseAuthGuard)
@Controller('transactions')
export class BatchController {
  constructor(private readonly service: BatchService) {}
  @Post('batch')
  @ApiOperation({
    summary:
      'Save many expenses, incomes, card purchases and savings at once (atomic)',
  })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: BatchRequestDto) {
    return this.service.create(user.id, dto);
  }
}
