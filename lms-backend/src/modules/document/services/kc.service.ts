import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import type { UpdateKcDto } from '../dto/update-kc.dto.js';
import { KnowledgeComponent } from '../entities/knowledge-component.entity.js';
import { isUniqueViolation, KnowledgeComponentRepository } from '../repositories/knowledge-component.repository.js';

@Injectable()
export class KcService {
  constructor(private readonly kcRepository: KnowledgeComponentRepository) {}

  /** Lecturer renames or re-describes a topic. Only its creator (or an admin) may do so. */
  async update(id: string, dto: UpdateKcDto, user: AuthenticatedUser): Promise<KnowledgeComponent> {
    const kc = await this.kcRepository.findById(id);
    if (!kc) throw new NotFoundException('Topic not found');
    if (user.role !== Role.ADMIN && kc.createdBy !== user.id) {
      throw new ForbiddenException('You cannot edit this topic');
    }
    if (dto.name !== undefined) kc.name = dto.name;
    if (dto.description !== undefined) kc.description = dto.description;
    try {
      return await this.kcRepository.save(kc);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This subject already has a topic with that name');
      }
      throw error;
    }
  }
}