import type { LearningRoadmap } from '@features/roadmap/types/roadmap.types';

export const mockRoadmaps: LearningRoadmap[] = [
  {
    id: 'roadmap-1',
    subjectId: 'subject-1',
    title: 'Lộ trình ôn tập Cấu trúc dữ liệu',
    createdAt: '2026-11-20T08:00:00.000Z',
    items: [
      {
        id: 'roadmap-1-item-1',
        kcId: 'kc-1',
        kcName: 'Mảng và danh sách liên kết',
        reason: 'Điểm nắm vững còn thấp, cần ôn lại nền tảng.',
        priorityScore: 0.92,
        dueDate: '2026-12-08T00:00:00.000Z',
        status: 'COMPLETED',
      },
      {
        id: 'roadmap-1-item-2',
        kcId: 'kc-2',
        kcName: 'Ngăn xếp và hàng đợi',
        reason: 'Làm sai nhiều câu trong bài quiz gần nhất.',
        priorityScore: 0.81,
        dueDate: '2026-12-12T00:00:00.000Z',
        status: 'IN_PROGRESS',
      },
      {
        id: 'roadmap-1-item-3',
        kcId: 'kc-3',
        kcName: 'Cây nhị phân tìm kiếm',
        reason: 'Kiến thức tiên quyết cho bài kiểm tra sắp tới.',
        priorityScore: 0.67,
        dueDate: '2026-12-18T00:00:00.000Z',
        status: 'PENDING',
      },
      {
        id: 'roadmap-1-item-4',
        kcId: 'kc-4',
        kcName: 'Đồ thị và thuật toán duyệt',
        reason: null,
        priorityScore: 0.45,
        dueDate: null,
        status: 'PENDING',
      },
    ],
  },
  {
    id: 'roadmap-2',
    subjectId: 'subject-2',
    title: 'Lộ trình củng cố Cơ sở dữ liệu',
    createdAt: '2026-11-25T08:00:00.000Z',
    items: [
      {
        id: 'roadmap-2-item-1',
        kcId: 'kc-5',
        kcName: 'Chuẩn hóa dữ liệu',
        reason: 'Mức độ thành thạo trung bình, cần luyện thêm bài tập.',
        priorityScore: 0.74,
        dueDate: '2026-12-10T00:00:00.000Z',
        status: 'IN_PROGRESS',
      },
      {
        id: 'roadmap-2-item-2',
        kcId: 'kc-6',
        kcName: 'Truy vấn SQL nâng cao',
        reason: 'Chưa bắt đầu, có trong đề thi giữa kỳ.',
        priorityScore: 0.58,
        dueDate: '2026-12-20T00:00:00.000Z',
        status: 'PENDING',
      },
    ],
  },
];