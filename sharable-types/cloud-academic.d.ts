export {};

declare global {
  type AcademicSchedule = Partial<Record<
    "intern" | "proposal" | "defense" | "consent" | "validity" | "statement",
    { date: string; time?: string; place?: string; zone?: "WIB" | "WITA" | "WIT"; committee?: AcademicCommittee } | null
  >>;
  interface CloudAcademicData {
    schedule?: AcademicSchedule;
    suggestedDefenseDate?: string;
    session: CloudSession;
    serverDocumentId: string | null;
    author: {
      name: string;
      nim: string;
      advisorName: string;
      advisorNip: string;
      secondAdvisor?: { name: string; nip: string };
      committee?: AcademicCommittee;
    };
    committee: {
      /** Legacy cache input only; new assignments are stored in author.committee. */
      leader?: string;
      member_1?: string;
      member_2?: string;
      kaprodi: { name: string; nip: string };
      dekan: { name: string; nip: string };
    };
  }
  interface CloudAcademicSource {
    schedule?: AcademicSchedule;
    serverUrl: string;
    accountId: string;
    serverDocumentId: string;
    author: CloudAcademicData["author"];
    committee: CloudAcademicData["committee"];
  }
  interface CloudAcademicAPI {
    locked(localDocumentId: string): Promise<boolean>;
    load(input: {
      sessionId: string;
      serverDocumentId: string | null;
    }): Promise<CloudAcademicData>;
  }
}
