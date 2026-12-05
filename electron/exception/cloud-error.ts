import { ShouldSendToRenderer } from "./should-send-to-renderer";
import {
  getCloudErrorId,
  type CloudErrorCode,
} from "../../sharable-types/cloud-error";

export class CloudError extends ShouldSendToRenderer {
  protected rendererErrorClass = "CloudError";
  readonly errorId?: string;

  constructor(
    readonly code: CloudErrorCode,
    options?: ErrorOptions & { errorId?: string },
  ) {
    super(code, options);
    this.errorId = getCloudErrorId(options);
    this.message = `${this.rendererErrorClass}:${code}${this.errorId ? ` [error_id=${this.errorId}]` : ""}`;
  }
}
