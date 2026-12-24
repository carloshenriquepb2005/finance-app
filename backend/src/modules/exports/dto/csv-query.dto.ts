import { PartialType } from '@nestjs/swagger';
import { ExportQueryDto } from './export-query.dto.js';

/** The CSV takes the same filters as the report, all optional. */
export class CsvQueryDto extends PartialType(ExportQueryDto) {}
