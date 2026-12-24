import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import type { ExceptionFilter } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';

const prismaCode = (exception: unknown): string | undefined => {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const code = (exception as { code?: unknown }).code;
  return typeof code === 'string' && /^P\d{4}$/.test(code) ? code : undefined;
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const dbCode =
      exception instanceof HttpException ? undefined : prismaCode(exception);
    const status: number =
      exception instanceof HttpException
        ? exception.getStatus()
        : dbCode === 'P2002'
          ? 409
          : dbCode === 'P2025'
            ? 404
            : 500;
    const raw =
      exception instanceof HttpException ? exception.getResponse() : null;
    const requestId = randomUUID();
    let message: string | string[];
    if (typeof raw === 'object' && raw && 'message' in raw)
      message = (raw as { message: string | string[] }).message;
    else if (status === 409) message = 'Este registro já existe.';
    else if (status === 404) message = 'Registro não encontrado.';
    else if (status === 500)
      message = 'Não conseguimos processar sua solicitação agora.';
    else message = 'Solicitação inválida.';

    if (status === 500) {
      // Only route, error type and code: never the message, body or query,
      // which can carry financial descriptions.
      const error = exception instanceof Error ? exception.name : 'Unknown';
      this.logger.error(
        `${requestId} ${request.method} ${(request as { route?: { path?: string } }).route?.path ?? 'unknown'} ${error}${dbCode ? ` ${dbCode}` : ''}`,
      );
    }

    response.status(status).json({
      statusCode: status,
      code:
        exception instanceof HttpException
          ? exception.name.toUpperCase()
          : status === 500
            ? 'INTERNAL_ERROR'
            : 'DATABASE_CONFLICT',
      message,
      requestId,
      timestamp: new Date().toISOString(),
      path: request.originalUrl.split('?')[0],
    });
  }
}
