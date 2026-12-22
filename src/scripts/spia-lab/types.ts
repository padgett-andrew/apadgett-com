export type SparklineKey =
  "traditional" | "taxable" | "roth" | "age" | "spending" | "ss" | "health";

export interface SparklinePoint {
  readonly xFrac: number;
  readonly annuityDollars: number;
}

export interface SparklineSeries {
  readonly key: SparklineKey;
  readonly points: readonly SparklinePoint[];
  readonly currentXFrac: number;
  readonly currentDollars: number;
  readonly maxDollars: number;
  readonly refXFrac?: number;
  readonly refLabel?: string;
}
