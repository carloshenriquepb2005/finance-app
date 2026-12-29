import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { TransactionQueryDto } from './dto/transaction-query.dto.js';
import { UpdateTransactionDto } from './dto/update-transaction.dto.js';
import { TransactionsService } from './transactions.service.js';

@ApiTags('transactions')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly service: TransactionsService) {}
  @Get()
  @ApiOperation({
    summary: 'Search and cursor-paginate transactions',
    description:
      'With `from`, the last page also returns `previousMonth` ("YYYY-MM"): the closest earlier month with entries for the same filters, or null.',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: TransactionQueryDto,
  ) {
    return this.service.list(user.id, query);
  }
  @Get('awaiting-confirmation')
  @ApiOperation({
    summary:
      'Pending ("Vou pagar") transactions whose due date has come, to confirm as paid or cancel',
  })
  @ApiQuery({
    name: 'today',
    required: false,
    example: '2026-12-24',
    description: "The user's local date (YYYY-MM-DD).",
  })
  awaitingConfirmation(
    @CurrentUser() user: AuthenticatedUser,
    @Query('today') today?: string,
  ) {
    return this.service.awaitingConfirmation(user.id, today);
  }
  @Get(':id') get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getVisible(user.id, id);
  }
  @Post() create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTransactionDto,
  ) {
    return this.service.create(user.id, dto);
  }
  @Post(':id/duplicate') duplicate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.duplicate(user.id, id);
  }
  @Patch(':id')
  @ApiOperation({
    summary:
      'Edit an entry; for a transfer, changes amount, date, description or notes of all its halves',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTransactionDto,
  ) {
    return this.service.update(user.id, id, dto);
  }
  @Delete(':id')
  @ApiOperation({
    summary:
      'Delete any entry: a transfer goes with both halves, a card purchase with all its installments, and an invoice payment is undone',
  })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(user.id, id);
  }
}
