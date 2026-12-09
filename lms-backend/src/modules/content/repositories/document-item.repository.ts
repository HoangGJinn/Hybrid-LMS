import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ItemCompletion } from '../entities/item-completion.entity.js';
import { SectionItem } from '../entities/section-item.entity.js';
import { ItemType } from '../enums/item-type.enum.js';
import { restrictToLiveItems, type ItemScope } from './item-filters.js';

/** TypeORM access for the DOCUMENT items of a class and the students' completion of them. */
@Injectable()
export class DocumentItemRepository {
  constructor(
    @InjectRepository(SectionItem)
    private readonly itemOrmRepository: Repository<SectionItem>,
    @InjectRepository(ItemCompletion)
    private readonly completionOrmRepository: Repository<ItemCompletion>,
  ) {}

  /** Lists the distinct document ids of a class in display order (section order, then item order). */
  // async findDocumentIdsByClassId(classId: string): Promise<string[]> {
  //   const rows = await this.itemOrmRepository
  //     .createQueryBuilder('item')
  //     .innerJoin('item.section', 'section')
  //     .select('item.documentId', 'documentId')
  //     .where('section.classId = :classId', { classId })
  //     .andWhere('item.itemType = :itemType', { itemType: ItemType.DOCUMENT })
  //     .andWhere('item.documentId IS NOT NULL')
  //     .orderBy('section.orderIndex', 'ASC')
  //     .addOrderBy('item.orderIndex', 'ASC')
  //     .getRawMany<{ documentId: string }>();
  //   return [...new Set(rows.map((row) => row.documentId))];
  // }
  async findDocumentIdsByClassId(
    classId: string,
    scope: ItemScope = {},
  ): Promise<string[]> {
    const query = this.itemOrmRepository
      .createQueryBuilder('item')
      .innerJoin('item.section', 'section')
      .select('item.documentId', 'documentId')
      .where('section.classId = :classId', { classId })
      .andWhere('item.itemType = :itemType', { itemType: ItemType.DOCUMENT })
      .andWhere('item.documentId IS NOT NULL')
      .orderBy('section.orderIndex', 'ASC')
      .addOrderBy('item.orderIndex', 'ASC');
    const rows = await restrictToLiveItems(query, scope).getRawMany<{
      documentId: string;
    }>();
    return [...new Set(rows.map((row) => row.documentId))];
  }

  /** Lists the section items of a class that show the given document (usually zero or one). */
  async findItemIdsByDocument(
    classId: string,
    documentId: string,
    scope: ItemScope = {},
  ): Promise<string[]> {
    const query = this.itemOrmRepository
      .createQueryBuilder('item')
      .innerJoin('item.section', 'section')
      .select('item.id', 'id')
      .where('section.classId = :classId', { classId })
      .andWhere('item.itemType = :itemType', { itemType: ItemType.DOCUMENT })
      .andWhere('item.documentId = :documentId', { documentId });
    const rows = await restrictToLiveItems(query, scope).getRawMany<{ id: string }>();
    return rows.map((row) => row.id);
  }

  /** Lists the ids of the class's documents the student has already opened. */
  async findCompletedDocumentIds(
    classId: string,
    studentId: string,
  ): Promise<string[]> {
    const rows = await this.completionOrmRepository
      .createQueryBuilder('completion')
      .innerJoin('completion.sectionItem', 'item')
      .innerJoin('item.section', 'section')
      .select('item.documentId', 'documentId')
      .where('completion.studentId = :studentId', { studentId })
      .andWhere('section.classId = :classId', { classId })
      .andWhere('item.documentId IS NOT NULL')
      .getRawMany<{ documentId: string }>();
    return rows.map((row) => row.documentId);
  }

  /** Records completion for the items the student has not completed yet. */
  async markItemsCompleted(
    studentId: string,
    itemIds: string[],
  ): Promise<void> {
    const existing = await this.completionOrmRepository.find({
      select: { sectionItemId: true },
      where: { studentId, sectionItemId: In(itemIds) },
    });
    const completedItemIds = new Set(
      existing.map((completion) => completion.sectionItemId),
    );
    const completedAt = new Date();
    const rows = itemIds
      .filter((itemId) => !completedItemIds.has(itemId))
      .map((sectionItemId) => ({ sectionItemId, studentId, completedAt }));
    if (rows.length === 0) return;
    await this.completionOrmRepository.insert(rows);
  }

    /**
   * Soft-deletes the class's section items that show the document and returns how many were deleted.
   * The document and its file stay (see isDocumentReferenced) until the clean-up job removes them.
   */
  async deleteItemsByDocument(
    classId: string,
    documentId: string,
    deletedBy: string | null = null,
  ): Promise<number> {
    const result = await this.itemOrmRepository
      .createQueryBuilder()
      .update(SectionItem)
      .set({ deletedAt: () => 'NOW()', deletedBy })
      .where('document_id = :documentId', { documentId })
      .andWhere('deleted_at IS NULL')
      .andWhere(
        'section_id IN (SELECT id FROM sections WHERE class_id = :classId)',
        { classId },
      )
      .execute();
    return result.affected ?? 0;
  }

  /** Tells whether any section item, in any class, still shows the document. */
  async isDocumentReferenced(documentId: string): Promise<boolean> {
    return this.itemOrmRepository.exists({ where: { documentId } });
  }

  /** Of the given documents, the ids some section item (deleted or not) still points at. */
  async findReferencedIds(documentIds: string[]): Promise<Set<string>> {
    if (documentIds.length === 0) return new Set();
    const rows = await this.itemOrmRepository
      .createQueryBuilder('item')
      .select('item.documentId', 'documentId')
      .where('item.documentId IN (:...documentIds)', { documentIds })
      .distinct(true)
      .getRawMany<{ documentId: string }>();
    return new Set(rows.map((row) => row.documentId));
  }

  /**
   * Permanently removes the document items that were soft-deleted before `cutoff`
   * and returns the ids of the documents they pointed at.
   */
  async purgeDeletedBefore(cutoff: Date): Promise<string[]> {
    const result = await this.itemOrmRepository
      .createQueryBuilder()
      .delete()
      .from(SectionItem)
      .where('item_type = :itemType', { itemType: ItemType.DOCUMENT })
      .andWhere('deleted_at IS NOT NULL')
      .andWhere('deleted_at < :cutoff', { cutoff })
      .returning('document_id')
      .execute();
    const rows = result.raw as { document_id: string | null }[];
    return [...new Set(rows.flatMap((row) => row.document_id ?? []))];
  }
}