import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { RoadmapItemStatus } from '../enums/roadmap-item-status.enum.js';
import { MAX_HORIZON_DAYS, MIN_HORIZON_DAYS } from '../types/roadmap-topic.type.js';

export class GenerateRoadmapDto {
  /** Số ngày lộ trình bao phủ (mặc định 14). */
  @IsOptional()
  @IsInt()
  @Min(MIN_HORIZON_DAYS)
  @Max(MAX_HORIZON_DAYS)
  horizonDays?: number;
}

export class UpdateRoadmapItemStatusDto {
  @IsEnum(RoadmapItemStatus)
  status: RoadmapItemStatus;
}
