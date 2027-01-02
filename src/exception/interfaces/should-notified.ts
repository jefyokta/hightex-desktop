import { uniqId } from "@/utils/uniq-id";
import { RegisterMainError } from "@/decorators/error-name";
import { ThrowByMain } from "./throw-by-main";
import type { ExternalToast } from "sonner";

export type NotificationErrorLevel = "warning" | "error";

type NotificationOptions = {
  message: string;
  description: string;
  action?: React.ReactNode;
  id?: string;
  log?: boolean;
  position?: ExternalToast["position"];
};

@RegisterMainError("ShouldNotified")
export class ShouldNotified<
  TLevel extends NotificationErrorLevel = "warning",
> extends ThrowByMain {
  readonly level: TLevel;
  public message!: string;
  public description!: string;
  private _id!: string;
  readonly action?: React.ReactNode;
  readonly position?: ExternalToast["position"];

  public get id() {
    return this._id;
  }

  constructor(desc: string, action?: React.ReactNode, id?: string);
  constructor(options: NotificationOptions);
  constructor(input: string | NotificationOptions, action?: React.ReactNode, id?: string) {
    const options: NotificationOptions = typeof input === "string"
      ? { message: "Something Went Wrong", description: input, action, id }
      : input;
    super(options.message, options.log);
    this.message = options.message;
    this.description = options.description;
    this.action = options.action;
    this.position = options.position;
    this._id = options.id || uniqId();

    this.level = "warning" as TLevel;
  }

  setId(id: string) {
    this._id = id;
  }

  onMainThrowing(msg: string): this {
    this.description = msg;
    if (!this.message) {
      this.message = "Something went wrong";
    }
    return this;
  }
}
