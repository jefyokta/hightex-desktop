import type { ValidateFunction } from "ajv";
import type Ajv2020 from "ajv/dist/2020.js";
import { CategoryPackageError } from "@/exception/category-package-error";

export interface CategoryContract<T> {
  parse(value: unknown, path: string): T;
}

export class AjvCategoryContract<T> implements CategoryContract<T> {
  constructor(
    private readonly validate: ValidateFunction<T>,
    private readonly ajv: Ajv2020,
  ) {}

  parse(value: unknown, path: string): T {
    if (!this.validate(value))
      throw new CategoryPackageError(path, this.ajv.errorsText(this.validate.errors));
    return value;
  }
}
