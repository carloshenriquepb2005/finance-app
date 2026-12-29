import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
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
  UpdateCreditCardDto,
  UpdateInstallmentPurchaseDto,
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
  @Patch(':id')
  @ApiOperation({
    summary:
      'Edit an owned card; new closing and due days apply to future invoices',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCreditCardDto,
  ) {
    return this.service.update(user.id, id, dto);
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
  @Patch('purchases/:installmentId')
  @ApiOperation({
    summary: 'Edit a card purchase and rebuild its installments',
  })
  updatePurchase(
    @CurrentUser() user: AuthenticatedUser,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Body() dto: UpdateInstallmentPurchaseDto,
  ) {
    return this.service.updatePurchase(user.id, installmentId, dto);
  }
  @Delete('purchases/:installmentId')
  @ApiOperation({ summary: 'Delete a card purchase and all its installments' })
  removePurchase(
    @CurrentUser() user: AuthenticatedUser,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
  ) {
    return this.service.removePurchase(user.id, installmentId);
  }
  @Delete('invoices/:id/payment')
  @ApiOperation({ summary: 'Undo an invoice payment and refund the account' })
  undoPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.undoInvoicePayment(user.id, id);
  }
  @Post('invoices/:id/pay') pay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayInvoiceDto,
  ) {
    return this.service.payInvoice(user.id, id, dto);
  }
}
