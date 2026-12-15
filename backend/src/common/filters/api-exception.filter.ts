import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const raw =
      exception instanceof HttpException ? exception.getResponse() : null;
    const message =
      typeof raw === 'object' && raw && 'message' in raw
        ? (raw as { message: string | string[] }).message
        : status === 500
          ? 'Não conseguimos processar sua solicitação agora.'
          : 'Solicitação inválida.';

    response.status(status).json({
      statusCode: status,
      code:
        exception instanceof HttpException
          ? exception.name.toUpperCase()
          : 'INTERNAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
      path: request.originalUrl,
    });
  }
}
