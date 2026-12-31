import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { AcademicFacade } from '../../academic/facades/academic.facade.js';
import { ContentFacade } from '../../content/facades/content.facade.js';
import { DocumentRepository } from '../repositories/document.repository.js';
import { KnowledgeComponentRepository } from '../repositories/knowledge-component.repository.js';
import type { GenerationSource } from '../types/generation-source.type.js';
import type { SubjectTopicView } from '../types/subject-topic.type.js';

const PDF_CONTENT_TYPE = 'application/pdf';

/** Public facade for reading document and KC metadata across modules. */
@Injectable()
export class DocumentFacade {
  constructor(
    private readonly documentRepository: DocumentRepository,
    private readonly academicFacade: AcademicFacade,
    private readonly contentFacade: ContentFacade,
    private readonly kcRepository: KnowledgeComponentRepository,
  ) {}

  async getSubjectTopics(subjectIds: readonly string[]): Promise<SubjectTopicView[]> {
    const topics = await this.kcRepository.findBySubjectIds(subjectIds);
    const links = await this.kcRepository.findPrerequisiteLinks(topics.map((kc) => kc.id));
    const prereqs = new Map<string, string[]>();
    for (const link of links) {
      prereqs.set(link.kcId, [...(prereqs.get(link.kcId) ?? []), link.prereqKcId]);
    }
    return topics.flatMap((kc) =>
      kc.subjectId
        ? [
            {
              kcId: kc.id,
              subjectId: kc.subjectId,
              name: kc.name,
              description: kc.description,
              orderIndex: kc.orderIndex,
              prerequisiteKcIds: prereqs.get(kc.id) ?? [],
            },
          ]
        : [],
    );
  }

  getTopSegmentIds(kcIds: readonly string[], perKc = 3): Promise<Map<string, string[]>> {
    return this.kcRepository.findTopSegmentIds(kcIds, perKc);
  }

  async getClassDocuments(
    classId: string,
    user: AuthenticatedUser,
  ): Promise<{ id: string; title: string; kcId: string | null }[]> {
    await this.academicFacade.assertCanManageClass(classId, user);
    const ids = await this.contentFacade.getDocumentIdsInClass(classId);
    const documents = await this.documentRepository.findByIds(ids);
    return documents.map((d) => ({ id: d.id, title: d.title, kcId: d.kcId }));
  }

  async getClassTopics(
    classId: string,
    user: AuthenticatedUser,
  ): Promise<{ kcId: string; name: string }[]> {
    const documents = await this.getClassDocuments(classId, user);
    const kcIds = [...new Set(documents.flatMap((d) => (d.kcId ? [d.kcId] : [])))];
    const topics = await this.kcRepository.findByIds(kcIds);
    return topics
      .map((kc) => ({ kcId: kc.id, name: kc.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getClassPracticeTargets(
    classId: string,
    user: AuthenticatedUser,
  ): Promise<{ documentId: string; kcId: string }[]> {
    await this.academicFacade.assertCanViewClass(classId, user);
    const ids = await this.contentFacade.getDocumentIdsInClass(classId);
    const documents = await this.documentRepository.findByIds(ids);
    return documents.flatMap((d) => (d.kcId ? [{ documentId: d.id, kcId: d.kcId }] : []));
  }

  async getQuestionTarget(
    classId: string,
    documentId: string,
    user: AuthenticatedUser,
  ): Promise<{ documentId: string; kcId: string; title: string }> {
    await this.academicFacade.assertCanManageClass(classId, user);
    const [document] = await this.documentRepository.findByIds([documentId]);
    if (!document || !(await this.contentFacade.isDocumentInClass(classId, documentId))) {
      throw new NotFoundException('Document not found in this class');
    }
    if (!document.kcId) throw new BadRequestException('Tài liệu chưa gắn với topic nào');
    return { documentId: document.id, kcId: document.kcId, title: document.title };
  }

  async getPracticeTarget(
    classId: string,
    documentId: string,
    user: AuthenticatedUser,
  ): Promise<{ documentId: string; kcId: string; title: string }> {
    await this.academicFacade.assertCanViewClass(classId, user);
    const [document] = await this.documentRepository.findByIds([documentId]);
    if (!document || !(await this.contentFacade.isDocumentInClass(classId, documentId))) {
      throw new NotFoundException('Document not found in this class');
    }
    if (!document.kcId) throw new BadRequestException('Tài liệu chưa gắn với topic nào');
    return { documentId: document.id, kcId: document.kcId, title: document.title };
  }

  /**
   * Verifies lecturer access to a PDF document linked to a KC before question generation.
   */
  async getGenerationSource(
    classId: string,
    documentId: string,
    user: AuthenticatedUser,
  ): Promise<GenerationSource> {
    await this.academicFacade.assertCanManageClass(classId, user);
    const [document] = await this.documentRepository.findByIds([documentId]);
    if (!document) throw new NotFoundException('Document not found');
    // Newly uploaded PDFs not yet placed in a section remain usable by their uploader.
    const isInClass = await this.contentFacade.isDocumentInClass(classId, documentId);
    if (!isInClass && document.uploadedBy !== user.id) {
      throw new NotFoundException('Document not found in this class');
    }
    if (document.file.fileType !== PDF_CONTENT_TYPE) {
      throw new BadRequestException('Chỉ tài liệu PDF mới dùng được để sinh câu hỏi');
    }
    if (!document.kcId) {
      throw new BadRequestException('Tài liệu chưa gắn với topic nào');
    }
    return {
      documentId: document.id,
      kcId: document.kcId,
      title: document.title,
      fileId: document.fileId,
    };
  }
}
