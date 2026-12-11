import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { AcademicFacade } from '../../academic/facades/academic.facade.js';
import { ContentFacade } from '../../content/facades/content.facade.js';
import { DocumentRepository } from '../repositories/document.repository.js';
import { KnowledgeComponentRepository } from '../repositories/knowledge-component.repository.js';
import type { GenerationSource } from '../types/generation-source.type.js';
import type { SubjectTopicView } from '../types/subject-topic.type.js';

const PDF_CONTENT_TYPE = 'application/pdf';

/** Cổng duy nhất để module khác đọc tài liệu (Facade pattern của dự án). */
@Injectable()
export class DocumentFacade {
  constructor(
    private readonly documentRepository: DocumentRepository,
    private readonly academicFacade: AcademicFacade,
    private readonly contentFacade: ContentFacade,
    private readonly kcRepository: KnowledgeComponentRepository,
  ) {}

  /** Topic (KC) của các môn học kèm topic tiên quyết, theo thứ tự trong môn; dùng để lập lộ trình học. */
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

  /** Các đoạn tài liệu liên quan nhất của mỗi topic (có thể rỗng khi tài liệu chưa được phân đoạn theo topic). */
  getTopSegmentIds(kcIds: readonly string[], perKc = 3): Promise<Map<string, string[]>> {
    return this.kcRepository.findTopSegmentIds(kcIds, perKc);
  }

  /** Tài liệu của một lớp (id, tiêu đề, topic) cho giảng viên quản lý lớp đó; dùng để gom ngân hàng câu hỏi theo khoá học. */
  async getClassDocuments(
    classId: string,
    user: AuthenticatedUser,
  ): Promise<{ id: string; title: string; kcId: string | null }[]> {
    await this.academicFacade.assertCanManageClass(classId, user);
    const ids = await this.contentFacade.getDocumentIdsInClass(classId);
    const documents = await this.documentRepository.findByIds(ids);
    return documents.map((d) => ({ id: d.id, title: d.title, kcId: d.kcId }));
  }

  /** Topic (KC) của các tài liệu trong lớp, theo tên; giảng viên quản lý lớp đó. Dùng để dựng bảng mastery của lớp. */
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

  /** Các tài liệu đã gắn topic của một lớp, cho sinh viên xem được lớp đó; dùng để ôn tổng hợp nhiều topic. */
  async getClassPracticeTargets(
    classId: string,
    user: AuthenticatedUser,
  ): Promise<{ documentId: string; kcId: string }[]> {
    await this.academicFacade.assertCanViewClass(classId, user);
    const ids = await this.contentFacade.getDocumentIdsInClass(classId);
    const documents = await this.documentRepository.findByIds(ids);
    return documents.flatMap((d) => (d.kcId ? [{ documentId: d.id, kcId: d.kcId }] : []));
  }

  /** Tài liệu đích để import/export câu hỏi: giảng viên quản lý lớp, tài liệu thuộc lớp và đã gắn topic (KC). */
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

  /** Tài liệu để sinh viên ôn tập: người xem được lớp, tài liệu thuộc lớp và đã gắn topic (KC). */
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
   * Kiểm tra giảng viên được sinh câu hỏi từ tài liệu này: quản lý lớp, tài liệu thuộc lớp (hoặc do chính họ upload), là file PDF
   * và đã gắn với một topic (KC). Chỉ PDF được gửi thẳng lên Gemini.
   */
  async getGenerationSource(
    classId: string,
    documentId: string,
    user: AuthenticatedUser,
  ): Promise<GenerationSource> {
    await this.academicFacade.assertCanManageClass(classId, user);
    const [document] = await this.documentRepository.findByIds([documentId]);
    if (!document) throw new NotFoundException('Document not found');
    // Một PDF vừa upload chưa nằm trong section nào của lớp; chủ tài liệu vẫn được dùng nó.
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
