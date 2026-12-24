import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import {
  ConfirmStatementBatchDto,
  ConfirmStatementLineDto,
  UploadStatementDto,
} from './statement-imports.dto.js';
import { StatementImportsService } from './statement-imports.service.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

@ApiTags('statement-imports')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('statement-imports')
export class StatementImportsController {
  constructor(private readonly service: StatementImportsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Upload an OFX, CSV or PDF bank statement (max 5 MB); lines are queued for review',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'accountId'],
      properties: {
        file: { type: 'string', format: 'binary' },
        accountId: { type: 'string', format: 'uuid' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_BYTES, files: 1 },
    }),
  )
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UploadStatementDto,
    @UploadedFile() file?: { originalname: string; buffer: Buffer },
  ) {
    if (!file) throw new BadRequestException('Envie o arquivo do extrato.');
    return this.service.upload(user.id, dto.accountId, file);
  }

  @Get() list(@CurrentUser() user: AuthenticatedUser) {
    return this.service.list(user.id);
  }

  @Get(':id') get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(user.id, id);
  }

  @Post(':id/lines/:lineId/confirm')
  @ApiOperation({ summary: 'Save what this statement line is, right away' })
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @Body() dto: ConfirmStatementLineDto,
  ) {
    return this.service.confirm(user.id, id, lineId, dto);
  }

  @Post(':id/confirm-batch')
  @ApiOperation({
    summary:
      'Approve many reviewed statement lines at once, in one database transaction',
  })
  confirmBatch(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmStatementBatchDto,
  ) {
    return this.service.confirmBatch(user.id, id, dto.items);
  }

  @Post(':id/lines/:lineId/skip') skip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
  ) {
    return this.service.skip(user.id, id, lineId);
  }

  @Post(':id/lines/:lineId/undo') undo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
  ) {
    return this.service.undo(user.id, id, lineId);
  }

  @Delete(':id') discard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.discard(user.id, id);
  }
}
