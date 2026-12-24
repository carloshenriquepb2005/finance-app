import { PartialType, PickType } from '@nestjs/swagger';
import { CreateTransferDto } from './create-transfer.dto.js';

/** What can change in a transfer: how much, when and its words. */
export class UpdateTransferDto extends PartialType(
  PickType(CreateTransferDto, [
    'amount',
    'description',
    'transactionDate',
    'notes',
  ] as const),
) {}
