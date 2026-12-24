export interface FolderTree {
  readonly [name: string]: FolderTree;
}
