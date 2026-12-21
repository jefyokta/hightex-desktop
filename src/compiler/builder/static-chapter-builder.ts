export abstract class StaticChapterBuilder {
  protected abstract selector: string;
  protected abstract chapterId: string;

  get target() {
    return { selector: this.selector, chapterId: this.chapterId };
  }
}
