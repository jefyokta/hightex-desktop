export {};

declare global {
  interface Entity {
    createdAt: Date | string;
    id: string;
  }
  interface LecturerEntity extends Entity {
    name: string;
    nip: string;
    source_type: LecturerSource["type"];
    source_detail: string | null;
    remote_id: string | null;
  }
}
