import { Type } from 'class-transformer'
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator'
import { TITLE_MAX_LENGTH } from '../../../shared/constants/title-rules.constant.js'
import { SaveSectionItemDto } from './save-section-item.dto.js'

/** One section (with its items) as sent by the course editor. */
export class SaveSectionDto {
  @IsUUID()
  readonly id: string

  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_MAX_LENGTH)
  readonly title: string

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  readonly description?: string | null

  @IsInt()
  @Min(0)
  readonly orderIndex: number

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaveSectionItemDto)
  readonly items: SaveSectionItemDto[]
}
