import { Type } from 'class-transformer';
import { IsDefined, IsString, ValidateNested } from 'class-validator';

class PubSubMessageDto {
  @IsString() data!: string;
  @IsString() messageId!: string;
}

export class RtdnEnvelopeDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => PubSubMessageDto)
  message!: PubSubMessageDto;
}
