import { Model } from "../core/model";
import { table } from "../core/schema";

export class CloudInboxModel extends Model<{ id: string; snapshot: string }> {
  protected primaryKeyType = "TEXT" as const;
  protected schema = { snapshot: table.text() };

  override get tableName() {
    return "cloud_inbox";
  }
}
