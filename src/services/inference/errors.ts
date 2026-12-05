import type { ApiErrorCode } from '../../types/inference';

/** Çıkarım katmanının fırlattığı hata kodları. */
export type InferenceErrorCode =
  | 'NETWORK'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'HTTP'
  | 'INVALID_JSON'
  | 'SCHEMA_MISMATCH'
  | 'ENGINE_UNAVAILABLE'
  | ApiErrorCode;

export interface InferenceErrorOptions {
  httpStatus?: number;
  cause?: unknown;
}

/** Kullanıcıya gösterilebilir Türkçe mesaj taşıyan çıkarım hatası. */
export class InferenceError extends Error {
  readonly code: InferenceErrorCode;
  /** Kullanıcıya gösterilebilir sade Türkçe mesaj. */
  readonly messageTr: string;
  readonly httpStatus?: number;
  readonly cause?: unknown;

  constructor(code: InferenceErrorCode, messageTr: string, options: InferenceErrorOptions = {}) {
    super(messageTr);
    this.name = 'InferenceError';
    this.code = code;
    this.messageTr = messageTr;
    if (options.httpStatus !== undefined) this.httpStatus = options.httpStatus;
    if (options.cause !== undefined) this.cause = options.cause;
    Object.setPrototypeOf(this, InferenceError.prototype);
  }
}

export function isInferenceError(value: unknown): value is InferenceError {
  return value instanceof InferenceError;
}

/** Herhangi bir hatayı kullanıcıya gösterilebilir Türkçe metne çevirir. */
export function toUserMessageTr(error: unknown): string {
  if (isInferenceError(error)) return error.messageTr;
  return 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';
}
