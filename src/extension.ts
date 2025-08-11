import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import * as sharp from "sharp";

class ImageCompressorProvider
  implements vscode.TreeDataProvider<vscode.TreeItem>
{
  private _onDidChangeTreeData: vscode.EventEmitter<
    vscode.TreeItem | undefined | null | void
  > = new vscode.EventEmitter<vscode.TreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<
    vscode.TreeItem | undefined | null | void
  > = this._onDidChangeTreeData.event;

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: vscode.TreeItem): Thenable<vscode.TreeItem[]> {
    if (element) {
      return Promise.resolve([]);
    } else {
      return Promise.resolve([
        new CompressButton("压缩图片", "image-compressor.compress"),
      ]);
    }
  }
}

class CompressButton extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly commandId: string
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.command = {
      title: label,
      command: commandId,
      arguments: [],
    };
    this.iconPath = new vscode.ThemeIcon("file-media");
    this.contextValue = "compressButton";
  }
}

export function activate(context: vscode.ExtensionContext) {
  // 注册树视图
  const treeDataProvider = new ImageCompressorProvider();
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider(
      "image-compressor.view",
      treeDataProvider
    )
  );

  // 注册命令
  context.subscriptions.push(
    vscode.commands.registerCommand("image-compressor.compress", async () => {
      const fileUri = await vscode.window.showOpenDialog({
        canSelectMany: false,
        openLabel: "选择要压缩的图片",
        filters: {
          Images: ["jpg", "jpeg", "png", "webp"],
        },
      });

      if (!fileUri || fileUri.length === 0) {
        return;
      }

      const filePath = fileUri[0].fsPath;
      const extname = path.extname(filePath).toLowerCase();

      try {
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: "压缩图片中...",
            cancellable: false,
          },
          async () => {
            // 使用 sharp 压缩
            await sharp(filePath)
              .jpeg({ quality: 80, mozjpeg: true }) // 处理 JPEG
              .png({ quality: 80, compressionLevel: 9 }) // 处理 PNG
              .webp({ quality: 80 }) // 处理 WebP
              .toFile(filePath + ".compressed"); // 保存为新文件

            vscode.window.showInformationMessage(
              `图片压缩完成: ${path.basename(filePath)}.compressed`
            );
            treeDataProvider.refresh();
          }
        );
      } catch (error) {
        vscode.window.showErrorMessage(`压缩失败: ${error}`);
      }
    })
  );
}
