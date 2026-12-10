export {};

declare global {
  interface CategoryAcademicScope {
    slug: string;
    institution: string;
    studyProgram: string;
  }

  interface CategoryFormatMetadata {
    description?: string;
    academicScope?: CategoryAcademicScope;
  }
}
