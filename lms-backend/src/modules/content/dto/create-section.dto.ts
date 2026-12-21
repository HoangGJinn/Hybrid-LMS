import { Transform } from 'class-transformer'
import { IsString, MaxLength, MinLength } from 'class-validator'
import { TITLE_MAX_LENGTH } from '../../../shared/constants/title-rules.constant.js'

/** Payload to append a new section to a class. */
export class CreateSectionDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_MAX_LENGTH)
  readonly title: string
}
