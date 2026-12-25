export interface ZipEntryInput {
  path: string;
  data: Uint8Array | Buffer;
  store?: boolean;
}

export interface ValidatedZipFile {
  path: string;
  byteLength: number;
  compressedByteLength: number;
}

export interface ZipValidationReport {
  fileCount: number;
  totalUncompressedBytes: number;
  totalZipBytes: number;
  largestFileBytes: number;
  files: ValidatedZipFile[];
}

export interface ZipLimitOptions {
  maxFiles?: number;
  maxTotalBytes?: number;
  maxFileBytes?: number;
  maxPathLength?: number;
}

export declare function crc32(bytes: Uint8Array): number;
export declare function isSafeZipPath(path: string): boolean;
export declare function encodeZip(entries: readonly ZipEntryInput[]): Buffer;
export declare const ITCH_LIMITS: Required<ZipLimitOptions>;
export declare function validateZipArchive(
  zipBytes: Uint8Array,
  customLimits?: ZipLimitOptions,
): ZipValidationReport;
export declare function collectReleaseEntries(distDir: string): ZipEntryInput[];
