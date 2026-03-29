# 汉字转谚文（Chrome 扩展）

在网页中将 **CJK 汉字**按 Unicode [Unihan](https://www.unicode.org/reports/tr38/) 的 **`kHangul`** 属性转写为 **谚文（한글）表记**。这是韩语体系下的 **汉字音（한자음）** 转写，**不是**语义翻译；复合词、头音法则等语境读法可能与实际口语不同。

## 工作原理

- 内容脚本遍历可见文本节点，按 Unicode 码位查表替换。
- 字体只影响显示字形，**不改变码位**，因此与字体无关。
- 数据来源：UCD `Unihan.zip` 中的 `Unihan_Readings.txt`（构建时下载并缓存到 `.cache/`）。

## 开发

1. 生成映射表（需网络以下载 `Unihan.zip`，约 8MB；已缓存则跳过）：

   ```bash
   npm run build:map
   ```

2. 在 Chrome 中加载 **未打包的扩展程序**，目录选择本仓库下的 `extension/`。

3. 打开 [test/fixture.html](test/fixture.html)（本地文件或任意 HTTP 页面）验证效果。

4. 运行测试：

   ```bash
   npm test
   ```

## 权限说明

- `storage`：保存开关与选项。
- `activeTab`：供后续扩展（如仅当前页操作）使用。
- `host_permissions: <all_urls>`：向所有页面注入内容脚本以处理文本。

扩展仅在本地完成字符替换，**不上传**页面内容。

## 选项

- **无映射汉字**：Unihan 未提供 `kHangul` 的码位可保留、替换为 `�` 或删除。
- **处理 pre/code**：默认跳过 `<pre>` / `<code>`，避免破坏代码展示。
- **监听 DOM 变化**：适合 SPA 动态插入的内容。
- **开发日志**：在开发者工具控制台输出无映射码位。

## 许可与数据

- 映射数据来自 Unicode Character Database，使用须遵守 [Unicode 使用条款](https://www.unicode.org/terms_of_use.html)。
