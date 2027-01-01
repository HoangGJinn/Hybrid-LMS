import { Injectable, Logger } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { AcademicFacade } from '../../academic/facades/academic.facade.js';
import {
  ZaloFacade,
  buildFrontendLink,
  composeZaloMessage,
  formatVnDateTime,
} from '../../zalo/index.js';
import { ItemType } from '../enums/item-type.enum.js';

export interface OpenedItem {
  readonly itemType: ItemType;
  readonly title: string;
  readonly assignmentId?: string | null;
  readonly openAt?: Date | null;
  readonly closeAt?: Date | null;
}

interface NotifiableKind {
  readonly icon: string;
  readonly name: string;
  readonly header: string;
  readonly note: string;
}

const NOTIFIABLE: Partial<Record<ItemType, NotifiableKind>> = {
  [ItemType.ASSIGNMENT]: {
    icon: '📝',
    name: 'Bài tập',
    header: '📝 BÀI TẬP MỚI ĐƯỢC MỞ',
    note: 'Giảng viên vừa mở bài tập cho lớp. Hãy xem yêu cầu và nộp bài đúng hạn nhé!',
  },
  [ItemType.EXAM]: {
    icon: '🧪',
    name: 'Bài thi',
    header: '🧪 BÀI THI MỚI ĐƯỢC MỞ',
    note: 'Giảng viên vừa mở bài thi cho lớp. Hãy xem kỹ lịch thi và quy định trước khi làm bài!',
  },
}

export const isNotifiableItemType = (itemType: ItemType): boolean =>
  NOTIFIABLE[itemType] !== undefined;

const MAX_LISTED_ITEMS = 10;

const formatSchedule = (value?: Date | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : formatVnDateTime(date);
};

/** Sends Zalo notifications when an assignment or exam becomes visible; never throws. */
@Injectable()
export class ContentNotifier {
  private readonly logger = new Logger(ContentNotifier.name);

  constructor(
    private readonly academicFacade: AcademicFacade,
    private readonly zaloFacade: ZaloFacade,
  ) {}

  async notifyItemOpened(
    classId: string,
    sectionTitle: string,
    item: OpenedItem,
    user: AuthenticatedUser,
  ): Promise<void> {
    try {
      const kind = NOTIFIABLE[item.itemType];
      if (!kind) return;

      let path = `/student/courses/${classId}`;
      if (item.itemType === ItemType.ASSIGNMENT && item.assignmentId) {
        path = `/student/courses/${classId}/assignments/${item.assignmentId}`;
      } else if (item.itemType === ItemType.EXAM) {
        path = '/student/exams';
      }

      const message = composeZaloMessage({
        header: kind.header,
        fields: [
          { icon: '📚', label: 'Lớp', value: await this.classLabel(classId) },
          { icon: '🗂️', label: 'Chương', value: sectionTitle },
          { icon: kind.icon, label: kind.name, value: item.title },
          { icon: '🕐', label: 'Bắt đầu', value: formatSchedule(item.openAt) },
          { icon: '⏰', label: 'Kết thúc', value: formatSchedule(item.closeAt) },
        ],
        footer: this.footer(kind.note, buildFrontendLink(path)),
      });
      await this.send(classId, user, message);
    } catch (e: any) {
      this.logger.warn(`Gửi thông báo mục mới lỗi: ${e.message}`);
    }
  }

  /**
   * Sends a notification listing visible assignments and exams in a newly shown section.
   */
  async notifySectionOpened(
    classId: string,
    sectionTitle: string,
    visibleItems: readonly OpenedItem[],
    user: AuthenticatedUser,
  ): Promise<void> {
    try {
      const notifiable = visibleItems.filter((item) => isNotifiableItemType(item.itemType));
      if (notifiable.length === 0) return;

      const listed = notifiable.slice(0, MAX_LISTED_ITEMS).flatMap((item) => {
        const lines = [`   ${NOTIFIABLE[item.itemType]?.icon ?? '•'} ${item.title}`];
        const start = formatSchedule(item.openAt);
        const end = formatSchedule(item.closeAt);
        if (start) lines.push(`      🕐 Bắt đầu: ${start}`);
        if (end) lines.push(`      ⏰ Kết thúc: ${end}`);
        return lines;
      });
      if (notifiable.length > MAX_LISTED_ITEMS) {
        listed.push(`   … và ${notifiable.length - MAX_LISTED_ITEMS} mục khác`);
      }

      const message = composeZaloMessage({
        header: '📂 CHƯƠNG MỚI ĐƯỢC MỞ',
        fields: [
          { icon: '📚', label: 'Lớp', value: await this.classLabel(classId) },
          { icon: '🗂️', label: 'Chương', value: sectionTitle },
          { icon: '📌', label: `Cần chú ý (${notifiable.length})`, value: listed.join('\n') },
        ],
        footer: this.footer(
          'Giảng viên vừa mở chương này cho lớp.',
          buildFrontendLink(`/student/courses/${classId}`),
        ),
      });
      await this.send(classId, user, message);
    } catch (e: any) {
      this.logger.warn(`Gửi thông báo chương mới lỗi: ${e.message}`);
    }
  }

  private footer(note: string, link: string | null): string {
    return link ? `${note}\n👉 Xem ngay: ${link}` : note;
  }

  private async classLabel(classId: string): Promise<string | null> {
    try {
      const classView = await this.academicFacade.getClassById(classId);
      return `${classView.classCode} - ${classView.name}`;
    } catch {
      return null;
    }
  }

  private async send(classId: string, user: AuthenticatedUser, message: string): Promise<void> {
    const roster = await this.academicFacade.getClassRoster(classId, user);
    // Roster studentId matches the linked Zalo userId
    const studentIds = roster.map((student) => student.id);
    if (studentIds.length === 0) return;
    await this.zaloFacade.notifyUsers(studentIds, message);
  }
}
