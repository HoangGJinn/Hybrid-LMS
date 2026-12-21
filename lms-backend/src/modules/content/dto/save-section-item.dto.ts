import { IsEnum, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator'
import { TITLE_MAX_LENGTH } from '../../../shared/constants/title-rules.constant.js'
import { ItemType } from '../enums/item-type.enum.js'

/** One item of a section as sent by the course editor. */
export class SaveSectionItemDto {
  @IsUUID()
  readonly id: string

  @IsEnum(ItemType)
  readonly itemType: ItemType

  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_MAX_LENGTH)
  readonly title: string

  @IsOptional()
  @IsString()
  @MaxLength(500)
  readonly externalUrl?: string | null

  @IsInt()
  @Min(0)
  readonly orderIndex: number

  @IsOptional()
  @IsUUID()
  readonly documentId?: string | null

  @IsOptional()
  @IsUUID()
  readonly assignmentId?: string | null

  /** Required for EXAM items, forbidden for every other type. */
  @IsOptional()
  @IsUUID()
  readonly examId?: string | null
}