import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { roadmapService } from '../api/roadmap.service';
import { roadmapKeys } from '../api/queryKeys';
import type { RoadmapItemStatus, SubjectRoadmap } from '../types/roadmap.types';

/** The signed-in student's subjects with topic mastery and their latest roadmap. */
export const useRoadmaps = () =>
  useQuery({
    queryKey: roadmapKeys.all,
    queryFn: () => roadmapService.getRoadmaps(),
  });

/** Generates a new roadmap for one subject and puts the returned subject straight into the cache. */
export const useGenerateRoadmap = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ subjectId, horizonDays }: { subjectId: string; horizonDays?: number }) =>
      roadmapService.generateRoadmap(subjectId, horizonDays),
    onSuccess: (updated) => {
      queryClient.setQueryData<SubjectRoadmap[]>(roadmapKeys.all, (current) =>
        current?.map((s) => (s.subjectId === updated.subjectId ? updated : s)),
      );
    },
  });
};

/** Changes the status of one step; the cache is updated at once and restored if the request fails. */
export const useUpdateRoadmapItemStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: RoadmapItemStatus }) =>
      roadmapService.updateItemStatus(itemId, status),
    onMutate: async ({ itemId, status }) => {
      await queryClient.cancelQueries({ queryKey: roadmapKeys.all });
      const previous = queryClient.getQueryData<SubjectRoadmap[]>(roadmapKeys.all);
      queryClient.setQueryData<SubjectRoadmap[]>(roadmapKeys.all, (current) =>
        current?.map((subject) =>
          subject.roadmap
            ? {
                ...subject,
                roadmap: {
                  ...subject.roadmap,
                  items: subject.roadmap.items.map((i) => (i.id === itemId ? { ...i, status } : i)),
                },
              }
            : subject,
        ),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(roadmapKeys.all, context.previous);
    },
  });
};
