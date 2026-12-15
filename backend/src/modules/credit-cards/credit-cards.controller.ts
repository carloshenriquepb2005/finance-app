import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { ScopeQueryDto } from '../../common/access/scope-query.dto.js';
import { CreditCardsService } from './credit-cards.service.js';
import {
  CreateCreditCardDto,
  CreateInstallmentPurchaseDto,
  PayInvoiceDto,
} from './credit-cards.dto.js';

@ApiTags('credit-cards')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('credit-cards')
export class CreditCardsController {
  constructor(private readonly service: CreditCardsService) {}
  @Get() list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ScopeQueryDto = {},
  ) {
    return this.service.list(user.id, query.scope ?? 'mine');
  }
  @Get(':id') get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(user.id, id);
  }
  @Post() create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCreditCardDto,
  ) {
    return this.service.create(user.id, dto);
  }
  @Post(':id/purchases')
  @ApiOperation({
    summary: 'Create one or many exact installments in future invoices',
  })
  purchase(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateInstallmentPurchaseDto,
  ) {
    return this.service.addPurchase(user.id, id, dto);
  }
  @Post('invoices/:id/pay') pay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayInvoiceDto,
  ) {
    return this.service.payInvoice(user.id, id, dto);
  }
}
