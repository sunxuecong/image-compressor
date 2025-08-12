import * as vscode from "vscode";
import * as path from "path";
import * as sharp from "sharp";

// 常量配置
const DEFAULT_QUALITY = 80;
const SUPPORTED_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

class ImageCompressorProvider
  implements vscode.TreeDataProvider<vscode.TreeItem>
{
  private _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): Thenable<vscode.TreeItem[]> {
    return Promise.resolve([]);
  }
}

export class ImageCompressor {
  private treeDataProvider: ImageCompressorProvider;

  constructor(private context: vscode.ExtensionContext) {
    this.treeDataProvider = new ImageCompressorProvider();
    this.registerCommands();
    this.registerViews();
  }

  /**
   * 负责注册命令
   */
  private registerViews(): void {
    this.context.subscriptions.push(
      vscode.window.registerTreeDataProvider(
        "image-compressor.view",
        this.treeDataProvider
      )
    );
  }

  /**
   * 负责注册视图
   */
  private registerCommands(): void {
    this.context.subscriptions.push(
      vscode.commands.registerCommand(
        "image-compressor.compress",
        this.compressImage.bind(this)
      )
    );
  }

  /**
   * 处理压缩逻辑
   */
  private async compressImage(): Promise<void> {
    try {
      const fileUris = await this.showFilePicker();
      if (!fileUris || fileUris.length === 0) return;

      const compressionTasks = fileUris.map(async (fileUri) => {
        const { filePath, outputPath } = this.prepareFilePaths(fileUri.fsPath);
        await this.processImage(filePath, outputPath);
        return path.basename(outputPath);
      });

      const compressedFiles = await Promise.all(compressionTasks);

      vscode.window.showInformationMessage(
        `图片压缩完成: ${compressedFiles.join(", ")}`
      );
      this.treeDataProvider.refresh();
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * 处理文件选择
   */
  private async showFilePicker(): Promise<vscode.Uri[] | undefined> {
    const fileUris = await vscode.window.showOpenDialog({
      canSelectMany: true,  // 修改为true以支持多选
      openLabel: "选择要压缩的图片",
      filters: { Images: SUPPORTED_EXTENSIONS },
    });
    return fileUris;
  }

  /**
   * 处理路径计算
   */
  private prepareFilePaths(originalPath: string): {
    filePath: string;
    outputPath: string;
  } {
    const extname = path.extname(originalPath);
    const ext = extname.substring(1); // 去掉点
    const fileNameWithoutExt = path.basename(originalPath, extname);
    const dirname = path.dirname(originalPath);

    const newFileName = `${fileNameWithoutExt}-compressed${extname}`;
    const outputPath = path.join(dirname, newFileName);

    return { filePath: originalPath, outputPath };
  }

  /**
   * 实际压缩逻辑
   */
  private async processImage(
    inputPath: string,
    outputPath: string
  ): Promise<void> {
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `正在压缩图片: ${path.basename(inputPath)}...`,
        cancellable: false,
      },
      async () => {
        const ext = path.extname(inputPath).substring(1) as keyof sharp.FormatEnum;
        await sharp(inputPath)
          .toFormat(ext , { quality: DEFAULT_QUALITY })
          .toFile(outputPath);
      }
    );
  }

  /**
   * 统一错误处理
   */
  private handleError(error: unknown): void {
    const message = error instanceof Error ? error.message : "未知错误";
    vscode.window.showErrorMessage(`压缩失败: ${message}`);
  }
}

export function activate(context: vscode.ExtensionContext) {
  new ImageCompressor(context);
}