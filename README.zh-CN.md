<div align="center">
  <img src="docs/assets/banner.svg" alt="Caption Contract — 本地字幕质量门禁" width="100%">
</div>

<div align="center">

[![CI](https://github.com/KanadeK/caption-contract/actions/workflows/ci.yml/badge.svg)](https://github.com/KanadeK/caption-contract/actions/workflows/ci.yml)
[![CodeQL](https://github.com/KanadeK/caption-contract/actions/workflows/codeql.yml/badge.svg)](https://github.com/KanadeK/caption-contract/actions/workflows/codeql.yml)
[![Release](https://img.shields.io/github/v/release/KanadeK/caption-contract)](https://github.com/KanadeK/caption-contract/releases)
[![Coverage](https://img.shields.io/badge/coverage-97.70%25-brightgreen)](#验收)
[![Runtime dependencies](https://img.shields.io/badge/运行时依赖-0-70e1f5)](package.json)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

**让字幕质量回退像测试失败一样可见，同时不上传未发布的对白。**

[English](README.md) · [规则](docs/rules.md) · [架构](docs/architecture.md) · [修复手册](docs/repair.md)

</div>

Caption Contract 是一个运行时零依赖的 SRT/WebVTT 字幕质量工具，同时
提供 CLI、JavaScript API 和 GitHub Action。它检查时间轴、可读性、格式、
多语言轨道覆盖率与回退，并输出终端、JSON、独立 HTML 或 SARIF 报告。

它不是另一个字幕编辑器：不会转写、翻译、上传对白，也不会在没有人工
判断的情况下擅自改写文字或时间轴。

## 为什么做这个项目

字幕交付通常横跨视频剪辑、本地化供应商、网站构建和无障碍审核。一个文件
能被某款编辑器打开，并不代表它没有重叠、300 毫秒闪现字幕、漏译片段或
数字误删。纯人工检查难以稳定复现，也很难识别一次提交带来的回退。

Caption Contract 把这类可量化要求变成可审查的项目契约：

- 逐行解析 SRT 与 WebVTT，保留 WebVTT 标识符、设置、头部元数据以及
  `NOTE`、`STYLE`、`REGION` 块；
- 检查无效时间戳、顺序、重叠、间隔、持续时间、阅读速度、字素级行长、
  行数、行平衡、重复文本、控制字符、尾随空白与不配对标签；
- 根据 `episode.zh-Hans.srt` 等文件名应用语言阈值；
- 比较一个源语言轨道和多个目标轨道的时间覆盖、边界漂移、cue 数量漂移、
  孤立 cue，以及数字、百分比、货币值和 URL 丢失；
- 为遗留项目生成稳定指纹 baseline，只阻止新增问题；
- 生成适合人工阅读或 CI 消费的四种报告；
- formatter 只做可证明安全的结构规范化，不碰对白与时间。

## 安装

Caption Contract 通过不可变的 GitHub Release 发布：

```bash
# 直接安装指定 GitHub 标签
npm install --global github:KanadeK/caption-contract#v0.1.1

# 或从 Release 下载 caption-contract-0.1.1.tgz 后安装
npm install --global ./caption-contract-0.1.1.tgz
```

需要 Node.js 20 或更高版本，没有运行时依赖。

参与开发时：

```bash
git clone https://github.com/KanadeK/caption-contract.git
cd caption-contract
npm ci
npm run verify
```

## 快速使用

```bash
# 创建配置
caption-contract init

# 检查文件、目录或加引号的 glob
caption-contract lint captions
caption-contract lint "captions/**/*.vtt" --fail-on warning

# 比较英语源轨道与中日目标轨道
caption-contract compare \
  captions/episode.en.srt \
  captions/episode.zh.srt \
  captions/episode.ja.srt

# 在本地生成独立报告
caption-contract lint captions --format html --output caption-report.html
caption-contract lint captions --format sarif --output caption-report.sarif
```

退出码：

- `0`：契约通过；
- `1`：有效 finding 达到失败阈值，或 formatter 检测到格式漂移；
- `2`：命令、配置、输入、解析或环境错误。

## 配置

`caption-contract init` 会创建 `.caption-contract.json`。配置采用严格校验，
拼错字段或写入未知规则时直接以退出码 `2` 失败，不会静默忽略。

```json
{
  "$schema": "https://raw.githubusercontent.com/KanadeK/caption-contract/main/schemas/config.schema.json",
  "profile": "default",
  "include": ["captions/**/*.srt", "captions/**/*.vtt"],
  "exclude": ["archive/**"],
  "failOn": "warning",
  "thresholds": {
    "maxCps": 20,
    "maxCharsPerLine": 42,
    "maxLines": 2,
    "minDurationMs": 833,
    "maxDurationMs": 7000,
    "minGapMs": 80,
    "minLineBalance": 0.25
  },
  "compare": {
    "minCoverage": 0.8,
    "maxTimingDriftMs": 500,
    "maxCueCountDrift": 0.25
  },
  "languages": {
    "zh": {
      "maxCps": 12,
      "maxCharsPerLine": 20
    }
  },
  "rules": {
    "timing/min-gap": "off",
    "readability/line-length": "error"
  }
}
```

`default`、`broadcast` 和 `short-form` 只是起点，并不宣称自动符合某个
平台的全部规范。最终阈值应由实际交付标准的负责人确认。

## 让遗留项目逐步变好

baseline 不是永久忽略列表。先记录现有问题，阻止新增问题；修复后再经过
审查生成新 baseline。

```bash
caption-contract baseline captions --output .caption-contract-baseline.json
caption-contract lint captions --baseline .caption-contract-baseline.json
```

问题指纹包含规则、相对路径、时间身份和 cue 身份。移动或实质修改有问题
的 cue 后，它会有意重新出现，避免“改一行就永远隐藏”。

## GitHub Action

```yaml
name: Caption quality

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  captions:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: KanadeK/caption-contract@v0.1.1
        with:
          paths: |
            captions/**/*.srt
            captions/**/*.vtt
          config: .caption-contract.json
          baseline: .caption-contract-baseline.json
          fail-on: warning
```

Action 会生成行内 annotation、Markdown Step Summary，以及 `errors`、
`warnings`、`findings`、`suppressed` 四个数值输出。固定到精确 Release
标签可保持工作流不可变。

## 安全 formatter

```bash
caption-contract format captions --check
caption-contract format captions --write
```

它可以重新连续编号 SRT cue，统一毫秒分隔符、UTF-8 BOM、换行、块间距和
尾随空白，并保留 WebVTT 的头部、标识符、设置与非 cue 块。

它不会修改起止时间，不会拆分、合并、翻译或改写 cue，不会虚构缺失内容；
只要仍有 parser 级错误，就拒绝写入。对不可替代素材执行 `--write` 前仍应
使用版本控制或副本。

## 验收

```bash
npm ci
npm run verify

# 应退出 0
node bin/caption-contract.js lint examples/healthy --fail-on warning
node bin/caption-contract.js compare \
  examples/tracks/product-demo.en.srt \
  examples/tracks/product-demo.zh.srt \
  --fail-on warning

# 应退出 1，并返回真实 finding
node bin/caption-contract.js lint examples/broken --format json

# 相隔 1.3 秒的两次打包必须字节一致
npm run package:determinism
npm run package:smoke

# 提交后在干净工作树执行
npm run release:check
```

v0.1.1 的本地门禁包含 59 项测试：行覆盖率 97.70%、分支覆盖率 88.89%、
函数覆盖率 95.95%，另有通过真实 CLI 子进程执行的集成验收。

失败时请按[修复手册](docs/repair.md)处理。手册分别覆盖字幕 finding、
解析失败、环境失败、CI 失败、打包失败和 GitHub 认证失败，不建议无差别
重装或用 baseline 掩盖问题。

## 标准边界

WebVTT 解析结构参考
[W3C WebVTT 规范](https://www.w3.org/TR/webvtt1/)，默认可读性阈值是参考
[DCMP Captioning Key](https://dcmp.org/captioningkey/print)后给出的保守
起点。字幕还应覆盖有意义的非对白声音、说话人身份等信息，参见
[WCAG 1.2.2 解释](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded.html)。

工具能发现可量化的文件缺陷，但不能判断翻译是否准确、断句是否自然、
音效是否完整，或字幕是否遮挡画面；最终交付仍需人工审核。

## 隐私与安全

- 字幕内容不离开本地进程；
- 不含遥测、账户、远程配置或运行时依赖；
- 报告可能包含路径、指标和个别数字 token，对外分享前应检查；
- 安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要创建公开 Issue。

贡献流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。项目采用
[MITNC-1.0](LICENSE)。
