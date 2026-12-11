import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import { ExamSchedule } from '../../exam/entities/exam-schedule.entity.js'
import { SectionItem } from '../entities/section-item.entity.js'
import { ItemType } from '../enums/item-type.enum.js'
import { restrictToLiveItems, type ItemScope } from './item-filters.js'

/** One exam shown by one class. */
export interface ClassExamLink {
  readonly examId: string
  readonly classId: string
}

/** TypeORM access for the EXAM items of a class. */
@Injectable()
export class ExamItemRepository {
  constructor(
    @InjectRepository(SectionItem)
    private readonly itemOrmRepository: Repository<SectionItem>,
    @InjectRepository(ExamSchedule)
    private readonly examOrmRepository: Repository<ExamSchedule>,
  ) { }

  /** Tells whether a section of the class shows the exam. */
  // async existsInClass(classId: string, examId: string): Promise<boolean> {
  //   return this.itemOrmRepository
  //     .createQueryBuilder('item')
  //     .innerJoin('item.section', 'section')
  //     .where('section.classId = :classId', { classId })
  //     .andWhere('item.itemType = :itemType', { itemType: ItemType.EXAM })
  //     .andWhere('item.examId = :examId', { examId })
  //     .getExists()
  // }
  async existsInClass(
    classId: string,
    examId: string,
    scope: ItemScope = {},
  ): Promise<boolean> {
    const query = this.itemOrmRepository
      .createQueryBuilder('item')
      .innerJoin('item.section', 'section')
      .where('section.classId = :classId', { classId })
      .andWhere('item.itemType = :itemType', { itemType: ItemType.EXAM })
      .andWhere('item.examId = :examId', { examId })
    return restrictToLiveItems(query, scope).getExists()
  }

  /** Every (exam, class) pair shown by the given classes, each pair once. */
  // async findByClasses(classIds: string[]): Promise<ClassExamLink[]> {
  //   if (classIds.length === 0) return []
  //   return this.itemOrmRepository
  //     .createQueryBuilder('item')
  //     .innerJoin('item.section', 'section')
  //     .select('item.examId', 'examId')
  //     .addSelect('section.classId', 'classId')
  //     .where('section.classId IN (:...classIds)', { classIds })
  //     .andWhere('item.itemType = :itemType', { itemType: ItemType.EXAM })
  //     .andWhere('item.examId IS NOT NULL')
  //     .distinct(true)
  //     .getRawMany<ClassExamLink>()
  // }
  async findByClasses(
    classIds: string[],
    scope: ItemScope = {},
  ): Promise<ClassExamLink[]> {
    if (classIds.length === 0) return []
    const query = this.itemOrmRepository
      .createQueryBuilder('item')
      .innerJoin('item.section', 'section')
      .select('item.examId', 'examId')
      .addSelect('section.classId', 'classId')
      .where('section.classId IN (:...classIds)', { classIds })
      .andWhere('item.itemType = :itemType', { itemType: ItemType.EXAM })
      .andWhere('item.examId IS NOT NULL')
      .distinct(true)
    return restrictToLiveItems(query, scope).getRawMany<ClassExamLink>()
  }

  /**
   * Soft-deletes the class's section items that show the exam and returns how many were deleted.
   * The exam and its question file stay (see isExamReferenced) until a clean-up job removes them.
   */
  async deleteItemsByExam(
    classId: string,
    examId: string,
    deletedBy: string | null = null,
  ): Promise<number> {
    const result = await this.itemOrmRepository
      .createQueryBuilder()
      .update(SectionItem)
      .set({ deletedAt: () => 'NOW()', deletedBy })
      .where('exam_id = :examId', { examId })
      .andWhere('deleted_at IS NULL')
      .andWhere(
        'section_id IN (SELECT id FROM sections WHERE class_id = :classId)',
        { classId },
      )
      .execute()
    return result.affected ?? 0
  }

  /** Tells whether any section item, in any class, still shows the exam. */
  async isExamReferenced(examId: string): Promise<boolean> {
    return this.itemOrmRepository.exists({ where: { examId } })
  }

  /** Of the given ids, those that are exams of the class; the section editor may only link such exams. */
  async findExamIdsOfClass(classId: string, examIds: string[]): Promise<string[]> {
    if (examIds.length === 0) return []
    const exams = await this.examOrmRepository.find({
      select: { id: true },
      where: { id: In(examIds), classId },
    })
    return exams.map((exam) => exam.id)
  }

  /** Of the given exams, the ids some section item (deleted or not) still points at. */
  async findReferencedIds(examIds: string[]): Promise<Set<string>> {
    if (examIds.length === 0) return new Set()
    const rows = await this.itemOrmRepository
      .createQueryBuilder('item')
      .select('item.examId', 'examId')
      .where('item.examId IN (:...examIds)', { examIds })
      .distinct(true)
      .getRawMany<{ examId: string }>()
    return new Set(rows.map((row) => row.examId))
  }

  /**
   * Permanently removes the exam items that were soft-deleted before `cutoff`
   * and returns the ids of the exams they pointed at.
   */
  async purgeDeletedBefore(cutoff: Date): Promise<string[]> {
    const result = await this.itemOrmRepository
      .createQueryBuilder()
      .delete()
      .from(SectionItem)
      .where('item_type = :itemType', { itemType: ItemType.EXAM })
      .andWhere('deleted_at IS NOT NULL')
      .andWhere('deleted_at < :cutoff', { cutoff })
      .returning('exam_id')
      .execute()
    const rows = result.raw as { exam_id: string | null }[]
    return [...new Set(rows.flatMap((row) => row.exam_id ?? []))]
  }
}