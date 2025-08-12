import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import * as sharp from "sharp";

const quality = 80;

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
    // 使用 viewsWelcome 替代自定义按钮
    return Promise.resolve([]);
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
      // 扩展名带.
      const extname = path.extname(filePath);
      // 扩展名不带.
      const ext = path.extname(filePath).replace(".", "");
      // 文件名 不带扩展名
      const fileNameWithoutExt = path.basename(filePath, extname);
      // 目录名
      const dirname = path.dirname(filePath);

      // 新文件名：原文件名 + "压缩" + 原扩展名
      const newFileName = `${fileNameWithoutExt}压缩${extname}`;
      // 新文件输入的路径 + 新文件名
      const outputPath = path.join(dirname, newFileName);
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
              .toFormat(ext as any, { quality })
              .toFile(outputPath); // 保存为新文件

            vscode.window.showInformationMessage(
              `图片压缩完成: ${newFileName}`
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
