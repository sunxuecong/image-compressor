import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import * as sharp from "sharp";

// 常量配置
const DEFAULT_QUALITY = 80;
const SUPPORTED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "avif", "tiff", "tif"];

/**
 * 图片压缩器的树形视图提供者
 */
class ImageCompressorProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  /**
   * 刷新树形视图
   */
  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  /**
   * 获取树形视图项
   * @param element 树形视图元素
   * @returns 返回树形视图项
   */
  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  /**
   * 获取子元素
   * @returns 返回空的子元素数组
   */
  getChildren(): Thenable<vscode.TreeItem[]> {
    return Promise.resolve([]);
  }
}

/**
 * 图片压缩器主类
 */
export class ImageCompressor {
  private treeDataProvider: ImageCompressorProvider;

  constructor(private context: vscode.ExtensionContext) {
    this.treeDataProvider = new ImageCompressorProvider();
    this.registerCommands();
    this.registerViews();
  }

  /**
   * 注册视图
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
   * 注册命令
   */
  private registerCommands(): void {
    this.context.subscriptions.push(
      vscode.commands.registerCommand(
        "image-compressor.compress",
        this.compressImages.bind(this)
      ),
      vscode.commands.registerCommand(
        "image-compressor.compressFolder",
        this.compressFolder.bind(this)
      )
    );
  }

  /**
   * 压缩选中的图片文件
   */
  private async compressImages(): Promise<void> {
    try {
      const fileUris = await this.showFilePicker();
      if (!fileUris || fileUris.length === 0) return;

      await this.processFiles(fileUris);
      this.treeDataProvider.refresh();
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * 压缩文件夹中的图片文件（不包含子文件夹）
   */
  private async compressFolder(): Promise<void> {
    try {
      const folderUri = await this.showFolderPicker();
      if (!folderUri) return;

      const files = await this.findImageFilesInFolder(folderUri.fsPath);
      if (files.length === 0) {
        vscode.window.showWarningMessage("当前文件夹中没有找到支持的图片文件");
        return;
      }

      await this.processFiles(files.map(file => vscode.Uri.file(file)));
      this.treeDataProvider.refresh();
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * 显示文件选择对话框
   * @returns 返回用户选择的文件URI数组
   */
  private async showFilePicker(): Promise<vscode.Uri[] | undefined> {
    return await vscode.window.showOpenDialog({
      canSelectMany: true,
      openLabel: "选择要压缩的图片",
      filters: { Images: SUPPORTED_EXTENSIONS },
    });
  }

  /**
   * 显示文件夹选择对话框
   * @returns 返回用户选择的文件夹URI
   */
  private async showFolderPicker(): Promise<vscode.Uri | undefined> {
    return await vscode.window.showOpenDialog({
      canSelectMany: false,
      openLabel: "选择包含图片的文件夹",
      canSelectFiles: false,
      canSelectFolders: true,
    }).then(result => result ? result[0] : undefined);
  }

  /**
   * 在指定文件夹中查找支持的图片文件（不包含子文件夹）
   * @param folderPath 要搜索的文件夹路径
   * @returns 返回找到的图片文件路径数组
   */
  private async findImageFilesInFolder(folderPath: string): Promise<string[]> {
    const files: string[] = [];
    
    // 读取当前文件夹内容（不递归子文件夹）
    const entries = fs.readdirSync(folderPath, { withFileTypes: true });

    for (const entry of entries) {
      // 只处理文件，忽略子文件夹
      if (entry.isFile() && this.isSupportedImageFile(entry.name)) {
        files.push(path.join(folderPath, entry.name));
      }
    }

    return files;
  }

  /**
   * 检查文件是否是支持的图片格式
   * @param filename 要检查的文件名
   * @returns 如果是支持的图片格式返回true，否则返回false
   */
  private isSupportedImageFile(filename: string): boolean {
    const ext = path.extname(filename).toLowerCase().substring(1);
    return SUPPORTED_EXTENSIONS.includes(ext);
  }

  /**
   * 创建一个唯一的输出文件夹（compressed、compressed-1、compressed-2...）
   * @param baseDir 基准目录
   * @returns 返回创建好的文件夹路径
   */
  private createUniqueOutputFolder(baseDir: string): string {
    let folderName = "compressed";
    let outputDir = path.join(baseDir, folderName);
    let counter = 1;

    // 如果文件夹已存在则递增命名
    while (fs.existsSync(outputDir)) {
      folderName = `compressed-${counter}`;
      outputDir = path.join(baseDir, folderName);
      counter++;
    }

    // 创建文件夹
    fs.mkdirSync(outputDir);
    return outputDir;
  }

  /**
   * 处理多个文件压缩任务
   * @param fileUris 要压缩的文件URI数组
   */
  private async processFiles(fileUris: vscode.Uri[]): Promise<void> {
    if (fileUris.length === 0) return;

    // 获取第一个文件的目录作为输出基准目录
    const baseDir = path.dirname(fileUris[0].fsPath);

    // 创建递增的 compressed 文件夹
    const outputDir = this.createUniqueOutputFolder(baseDir);

    const compressionTasks = fileUris.map(async (fileUri) => {
      const { filePath, outputPath } = this.prepareFilePaths(fileUri.fsPath, outputDir);
      await this.processImage(filePath, outputPath);
      return path.basename(outputPath);
    });

    const compressedFiles = await Promise.all(compressionTasks);
    vscode.window.showInformationMessage(
      `已压缩 ${compressedFiles.length} 个文件，存放于: ${outputDir}`
    );
  }

  /**
   * 准备文件路径，生成输出路径
   * @param originalPath 原始文件路径
   * @param outputDir 输出文件夹路径
   * @returns 返回包含原始路径和输出路径的对象
   */
  private prepareFilePaths(originalPath: string, outputDir: string): {
    filePath: string;
    outputPath: string;
  } {
    const extname = path.extname(originalPath);
    const fileNameWithoutExt = path.basename(originalPath, extname);

    const newFileName = `${fileNameWithoutExt}-compressed${extname}`;
    const outputPath = path.join(outputDir, newFileName);

    return { filePath: originalPath, outputPath };
  }

  /**
   * 处理单个图片压缩
   * @param inputPath 输入文件路径
   * @param outputPath 输出文件路径
   */
  private async processImage(inputPath: string, outputPath: string): Promise<void> {
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `正在压缩: ${path.basename(inputPath)}`,
        cancellable: false,
      },
      async () => {
        const ext = path.extname(inputPath).substring(1).toLowerCase() as keyof sharp.FormatEnum;
        await sharp(inputPath)
          .toFormat(ext, { quality: DEFAULT_QUALITY })
          .toFile(outputPath);
      }
    );
  }

  /**
   * 统一错误处理
   * @param error 捕获的错误对象
   */
  private handleError(error: unknown): void {
    const message = error instanceof Error ? error.message : "未知错误";
    vscode.window.showErrorMessage(`压缩失败: ${message}`);
  }
}

/**
 * VS Code扩展激活函数
 * @param context 扩展上下文
 */
export function activate(context: vscode.ExtensionContext) {
  new ImageCompressor(context);
}