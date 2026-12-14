import fs from "fs";

export type BufferEncodingName = BufferEncoding;

export interface BufferValidationResult {
  ok: boolean;
  label: string;
  size?: number;
  errors: string[];
}

export interface BufferSizeOptions {
  label?: string;
  minBytes?: number;
  maxBytes?: number;
}

export interface BufferCreationOptions extends BufferSizeOptions {
  encoding?: BufferEncodingName;
}

export interface BufferTransformationOptions extends BufferSizeOptions {
  label?: string;
  maxGrowthFactor?: number;
}

export class BufferValidator {
  static validateBasic(
    value: unknown,
    label: string = "buffer"
  ): BufferValidationResult {
    const errors: string[] = [];

    if (value === null || value === undefined) {
      errors.push("Value is null or undefined");
      return { ok: false, label, errors };
    }

    if (!Buffer.isBuffer(value)) {
      errors.push(`Value is not a Buffer, type=${typeof value}`);
      return { ok: false, label, errors };
    }

    const size = (value as Buffer).length;
    if (!Number.isFinite(size) || size < 0) {
      errors.push("Buffer length is invalid");
      return { ok: false, label, size, errors };
    }

    return { ok: true, label, size, errors };
  }

  static validateSize(
    buffer: Buffer,
    options: BufferSizeOptions = {}
  ): BufferValidationResult {
    const label = options.label ?? "buffer";
    const basic = this.validateBasic(buffer, label);
    if (!basic.ok) return basic;

    const errors: string[] = [];
    const size = buffer.length;

    if (options.minBytes !== undefined && size < options.minBytes) {
      errors.push(
        `Buffer size ${size} is smaller than minimum ${options.minBytes}`
      );
    }

    if (options.maxBytes !== undefined && size > options.maxBytes) {
      errors.push(
        `Buffer size ${size} exceeds maximum ${options.maxBytes}`
      );
    }

    return {
      ok: errors.length === 0,
      label,
      size,
      errors,
    };
  }

  static createFromString(
    source: unknown,
    options: BufferCreationOptions = {}
  ): { buffer: Buffer | null; result: BufferValidationResult } {
    const label = options.label ?? "string->buffer";
    const errors: string[] = [];

    if (typeof source !== "string") {
      errors.push(`Source is not a string, type=${typeof source}`);
      return { buffer: null, result: { ok: false, label, errors } };
    }

    const encoding = options.encoding ?? "utf8";

    let buffer: Buffer;
    try {
      buffer = Buffer.from(source, encoding);
    } catch (err: any) {
      errors.push(`Failed to create buffer from string: ${err?.message || err}`);
      return { buffer: null, result: { ok: false, label, errors } };
    }

    const sizeResult = this.validateSize(buffer, options);
    if (!sizeResult.ok) {
      return { buffer, result: sizeResult };
    }

    return { buffer, result: sizeResult };
  }

  static createFromArray(
    source: unknown,
    options: BufferSizeOptions = {}
  ): { buffer: Buffer | null; result: BufferValidationResult } {
    const label = options.label ?? "array->buffer";
    const errors: string[] = [];

    if (!Array.isArray(source) && !(source instanceof Uint8Array)) {
      errors.push("Source is not an array or Uint8Array");
      return { buffer: null, result: { ok: false, label, errors } };
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(source as any);
    } catch (err: any) {
      errors.push(`Failed to create buffer from array: ${err?.message || err}`);
      return { buffer: null, result: { ok: false, label, errors } };
    }

    const sizeResult = this.validateSize(buffer, options);
    if (!sizeResult.ok) {
      return { buffer, result: sizeResult };
    }

    return { buffer, result: sizeResult };
  }

  static createFromFile(
    path: string,
    options: BufferSizeOptions = {}
  ): { buffer: Buffer | null; result: BufferValidationResult } {
    const label = options.label ?? "file->buffer";
    const errors: string[] = [];

    if (!path || typeof path !== "string") {
      errors.push("File path is empty or not a string");
      return { buffer: null, result: { ok: false, label, errors } };
    }

    if (!fs.existsSync(path)) {
      errors.push("File does not exist");
      return { buffer: null, result: { ok: false, label, errors } };
    }

    let buffer: Buffer;
    try {
      buffer = fs.readFileSync(path);
    } catch (err: any) {
      errors.push(`Failed to read file: ${err?.message || err}`);
      return { buffer: null, result: { ok: false, label, errors } };
    }

    const sizeResult = this.validateSize(buffer, options);
    if (!sizeResult.ok) {
      return { buffer, result: sizeResult };
    }

    return { buffer, result: sizeResult };
  }

  static validateTransformation(
    before: Buffer,
    after: Buffer,
    options: BufferTransformationOptions = {}
  ): BufferValidationResult {
    const label = options.label ?? "buffer-transformation";

    const beforeCheck = this.validateBasic(before, `${label}:before`);
    const afterCheck = this.validateBasic(after, `${label}:after`);
    const errors: string[] = [];

    if (!beforeCheck.ok) {
      errors.push(...beforeCheck.errors);
    }
    if (!afterCheck.ok) {
      errors.push(...afterCheck.errors);
    }

    if (errors.length > 0) {
      return { ok: false, label, errors };
    }

    const beforeSize = before.length;
    const afterSize = after.length;

    if (options.maxGrowthFactor && beforeSize > 0) {
      const growth = afterSize / beforeSize;
      if (growth > options.maxGrowthFactor) {
        errors.push(
          `Buffer grew by factor ${growth.toFixed(
            2
          )}, exceeding maxGrowthFactor ${options.maxGrowthFactor}`
        );
      }
    }

    if (options.minBytes !== undefined && afterSize < options.minBytes) {
      errors.push(
        `Transformed buffer size ${afterSize} is smaller than minimum ${options.minBytes}`
      );
    }

    if (options.maxBytes !== undefined && afterSize > options.maxBytes) {
      errors.push(
        `Transformed buffer size ${afterSize} exceeds maximum ${options.maxBytes}`
      );
    }

    return {
      ok: errors.length === 0,
      label,
      size: afterSize,
      errors,
    };
  }

  static logIfInvalid(result: BufferValidationResult): void {
    if (result.ok) return;
    console.error(
      `Buffer validation failed for ${result.label}:`,
      result.errors.join("; ")
    );
  }

  static assertValid(result: BufferValidationResult): void {
    if (!result.ok) {
      this.logIfInvalid(result);
      const message =
        result.errors.length > 0
          ? result.errors.join("; ")
          : "Unknown buffer validation error";
      throw new Error(message);
    }
  }

  static ensureBuffer(
    value: unknown,
    options: BufferSizeOptions = {}
  ): Buffer {
    const basic = this.validateBasic(value, options.label ?? "buffer");
    this.assertValid(basic);

    const sizeResult = this.validateSize(value as Buffer, options);
    this.assertValid(sizeResult);

    return value as Buffer;
  }
}

