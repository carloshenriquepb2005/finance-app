import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { Request } from 'express';
import type { AuthenticatedUser } from './authenticated-user.js';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(config: ConfigService) {
    const baseUrl = config
      .getOrThrow<string>('SUPABASE_URL')
      .replace(/\/$/, '');
    this.issuer = `${baseUrl}/auth/v1`;
    this.jwks = createRemoteJWKSet(
      new URL(`${this.issuer}/.well-known/jwks.json`),
    );
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer '))
      throw new UnauthorizedException('Sessão ausente. Entre novamente.');

    try {
      const { payload } = await jwtVerify(header.slice(7), this.jwks, {
        issuer: this.issuer,
        audience: 'authenticated',
      });
      request.user = this.toUser(payload);
      return true;
    } catch {
      throw new UnauthorizedException(
        'Sua sessão expirou ou não é válida. Entre novamente.',
      );
    }
  }

  private toUser(payload: JWTPayload): AuthenticatedUser {
    if (!payload.sub)
      throw new UnauthorizedException('Token sem identificação de usuário.');
    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
    };
  }
}
