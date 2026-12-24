import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.category.findMany({
      where: {
        active: true,
        OR: [{ userId }, { userId: null, isDefault: true }],
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
  }

  create(userId: string, dto: CreateCategoryDto) {
    return this.prisma.category.create({ data: { userId, ...dto } });
  }

  async deactivate(userId: string, id: string) {
    const category = await this.prisma.category.findFirst({
      where: { id, userId, isDefault: false },
    });
    if (!category)
      throw new NotFoundException('Categoria personalizada não encontrada.');
    await this.prisma.category.updateMany({
      where: { id, userId, isDefault: false },
      data: { active: false },
    });
    return { success: true };
  }
}
