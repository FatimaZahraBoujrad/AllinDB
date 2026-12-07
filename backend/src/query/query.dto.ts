import { IsString, Length } from 'class-validator';

export class QueryDto {
  @IsString()
  @Length(1, 20_000)
  query!: string;
}
